import { useQuery } from '@tanstack/react-query'
import { EXPLORER_BASE, TARGET_CHAIN_ID, USDC_ADDRESS } from '@/lib/network'

export interface HistoryItem {
  key: string
  type: 'sent' | 'received'
  amountRaw: bigint
  counterparty: string
  hash: string
  timestamp: string
  status: 'confirmed'
}

interface ApiParty {
  hash?: unknown
}
interface ApiTransfer {
  transaction_hash?: unknown
  log_index?: unknown
  timestamp?: unknown
  from?: ApiParty
  to?: ApiParty
  total?: { value?: unknown }
}

const isString = (v: unknown): v is string => typeof v === 'string' && v.length > 0

/**
 * USDC transfers indexed by the Arc block explorer. Indexed transfers are mined, so
 * every row is confirmed; the explorer may trail the chain by a few seconds.
 */
async function fetchHistory(address: string): Promise<HistoryItem[]> {
  const url = `${EXPLORER_BASE}/api/v2/addresses/${address}/token-transfers?type=ERC-20&token=${USDC_ADDRESS}`
  const res = await fetch(url, { headers: { accept: 'application/json' } })
  if (!res.ok) throw new Error(`History request failed (${res.status})`)
  const body = (await res.json()) as { items?: unknown }
  if (!Array.isArray(body.items)) throw new Error('Unexpected history response')

  const me = address.toLowerCase()
  const out: HistoryItem[] = []
  for (const row of body.items as ApiTransfer[]) {
    const from = row.from?.hash
    const to = row.to?.hash
    const value = row.total?.value
    if (!isString(row.transaction_hash) || !isString(from) || !isString(to) || !isString(value) || !isString(row.timestamp)) continue
    if (!/^\d+$/.test(value)) continue
    const sent = from.toLowerCase() === me
    out.push({
      key: `${row.transaction_hash}:${typeof row.log_index === 'number' || typeof row.log_index === 'string' ? row.log_index : ''}`,
      type: sent ? 'sent' : 'received',
      amountRaw: BigInt(value),
      counterparty: sent ? to : from,
      hash: row.transaction_hash,
      timestamp: row.timestamp,
      status: 'confirmed',
    })
  }
  return out
}

export const historyKey = (address: string | undefined) => ['galaxypay-history', TARGET_CHAIN_ID, address?.toLowerCase()] as const

export function useHistory(address: `0x${string}` | undefined) {
  return useQuery({
    queryKey: historyKey(address),
    queryFn: () => fetchHistory(address as string),
    enabled: Boolean(address),
    refetchInterval: 20_000,
    retry: 1,
  })
}
