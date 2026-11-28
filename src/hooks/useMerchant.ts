import { useCallback, useEffect, useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useHistory } from '@/hooks/useHistory'
import { buildRequest, loadRequests, matchPayments, saveRequests, toRaw, verifyIncoming } from '@/lib/merchant'
import type { IncomingTransfer, MerchantRequest, NewRequestInput } from '@/lib/merchant'

/** Persists a verified payment so it survives reloads, without touching React state. */
function persistPaid(address: string, id: string, paid: NonNullable<MerchantRequest['paid']>) {
  const list = loadRequests(address)
  saveRequests(address, list.map((r) => (r.id === id && !r.paid ? { ...r, paid } : r)))
}

/**
 * Merchant payment requests for the connected wallet. A request turns "paid" only when a real
 * USDC transfer of the exact amount reached the wallet after the request was created, and the
 * transaction receipt confirms it onchain.
 */
export function useMerchant(address: `0x${string}` | undefined) {
  const [state, setState] = useState(() => ({ address, list: address ? loadRequests(address) : [] }))
  if (state.address !== address) setState({ address, list: address ? loadRequests(address) : [] })
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), 15_000)
    return () => window.clearInterval(t)
  }, [])

  const history = useHistory(address)
  const incoming = useMemo<IncomingTransfer[]>(
    () =>
      (history.data ?? [])
        .filter((t) => t.type === 'received')
        .map((t) => ({ hash: t.hash as `0x${string}`, from: t.counterparty, amountRaw: t.amountRaw, at: Date.parse(t.timestamp) }))
        .filter((t) => !Number.isNaN(t.at)),
    [history.data],
  )
  const candidates = useMemo(() => matchPayments(state.list, incoming), [state.list, incoming])
  const candidateKey = candidates.map((c) => `${c.id}:${c.transfer.hash}`).join(',')

  const verified = useQuery({
    queryKey: ['galaxypay-merchant-verify', address?.toLowerCase(), candidateKey],
    enabled: Boolean(address) && candidates.length > 0,
    staleTime: Infinity,
    retry: 1,
    queryFn: async () => {
      const out: { id: string; paid: NonNullable<MerchantRequest['paid']> }[] = []
      for (const c of candidates) {
        const req = state.list.find((r) => r.id === c.id)
        if (!req || !address) continue
        const v = await verifyIncoming(c.transfer.hash, address, toRaw(req.amount))
        if (!v) continue
        const paid = { hash: c.transfer.hash, from: v.from, at: v.at }
        persistPaid(address, c.id, paid)
        out.push({ id: c.id, paid })
      }
      return out
    },
  })

  const requests = useMemo(() => {
    const done = new Map((verified.data ?? []).map((v) => [v.id, v.paid]))
    return state.list.map((r) => (r.paid ? r : done.has(r.id) ? { ...r, paid: done.get(r.id) } : r)).sort((a, b) => b.createdAt - a.createdAt)
  }, [state.list, verified.data])

  const create = useCallback(
    (input: NewRequestInput): { ok: true; request: MerchantRequest } | { ok: false; field: 'amount' | 'ref' | 'general'; message: string } => {
      if (!address) return { ok: false, field: 'general', message: 'Connect your wallet first.' }
      const list = loadRequests(address)
      const result = buildRequest(input, list, Date.now())
      if (!result.ok) return result
      const next = [...list, result.request]
      saveRequests(address, next)
      setState({ address, list: next })
      return result
    },
    [address],
  )

  const mutate = useCallback(
    (fn: (list: MerchantRequest[]) => MerchantRequest[]) => {
      if (!address) return
      const next = fn(loadRequests(address))
      saveRequests(address, next)
      setState({ address, list: next })
    },
    [address],
  )

  const cancel = useCallback((id: string) => mutate((l) => l.map((r) => (r.id === id && !r.paid ? { ...r, cancelled: true } : r))), [mutate])
  const remove = useCallback((id: string) => mutate((l) => l.filter((r) => r.id !== id)), [mutate])

  const detection: 'ok' | 'loading' | 'unavailable' = history.isError ? 'unavailable' : history.isLoading ? 'loading' : 'ok'
  return { requests, now, create, cancel, remove, detection }
}
