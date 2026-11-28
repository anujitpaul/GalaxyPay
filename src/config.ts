/**
 * wagmi configuration: Arc Mainnet only. The transport is the same one the
 * standalone public client uses, so reads, gas estimates and receipts hit one RPC setup.
 */

import { createConfig } from 'wagmi'
import { injected } from 'wagmi/connectors'
import { createArcTransport, PRIMARY_RPC_URL, TARGET_CHAIN, TARGET_CHAIN_ID } from '@/lib/network'
import { registerChain } from './tracing'

// Pre-register chain RPC URLs so trace events show correct chain names immediately
registerChain(TARGET_CHAIN_ID, PRIMARY_RPC_URL)

export const config = createConfig({
  chains: [TARGET_CHAIN],
  connectors: [injected()],
  transports: {
    [TARGET_CHAIN_ID]: createArcTransport(),
  },
})
