import { getAddress, isAddress, parseUnits } from 'viem'
import type { Address } from 'viem'
import { TARGET_CHAIN_ID, USDC_ADDRESS } from '@/lib/network'

export type SwapSymbol = 'USDC' | 'EURC'

export interface SwapToken {
  symbol: SwapSymbol
  name: string
  address: Address
  decimals: 6
}

/**
 * Arc Mainnet EURC. Cross-checked three ways: the Arc docs contract-addresses page,
 * the Circle App Kit `Arc` chain definition, and the contract itself (symbol "EURC", 6 decimals).
 */
const EURC_ADDRESS: Address = '0xbEf5f6d51CB62b58e6A8f77868681825C6fe21c1'

export const SWAP_TOKENS: Record<SwapSymbol, SwapToken> = {
  USDC: { symbol: 'USDC', name: 'USD Coin', address: USDC_ADDRESS, decimals: 6 },
  EURC: { symbol: 'EURC', name: 'Euro Coin', address: EURC_ADDRESS, decimals: 6 },
}

export const SWAP_SYMBOLS: readonly SwapSymbol[] = ['USDC', 'EURC']

// Refuse to run with a malformed or non-checksummed token address.
for (const token of Object.values(SWAP_TOKENS)) {
  if (!isAddress(token.address, { strict: true }) || getAddress(token.address) !== token.address) {
    throw new Error(`Invalid ${token.symbol} address for chain ${TARGET_CHAIN_ID}`)
  }
}

export const SWAP_CHAIN = 'Arc' as const

export const isSwapSymbol = (value: string): value is SwapSymbol => value === 'USDC' || value === 'EURC'

/** Only USDC <-> EURC is offered, never a token against itself. */
export const isValidPair = (tokenIn: string, tokenOut: string): boolean =>
  isSwapSymbol(tokenIn) && isSwapSymbol(tokenOut) && tokenIn !== tokenOut

/** Parse a decimal string into 6-decimal base units. Extra decimals are truncated. */
export function toRaw(amount: string): bigint {
  const [whole = '0', frac = ''] = amount.split('.')
  return parseUnits(`${whole || '0'}.${frac.slice(0, 6).padEnd(1, '0')}`, 6)
}

/** Trim an SDK decimal string to at most 6 fraction digits for display. */
export function trimAmount(amount: string, max = 6): string {
  const [whole = '0', frac = ''] = amount.split('.')
  const cut = frac.slice(0, max).replace(/0+$/, '')
  return cut ? `${whole}.${cut}` : whole
}
