import { useEffect, useState } from 'react'
import { erc20Abi } from 'viem'
import { usePublicClient } from 'wagmi'
import { describeError } from '@/lib/errors'
import { TARGET_CHAIN_ID, USDC_ADDRESS } from '@/lib/network'

export type Quote =
  | { status: 'idle' }
  | { status: 'loading' }
  | { status: 'ready'; feeNative: bigint }
  | { status: 'error'; message: string }

/**
 * Simulates the ERC-20 transfer against the live RPC and prices the network fee.
 * The fee is returned in the 18-decimal native view of USDC (gas units only).
 */
export function useTransferQuote(active: boolean, from?: `0x${string}`, to?: `0x${string}`, amountRaw?: bigint): Quote {
  const client = usePublicClient({ chainId: TARGET_CHAIN_ID })
  const [quote, setQuote] = useState<Quote>({ status: 'idle' })

  useEffect(() => {
    if (!active || !client || !from || !to || amountRaw === undefined) {
      setQuote({ status: 'idle' })
      return
    }
    let cancelled = false
    setQuote({ status: 'loading' })
    ;(async () => {
      try {
        const [gas, gasPrice] = await Promise.all([
          client.estimateContractGas({ address: USDC_ADDRESS, abi: erc20Abi, functionName: 'transfer', args: [to, amountRaw], account: from }),
          client.getGasPrice(),
        ])
        // 20% headroom: the fee market can move between the quote and the confirmation.
        if (!cancelled) setQuote({ status: 'ready', feeNative: (gas * gasPrice * 12n) / 10n })
      } catch (e) {
        if (!cancelled) setQuote({ status: 'error', message: describeError(e).message })
      }
    })()
    return () => {
      cancelled = true
    }
  }, [active, client, from, to, amountRaw])

  return quote
}
