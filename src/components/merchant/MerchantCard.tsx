import { Plus, Store } from 'lucide-react'
import { StatusBadge } from '@/components/merchant/RequestDetail'
import { formatDateTime } from '@/lib/format'
import { statusOf } from '@/lib/merchant'
import type { MerchantRequest } from '@/lib/merchant'

interface Props {
  address?: string
  requests: MerchantRequest[]
  now: number
  detection: 'ok' | 'loading' | 'unavailable'
  onNew: () => void
  onOpen: (id: string) => void
}

/** Dashboard card: recent payment requests and their live status. */
export function MerchantCard({ address, requests, now, detection, onNew, onOpen }: Props) {
  const recent = requests.slice(0, 5)
  return (
    <section className="card p-5 sm:p-6" aria-label="Merchant payment gateway">
      <div className="flex items-center justify-between gap-3">
        <h2 className="display flex items-center gap-2 text-lg font-bold" style={{ color: 'var(--ink)' }}>
          <Store className="size-5 shrink-0" style={{ color: 'var(--focus)' }} /> Merchant
        </h2>
        <button type="button" onClick={onNew} disabled={!address} className="btn-ghost !min-h-[44px] !px-3.5 text-xs">
          <Plus className="size-4" /> New request
        </button>
      </div>

      {!address ? (
        <p className="mt-3 text-xs" style={{ color: 'var(--muted)' }}>Connect your wallet to accept USDC payments with links and QR codes.</p>
      ) : recent.length === 0 ? (
        <p className="mt-3 text-pretty text-xs" style={{ color: 'var(--muted)' }}>
          Create a payment request, share the link or QR code, and see it marked paid when the USDC arrives in your wallet.
        </p>
      ) : (
        <ul className="mt-3 divide-y" style={{ borderColor: 'var(--border)' }}>
          {recent.map((r) => (
            <li key={r.id} style={{ borderColor: 'var(--border)' }}>
              <button type="button" onClick={() => onOpen(r.id)} className="flex min-h-[56px] w-full items-center justify-between gap-3 py-2 text-left">
                <span className="min-w-0">
                  <span className="block truncate text-sm font-semibold" style={{ color: 'var(--ink)' }}>{r.ref}</span>
                  <span className="block text-xs" style={{ color: 'var(--subtle)' }}>{formatDateTime(new Date(r.createdAt).toISOString())}</span>
                </span>
                <span className="flex shrink-0 flex-col items-end gap-1">
                  <span className="display text-sm font-bold tabular-nums" style={{ color: 'var(--ink)' }}>{r.amount} USDC</span>
                  <StatusBadge status={statusOf(r, now)} />
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}

      {address && detection === 'unavailable' && (
        <p className="mt-3 text-xs" style={{ color: 'var(--muted)' }}>Automatic payment detection is unavailable right now (the Arc explorer index could not be reached).</p>
      )}
    </section>
  )
}
