import { createPublicClient, defineChain, fallback, getAddress, http } from 'viem'
import type { Address, Transport } from 'viem'
import { buildAddressExplorerUrl, buildTxExplorerUrl, getUsdc, requireChain } from '@/onchain-facts'

/**
 * The one network GalaxyPay talks to: Arc Mainnet (chain ID 5042).
 * Chain facts come from the Arc registry (`@/onchain-facts`); the values below are
 * cross-checked against the official Arc Mainnet configuration at module load.
 */
export const TARGET_CHAIN_ID = 5042 as const

/** Official Arc Mainnet USDC (6 decimals as ERC-20, also the 18-decimal gas token). */
export const OFFICIAL_USDC_ADDRESS: Address = '0x3600000000000000000000000000000000000000'
const OFFICIAL_RPC = 'https://rpc.mainnet.arc.io'
const OFFICIAL_EXPLORER = 'https://explorer.arc.io'

const chainFacts = requireChain(TARGET_CHAIN_ID)
const usdcFacts = getUsdc(TARGET_CHAIN_ID)

if (chainFacts.isTestnet || chainFacts.chainId !== 5042) {
  throw new Error('GalaxyPay is configured for Arc Mainnet (chain ID 5042) only.')
}
if (!usdcFacts || getAddress(usdcFacts.address) !== getAddress(OFFICIAL_USDC_ADDRESS) || usdcFacts.decimals !== 6) {
  throw new Error('USDC contract does not match the official Arc Mainnet USDC. Refusing to start.')
}
if (chainFacts.rpcUrls[0] !== OFFICIAL_RPC || chainFacts.explorerBase !== OFFICIAL_EXPLORER) {
  throw new Error('Arc Mainnet RPC or explorer does not match the official configuration. Refusing to start.')
}

export const CHAIN_NAME = 'Arc Mainnet'
export const EXPLORER_BASE = OFFICIAL_EXPLORER
export const PRIMARY_RPC_URL = OFFICIAL_RPC
export const USDC_ADDRESS: Address = OFFICIAL_USDC_ADDRESS

/** Optional backup RPC (VITE_ARC_BACKUP_RPC_URL). Used only if the primary endpoint fails. */
function readBackupRpc(): string | undefined {
  const raw = import.meta.env.VITE_ARC_BACKUP_RPC_URL?.trim()
  if (!raw) return undefined
  try {
    const url = new URL(raw)
    if (url.protocol !== 'https:') return undefined
    return url.toString()
  } catch {
    return undefined
  }
}
export const BACKUP_RPC_URL = readBackupRpc()

/**
 * The chain definition used by wagmi, the public client and the wallet. Only the official
 * RPC is listed here, because this is also what gets added to the user's wallet.
 */
export const TARGET_CHAIN = defineChain({
  id: TARGET_CHAIN_ID,
  name: CHAIN_NAME,
  nativeCurrency: { name: 'USDC', symbol: 'USDC', decimals: 18 },
  rpcUrls: { default: { http: [PRIMARY_RPC_URL] } },
  blockExplorers: { default: { name: 'Arc Explorer', url: EXPLORER_BASE } },
})

/** Primary RPC first; the backup (if configured) is used when the primary errors. */
export function createArcTransport(): Transport {
  const primary = http(PRIMARY_RPC_URL, { retryCount: 1, timeout: 12_000 })
  if (!BACKUP_RPC_URL) return primary
  return fallback([primary, http(BACKUP_RPC_URL, { retryCount: 1, timeout: 12_000 })], { retryCount: 0 })
}

/** Read-only client on the same chain and transport as the wagmi config. */
export const arcPublicClient = createPublicClient({ chain: TARGET_CHAIN, transport: createArcTransport() })

export const txUrl = (hash: string) => buildTxExplorerUrl(TARGET_CHAIN_ID, hash)
export const addressUrl = (address: string) => buildAddressExplorerUrl(TARGET_CHAIN_ID, address)
