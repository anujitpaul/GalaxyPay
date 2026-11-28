import { erc20Abi, getAddress, parseEventLogs } from 'viem'
import type { EIP1193Provider } from 'viem'
import type { Connector } from 'wagmi'
import type { AppKit, SwapEstimate, SwapResult } from '@circle-fin/app-kit'
import { arcPublicClient } from '@/lib/network'
import { SWAP_CHAIN, SWAP_TOKENS, isValidPair, toRaw } from '@/lib/swapTokens'
import type { SwapSymbol } from '@/lib/swapTokens'

/**
 * Circle App Kit swap on Arc Mainnet. The kit is loaded on demand and signs through the
 * user's own wallet (a browser-wallet adapter). Swap requests run keyless, so no Circle
 * credential or private key ever exists in this app.
 */
let kitPromise: Promise<AppKit> | null = null
function getKit(): Promise<AppKit> {
  kitPromise ??= import('@circle-fin/app-kit')
    .then((m) => new m.AppKit())
    .catch((e: unknown) => {
      kitPromise = null // do not cache a failed load
      throw new Error(`Circle App Kit could not be loaded (${e instanceof Error ? e.message : String(e)}). Reload the page. If it keeps failing, the app build is out of date.`)
    })
  return kitPromise
}

async function adapterFor(connector: Connector) {
  const { createViemAdapterFromProvider } = await import('@circle-fin/adapter-viem-v2').catch((e: unknown) => {
    throw new Error(`The Circle wallet adapter could not be loaded (${e instanceof Error ? e.message : String(e)}). Reload the page.`)
  })
  const provider = (await connector.getProvider()) as EIP1193Provider
  return createViemAdapterFromProvider({ provider })
}

export interface SwapRequest {
  tokenIn: SwapSymbol
  tokenOut: SwapSymbol
  /** Human-readable decimal string, at most 6 decimals. */
  amountIn: string
  slippageBps: number
}

function assertRequest(req: SwapRequest) {
  if (!isValidPair(req.tokenIn, req.tokenOut)) throw new Error('Only USDC to EURC and EURC to USDC swaps are supported.')
  if (!/^\d+(\.\d{1,6})?$/.test(req.amountIn) || toRaw(req.amountIn) <= 0n) throw new Error('Enter a valid amount greater than zero.')
  if (!Number.isInteger(req.slippageBps) || req.slippageBps < 1 || req.slippageBps > 500) throw new Error('Slippage must be between 0.01% and 5%.')
}

/** Reject any quote that is not the exact USDC/EURC pair on Arc for the connected wallet. */
function validateEstimate(est: SwapEstimate, req: SwapRequest, account: string) {
  const bad = (why: string) => new Error(`The quote was rejected: ${why}.`)
  if (String(est.chainIn) !== SWAP_CHAIN || String(est.chainOut) !== SWAP_CHAIN) throw bad('it is not an Arc Mainnet swap')
  if (est.tokenIn !== req.tokenIn || est.tokenOut !== req.tokenOut) throw bad('it quotes a different token pair')
  if (est.fromAddress.toLowerCase() !== account.toLowerCase() || est.toAddress.toLowerCase() !== account.toLowerCase()) {
    throw bad('it does not pay out to your connected wallet')
  }
  if (est.estimatedOutput.token !== req.tokenOut || est.stopLimit.token !== req.tokenOut) throw bad('the output token does not match')
  const out = toRaw(est.estimatedOutput.amount)
  const min = toRaw(est.stopLimit.amount)
  if (out <= 0n || min <= 0n || min > out) throw bad('the output amounts are inconsistent')
  const steps = est.route?.steps
  if (steps && steps.length > 0) {
    const first = steps[0]
    const last = steps[steps.length - 1]
    if (!first || !last) throw bad('the route is empty')
    if (getAddress(first.fromToken.address) !== SWAP_TOKENS[req.tokenIn].address || getAddress(last.toToken.address) !== SWAP_TOKENS[req.tokenOut].address) {
      throw bad('the route uses an unexpected token contract')
    }
  }
}

/** Quote a swap with App Kit `estimateSwap()`. Moves no funds. */
export async function estimateSwap(connector: Connector, account: string, req: SwapRequest): Promise<SwapEstimate> {
  assertRequest(req)
  const [kit, adapter] = await Promise.all([getKit(), adapterFor(connector)])
  const estimate = await kit.estimateSwap({
    from: { adapter, chain: SWAP_CHAIN },
    tokenIn: req.tokenIn,
    tokenOut: req.tokenOut,
    amountIn: req.amountIn,
    config: { slippageBps: req.slippageBps },
  })
  validateEstimate(estimate, req, account)
  return estimate
}

/**
 * Execute with App Kit `swap()`. Call only from the user's click on Confirm.
 * `minReceived` is the minimum shown in the review step; it is passed as the stop limit,
 * so the swap cannot settle below what the user approved.
 */
export async function executeSwap(connector: Connector, req: SwapRequest, minReceived: string): Promise<SwapResult> {
  assertRequest(req)
  if (toRaw(minReceived) <= 0n) throw new Error('Missing minimum received amount.')
  const [kit, adapter] = await Promise.all([getKit(), adapterFor(connector)])
  return kit.swap({
    from: { adapter, chain: SWAP_CHAIN },
    tokenIn: req.tokenIn,
    tokenOut: req.tokenOut,
    amountIn: req.amountIn,
    config: { slippageBps: req.slippageBps, stopLimit: minReceived },
  })
}

export interface VerifiedSwap {
  status: 'success' | 'reverted'
  /** ISO timestamp of the block that holds the transaction. */
  timestamp: string
  /** Token amount that left the wallet, from the receipt's Transfer logs (6 decimals). */
  soldRaw?: bigint
  /** Token amount that reached the wallet, from the receipt's Transfer logs (6 decimals). */
  receivedRaw?: bigint
}

/**
 * Reads a swap back from the chain. Returns null while the receipt is not available or
 * when the transaction was not sent by `account`, so nothing unverified is ever shown.
 * USDC and EURC emit their own 6-decimal ERC-20 Transfer logs; those are the only logs read.
 */
export async function verifySwap(hash: `0x${string}`, account: string, tokenIn: SwapSymbol, tokenOut: SwapSymbol): Promise<VerifiedSwap | null> {
  let receipt
  try {
    receipt = await arcPublicClient.getTransactionReceipt({ hash })
  } catch {
    return null
  }
  if (receipt.from.toLowerCase() !== account.toLowerCase()) return null
  const block = await arcPublicClient.getBlock({ blockNumber: receipt.blockNumber })
  const timestamp = new Date(Number(block.timestamp) * 1000).toISOString()
  if (receipt.status !== 'success') return { status: 'reverted', timestamp }

  const me = getAddress(account)
  const tokenInAddress = SWAP_TOKENS[tokenIn].address
  const tokenOutAddress = SWAP_TOKENS[tokenOut].address
  const logs = parseEventLogs({ abi: erc20Abi, eventName: 'Transfer', logs: receipt.logs, strict: false })
  let sold = 0n
  let received = 0n
  for (const log of logs) {
    const { from, to, value } = log.args
    if (typeof from !== 'string' || typeof to !== 'string' || typeof value !== 'bigint') continue
    if (getAddress(log.address) === tokenInAddress && getAddress(from) === me) sold += value
    if (getAddress(log.address) === tokenOutAddress && getAddress(to) === me) received += value
  }
  return { status: 'success', timestamp, soldRaw: sold > 0n ? sold : undefined, receivedRaw: received > 0n ? received : undefined }
}
