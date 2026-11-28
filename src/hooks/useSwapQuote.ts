import { useCallback, useEffect, useState } from 'react'
import type { Connector } from 'wagmi'
import type { SwapEstimate } from '@circle-fin/app-kit'
import { exactError } from '@/lib/preflight'
import { estimateSwap } from '@/lib/swapKit'
import type { SwapSymbol } from '@/lib/swapTokens'

export type SwapQuote =
  | { status: 'idle'; refresh: () => void }
  | { status: 'loading'; refresh: () => void }
  | { status: 'error'; message: string; refresh: () => void }
  | { status: 'ready'; estimate: SwapEstimate; at: number; refreshing: boolean; refresh: () => void }

/** A quote is a price snapshot, not a promise. It is treated as expired after this long. */
export const QUOTE_TTL_MS = 30_000
const AUTO_REFRESH_MS = 15_000

interface Params {
  connector?: Connector
  account?: string
  tokenIn: SwapSymbol
  tokenOut: SwapSymbol
  /** Normalised amount, or null while the input is empty or invalid. */
  amountIn: string | null
  slippageBps: number
  enabled: boolean
  autoRefresh: boolean
}

interface Result {
  key: string
  nonce: number
  at: number
  estimate?: SwapEstimate
  message?: string
}

/** Live App Kit `estimateSwap()` quote for the current inputs. Never executes anything. */
export function useSwapQuote({ connector, account, tokenIn, tokenOut, amountIn, slippageBps, enabled, autoRefresh }: Params): SwapQuote {
  const [nonce, setNonce] = useState(0)
  const [result, setResult] = useState<Result | null>(null)
  const refresh = useCallback(() => setNonce((n) => n + 1), [])

  const key = enabled && connector && account && amountIn ? [account, tokenIn, tokenOut, amountIn, slippageBps].join('|') : null

  useEffect(() => {
    if (!key || !connector || !account || !amountIn) return
    let cancelled = false
    const timer = setTimeout(() => {
      void (async () => {
        try {
          const estimate = await estimateSwap(connector, account, { tokenIn, tokenOut, amountIn, slippageBps })
          if (!cancelled) setResult({ key, nonce, at: Date.now(), estimate })
        } catch (e) {
          if (!cancelled) setResult({ key, nonce, at: Date.now(), message: exactError(e) })
        }
      })()
    }, 350)
    return () => {
      cancelled = true
      clearTimeout(timer)
    }
  }, [key, nonce, connector, account, tokenIn, tokenOut, amountIn, slippageBps])

  useEffect(() => {
    if (!key || !autoRefresh) return
    const id = setInterval(() => setNonce((n) => n + 1), AUTO_REFRESH_MS)
    return () => clearInterval(id)
  }, [key, autoRefresh])

  if (!key) return { status: 'idle', refresh }
  if (!result || result.key !== key) return { status: 'loading', refresh }
  const refreshing = result.nonce !== nonce
  if (result.estimate) return { status: 'ready', estimate: result.estimate, at: result.at, refreshing, refresh }
  if (refreshing) return { status: 'loading', refresh }
  return { status: 'error', message: result.message ?? 'The quote failed.', refresh }
}
