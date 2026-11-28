import { useCallback, useRef, useState } from 'react'
import { erc20Abi } from 'viem'
import { useSwitchChain } from 'wagmi'
import type { Connector } from 'wagmi'
import { describeError } from '@/lib/errors'
import { arcPublicClient, CHAIN_NAME, TARGET_CHAIN_ID } from '@/lib/network'
import { checkRpc, checkWalletRpc, exactError, PreflightError, readWalletChainId } from '@/lib/preflight'
import { executeSwap, verifySwap } from '@/lib/swapKit'
import type { SwapRequest, VerifiedSwap } from '@/lib/swapKit'
import { saveSwap } from '@/lib/swapLog'
import { SWAP_TOKENS } from '@/lib/swapTokens'

export interface SwapOutcome {
  hash: `0x${string}`
  /** `pending`: broadcast but no receipt yet. Never presented as a success. */
  status: 'success' | 'reverted' | 'pending'
  verified?: VerifiedSwap
}

export type SwapPhase =
  | { state: 'idle' }
  | { state: 'running'; stage: string }
  | { state: 'done'; outcome: SwapOutcome }
  | { state: 'error'; message: string; detail?: string }

export interface RunParams {
  request: SwapRequest
  amountRaw: bigint
  /** The minimum received shown in the review step. */
  minReceived: string
  /** Network fee from the quote, in 18-decimal native USDC units. */
  gasNative: bigint
}

const SCALE = 10n ** 12n // 6-decimal ERC-20 view -> 18-decimal native view of the same USDC

/** Runs one confirmed swap: checks, wallet signature, receipt, and onchain verification. */
export function useSwapExecution(connector: Connector | undefined, address: `0x${string}` | undefined) {
  const [phase, setPhase] = useState<SwapPhase>({ state: 'idle' })
  const lock = useRef(false)
  const { switchChainAsync } = useSwitchChain()

  const reset = useCallback(() => {
    if (!lock.current) setPhase({ state: 'idle' })
  }, [])

  const run = useCallback(
    async ({ request, amountRaw, minReceived, gasNative }: RunParams) => {
      // Second click, double tap or re-render while a swap is in flight: ignored.
      if (lock.current || !connector || !address) return
      lock.current = true
      const stage = (s: string) => setPhase({ state: 'running', stage: s })
      let broadcast: `0x${string}` | undefined
      try {
        stage('Checking the Arc Mainnet RPC...')
        await checkRpc()

        stage('Checking your wallet network...')
        const provider = (await connector.getProvider()) as Parameters<typeof readWalletChainId>[0]
        let walletChain = await readWalletChainId(provider)
        if (walletChain !== TARGET_CHAIN_ID) {
          stage(`Switch your wallet to ${CHAIN_NAME}...`)
          try {
            await switchChainAsync({ chainId: TARGET_CHAIN_ID })
          } catch (e) {
            const { rejected } = describeError(e)
            throw new PreflightError(rejected ? `Network switch cancelled. Nothing was swapped.` : `Could not switch your wallet to ${CHAIN_NAME}. Nothing was swapped.`, rejected ? undefined : exactError(e))
          }
          walletChain = await readWalletChainId(provider)
          if (walletChain !== TARGET_CHAIN_ID) throw new PreflightError(`Your wallet is still on chain ID ${walletChain}. Switch to ${CHAIN_NAME}. Nothing was swapped.`)
        }
        await checkWalletRpc(provider, address)

        stage('Checking balances...')
        const tokenIn = SWAP_TOKENS[request.tokenIn]
        let balance: bigint
        let native: bigint
        try {
          ;[balance, native] = await Promise.all([
            arcPublicClient.readContract({ address: tokenIn.address, abi: erc20Abi, functionName: 'balanceOf', args: [address] }),
            arcPublicClient.getBalance({ address }),
          ])
        } catch (e) {
          throw new PreflightError('Could not read your balances from the RPC. Nothing was swapped.', exactError(e))
        }
        if (balance < amountRaw) throw new PreflightError(`Insufficient ${request.tokenIn}. Nothing was swapped.`)
        const nativeNeeded = gasNative + (request.tokenIn === 'USDC' ? amountRaw * SCALE : 0n)
        if (native < nativeNeeded) throw new PreflightError('Not enough USDC to cover the swap amount and the network fee. Nothing was swapped.')

        stage('Confirm in your wallet...')
        const result = await executeSwap(connector, request, minReceived)
        if (!result.txHash || !/^0x[0-9a-fA-F]{64}$/.test(result.txHash)) {
          throw new PreflightError('The swap did not return a valid transaction hash, so it cannot be confirmed. Check your wallet activity before trying again.')
        }
        broadcast = result.txHash as `0x${string}`
        saveSwap(address, { hash: broadcast, tokenIn: request.tokenIn, tokenOut: request.tokenOut, savedAt: Date.now() })

        stage('Waiting for confirmation...')
        try {
          await arcPublicClient.waitForTransactionReceipt({ hash: broadcast, timeout: 90_000 })
        } catch {
          setPhase({ state: 'done', outcome: { hash: broadcast, status: 'pending' } })
          return
        }
        stage('Verifying the result onchain...')
        const verified = await verifySwap(broadcast, address, request.tokenIn, request.tokenOut)
        if (!verified) {
          setPhase({ state: 'done', outcome: { hash: broadcast, status: 'pending' } })
          return
        }
        setPhase({ state: 'done', outcome: { hash: broadcast, status: verified.status, verified } })
      } catch (e) {
        if (e instanceof PreflightError) {
          setPhase({ state: 'error', message: e.message, detail: e.detail })
          return
        }
        const { rejected, message } = describeError(e)
        const raw = exactError(e)
        const lower = raw.toLowerCase()
        let friendly = message
        if (rejected) friendly = 'You rejected the request in your wallet. Nothing was swapped.'
        else if (lower.includes('expired') || lower.includes('quote')) friendly = 'The quote expired or the price moved. Refresh the quote and review again.'
        else if (lower.includes('slippage') || lower.includes('minimum') || lower.includes('stop limit') || lower.includes('too little')) friendly = 'The price moved below your minimum received amount, so the swap was stopped. Refresh the quote or raise the slippage tolerance.'
        if (broadcast) {
          setPhase({ state: 'done', outcome: { hash: broadcast, status: 'pending' } })
        } else {
          setPhase({ state: 'error', message: friendly, detail: rejected ? undefined : raw })
        }
      } finally {
        lock.current = false
      }
    },
    [connector, address, switchChainAsync],
  )

  return { phase, run, reset }
}
