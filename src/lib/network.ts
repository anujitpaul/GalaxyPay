import { arcTestnet } from 'viem/chains'
import type { Address } from 'viem'
import { buildAddressExplorerUrl, buildTxExplorerUrl, getUsdc, requireChain } from '@/onchain-facts'

/**
 * The one network GalaxyPay talks to. Every chain fact below is read from the
 * Arc Studio registry (`@/onchain-facts`), never typed by hand.
 */
export const TARGET_CHAIN = arcTestnet
export const TARGET_CHAIN_ID: typeof arcTestnet.id = arcTestnet.id

const chainFacts = requireChain(TARGET_CHAIN_ID)
const usdcFacts = getUsdc(TARGET_CHAIN_ID)

if (!usdcFacts) {
  throw new Error(`USDC is not registered for chain ${TARGET_CHAIN_ID}`)
}

export const CHAIN_NAME = chainFacts.name
export const EXPLORER_BASE = chainFacts.explorerBase
export const IS_TESTNET = chainFacts.isTestnet
export const USDC_ADDRESS = usdcFacts.address as Address

export const txUrl = (hash: string) => buildTxExplorerUrl(TARGET_CHAIN_ID, hash)
export const addressUrl = (address: string) => buildAddressExplorerUrl(TARGET_CHAIN_ID, address)
