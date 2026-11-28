import { useQuery } from '@tanstack/react-query'
import { TARGET_CHAIN_ID } from '@/lib/network'
import { loadSwaps } from '@/lib/swapLog'
import { verifySwap } from '@/lib/swapKit'
import type { SwapSymbol } from '@/lib/swapTokens'

export interface SwapHistoryItem {
  key: string
  hash: `0x${string}`
  tokenIn: SwapSymbol
  tokenOut: SwapSymbol
  status: 'success' | 'reverted'
  /** Sold and received are read from the transaction receipt, never from the quote. */
  soldRaw?: bigint
  receivedRaw?: bigint
  timestamp: string
}

export const swapHistoryKey = (address: string | undefined) => ['galaxypay-swap-history', TARGET_CHAIN_ID, address?.toLowerCase()] as const

/**
 * Swaps submitted from this browser, each confirmed against its onchain receipt.
 * Swaps whose receipt is not yet available are left out rather than guessed.
 */
export function useSwapHistory(address: `0x${string}` | undefined) {
  return useQuery({
    queryKey: swapHistoryKey(address),
    enabled: Boolean(address),
    refetchInterval: 15_000,
    retry: 1,
    queryFn: async (): Promise<SwapHistoryItem[]> => {
      if (!address) return []
      const entries = loadSwaps(address).slice(-20)
      const settled = await Promise.allSettled(entries.map((e) => verifySwap(e.hash, address, e.tokenIn, e.tokenOut)))
      const out: SwapHistoryItem[] = []
      settled.forEach((res, i) => {
        const entry = entries[i]
        if (!entry || res.status !== 'fulfilled' || !res.value) return
        out.push({ key: `swap:${entry.hash}`, hash: entry.hash, tokenIn: entry.tokenIn, tokenOut: entry.tokenOut, ...res.value })
      })
      return out
    },
  })
}
