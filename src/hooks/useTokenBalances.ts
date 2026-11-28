import { erc20Abi } from 'viem'
import { useReadContract } from 'wagmi'
import { TARGET_CHAIN_ID } from '@/lib/network'
import { SWAP_TOKENS } from '@/lib/swapTokens'

/** ERC-20 balances (6 decimals) of the two swap tokens, read from Arc Mainnet. */
export function useTokenBalances(address: `0x${string}` | undefined, enabled = true) {
  const query = { enabled: Boolean(address) && enabled, refetchInterval: 15_000 }
  const usdc = useReadContract({ address: SWAP_TOKENS.USDC.address, abi: erc20Abi, functionName: 'balanceOf', args: address ? [address] : undefined, chainId: TARGET_CHAIN_ID, query })
  const eurc = useReadContract({ address: SWAP_TOKENS.EURC.address, abi: erc20Abi, functionName: 'balanceOf', args: address ? [address] : undefined, chainId: TARGET_CHAIN_ID, query })
  return {
    balances: { USDC: usdc.data, EURC: eurc.data } as const,
    isError: usdc.isError || eurc.isError,
    refetch: async () => {
      await Promise.all([usdc.refetch(), eurc.refetch()])
    },
  }
}
