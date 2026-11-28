import { useEffect, useState } from 'react'
import { erc20Abi } from 'viem'
import { usePublicClient } from 'wagmi'
import { exactError } from '@/lib/preflight'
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
const IDLE: Quote = { status: 'idle' }
const LOADING: Quote = { status: 'loading' }

export function useTransferQuote(active: boolean, from?: `0x${string}`, to?: `0x${string}`, amountRaw?: bigint): Quote {
  const client = usePublicClient({ chainId: TARGET_CHAIN_ID })
  const key = active && client && from && to && amountRaw !== undefined ? `${from}:${to}:${amountRaw}` : null
  const [result, setResult] = useState<{ key: string; quote: Quote } | null>(null)

  useEffect(() => {
    if (!key || !client || !from || !to || amountRaw === undefined) return
    let cancelled = false
    void (async () => {
      try {
        const [gas, gasPrice] = await Promise.all([
          client.estimateContractGas({ address: USDC_ADDRESS, abi: erc20Abi, functionName: 'transfer', args: [to, amountRaw], account: from }),
          client.getGasPrice(),
        ])
        // 20% headroom: the fee market can move between the quote and the confirmation.
        if (!cancelled) setResult({ key, quote: { status: 'ready', feeNative: (gas * gasPrice * 12n) / 10n } })
      } catch (e) {
        if (!cancelled) setResult({ key, quote: { status: 'error', message: exactError(e) } })
      }
    })()
    return () => {
      cancelled = true
    }
  }, [key, client, from, to, amountRaw])

  if (!key) return IDLE
  return result?.key === key ? result.quote : LOADING
}
