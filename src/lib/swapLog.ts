import type { SwapSymbol } from '@/lib/swapTokens'
import { isSwapSymbol } from '@/lib/swapTokens'

/**
 * Hashes of swaps submitted from this browser. Only the hash and the pair are stored here.
 * Every amount, status and time shown in history is read back from the chain receipt.
 */
export interface SwapLogEntry {
  hash: `0x${string}`
  tokenIn: SwapSymbol
  tokenOut: SwapSymbol
  savedAt: number
}

const key = (address: string) => `galaxypay-swaps:${address.toLowerCase()}`
const MAX = 30

export function loadSwaps(address: string): SwapLogEntry[] {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(key(address)) ?? '[]')
    if (!Array.isArray(parsed)) return []
    return parsed.filter(
      (e): e is SwapLogEntry =>
        typeof e === 'object' &&
        e !== null &&
        typeof (e as SwapLogEntry).hash === 'string' &&
        /^0x[0-9a-fA-F]{64}$/.test((e as SwapLogEntry).hash) &&
        isSwapSymbol((e as SwapLogEntry).tokenIn) &&
        isSwapSymbol((e as SwapLogEntry).tokenOut),
    )
  } catch {
    return []
  }
}

export function saveSwap(address: string, entry: SwapLogEntry) {
  try {
    const rest = loadSwaps(address).filter((e) => e.hash.toLowerCase() !== entry.hash.toLowerCase())
    localStorage.setItem(key(address), JSON.stringify([...rest, entry].slice(-MAX)))
  } catch {
    // storage unavailable
  }
}
