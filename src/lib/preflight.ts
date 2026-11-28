import { BaseError, erc20Abi, hexToNumber, isHex } from 'viem'
import type { Address } from 'viem'
import { arcPublicClient, BACKUP_RPC_URL, CHAIN_NAME, PRIMARY_RPC_URL, TARGET_CHAIN_ID, USDC_ADDRESS } from '@/lib/network'

/** A failed pre-send check. `message` is user-facing; `detail` is the exact RPC error. */
export class PreflightError extends Error {
  readonly detail?: string
  constructor(message: string, detail?: string) {
    super(message)
    this.name = 'PreflightError'
    this.detail = detail
  }
}

interface Eip1193 {
  request: (args: { method: string; params?: unknown[] }) => Promise<unknown>
}

/** The exact error text from the RPC or wallet, with the error code when there is one. */
export function exactError(error: unknown): string {
  if (error instanceof BaseError) {
    const root = error.walk()
    const parts = [error.shortMessage, error.details, root !== error && root instanceof Error ? root.message : '']
    const text = parts.filter((p, i) => p && parts.indexOf(p) === i).join(' | ')
    const code = (root as { code?: unknown }).code
    return typeof code === 'number' ? `${text} (code ${code})` : text
  }
  if (typeof error === 'object' && error !== null) {
    const { message, code } = error as { message?: unknown; code?: unknown }
    if (typeof message === 'string') return typeof code === 'number' ? `${message} (code ${code})` : message
  }
  return error instanceof Error ? error.message : String(error)
}

const withTimeout = <T,>(promise: Promise<T>, ms: number, label: string): Promise<T> =>
  new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`${label} timed out after ${ms / 1000}s`)), ms)
    promise.then(
      (v) => {
        clearTimeout(timer)
        resolve(v)
      },
      (e: unknown) => {
        clearTimeout(timer)
        reject(e instanceof Error ? e : new Error(String(e)))
      },
    )
  })

/** 1. The RPC GalaxyPay reads from is reachable and really is Arc Mainnet. */
export async function checkRpc(): Promise<void> {
  let chainId: number
  try {
    chainId = await withTimeout(arcPublicClient.getChainId(), 12_000, 'eth_chainId')
    await withTimeout(arcPublicClient.getBlockNumber(), 12_000, 'eth_blockNumber')
  } catch (e) {
    throw new PreflightError(
      `Cannot reach the ${CHAIN_NAME} RPC (${PRIMARY_RPC_URL}${BACKUP_RPC_URL ? ' and the backup RPC' : ''}). Nothing was sent. Check your connection and try again.`,
      exactError(e),
    )
  }
  if (chainId !== TARGET_CHAIN_ID) {
    throw new PreflightError(`The RPC answered with chain ID ${chainId}, not ${TARGET_CHAIN_ID} (${CHAIN_NAME}). Nothing was sent.`)
  }
}

/** 2. The wallet's own active network. Read fresh from the wallet, never from cached state. */
export async function readWalletChainId(provider: Eip1193): Promise<number> {
  try {
    const raw = await withTimeout(provider.request({ method: 'eth_chainId' }), 12_000, 'wallet eth_chainId')
    if (!isHex(raw)) throw new Error(`Unexpected chain ID from wallet: ${String(raw)}`)
    return hexToNumber(raw)
  } catch (e) {
    throw new PreflightError('Could not read the network from your wallet. Nothing was sent.', exactError(e))
  }
}

/**
 * 3. The wallet's own RPC for Arc Mainnet works. The wallet fetches the nonce through the
 * RPC saved in its network settings, so a dead endpoint there is what makes
 * eth_getTransactionCount fail even when this app's RPC is fine.
 */
export async function checkWalletRpc(provider: Eip1193, from: Address): Promise<void> {
  try {
    await withTimeout(provider.request({ method: 'eth_getTransactionCount', params: [from, 'pending'] }), 12_000, 'wallet eth_getTransactionCount')
  } catch (e) {
    throw new PreflightError(
      `Your wallet could not read your nonce on ${CHAIN_NAME} (eth_getTransactionCount failed). In MetaMask, open Settings > Networks > ${CHAIN_NAME} and set the RPC URL to ${PRIMARY_RPC_URL}, then try again. Nothing was sent.`,
      exactError(e),
    )
  }
}

export interface PreparedTransfer {
  nonce: number
  gas: bigint
  maxFeePerGas?: bigint
  maxPriorityFeePerGas?: bigint
  /** Fresh ERC-20 balance, 6 decimals. */
  balance: bigint
}

/** 4. Fresh balance, nonce, gas estimate and fees straight from the RPC. */
export async function prepareTransfer(from: Address, to: Address, amount: bigint): Promise<PreparedTransfer> {
  let balance: bigint
  let nonce: number
  let gas: bigint
  try {
    ;[balance, nonce] = await Promise.all([
      arcPublicClient.readContract({ address: USDC_ADDRESS, abi: erc20Abi, functionName: 'balanceOf', args: [from] }),
      arcPublicClient.getTransactionCount({ address: from, blockTag: 'pending' }),
    ])
  } catch (e) {
    throw new PreflightError('Could not read your balance or nonce from the RPC. Nothing was sent.', exactError(e))
  }
  if (amount > balance) {
    throw new PreflightError('Insufficient USDC for this amount. Nothing was sent.')
  }
  try {
    gas = await arcPublicClient.estimateContractGas({ address: USDC_ADDRESS, abi: erc20Abi, functionName: 'transfer', args: [to, amount], account: from })
  } catch (e) {
    throw new PreflightError('The network rejected this transfer while estimating gas. Nothing was sent.', exactError(e))
  }
  let fees: { maxFeePerGas?: bigint; maxPriorityFeePerGas?: bigint } = {}
  try {
    const est = await arcPublicClient.estimateFeesPerGas()
    if (est.maxFeePerGas !== undefined && est.maxPriorityFeePerGas !== undefined) {
      fees = { maxFeePerGas: est.maxFeePerGas, maxPriorityFeePerGas: est.maxPriorityFeePerGas }
    }
  } catch {
    // Fee fields are optional: the wallet prices the fee itself when they are absent.
  }
  return { nonce, gas: (gas * 12n) / 10n, balance, ...fees }
}
