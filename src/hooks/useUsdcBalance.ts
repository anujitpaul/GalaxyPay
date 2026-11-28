import { erc20Abi } from 'viem'
import { useBalance, useReadContract } from 'wagmi'
import { TARGET_CHAIN_ID, USDC_ADDRESS } from '@/lib/network'

/**
 * USDC balance for display and sending. On Arc the gas token is the same USDC pool,
 * so the 6-decimal ERC-20 view is the only balance shown. The 18-decimal native view
 * is read separately and used only to check that the wallet can pay gas.
 */
export function useUsdcBalance(address: `0x${string}` | undefined) {
  const erc20 = useReadContract({
    address: USDC_ADDRESS,
    abi: erc20Abi,
    functionName: 'balanceOf',
    args: address ? [address] : undefined,
    chainId: TARGET_CHAIN_ID,
    query: { enabled: Boolean(address), refetchInterval: 15_000 },
  })

  const native = useBalance({
    address,
    chainId: TARGET_CHAIN_ID,
    query: { enabled: Boolean(address), refetchInterval: 15_000 },
  })

  return {
    /** ERC-20 view, 6 decimals. */
    raw: erc20.data,
    /** Native gas view of the same pool, 18 decimals. Gas checks only. */
    nativeRaw: native.data?.value,
    isLoading: erc20.isLoading,
    isError: erc20.isError,
    refetch: async () => {
      await Promise.all([erc20.refetch(), native.refetch()])
    },
  }
}
