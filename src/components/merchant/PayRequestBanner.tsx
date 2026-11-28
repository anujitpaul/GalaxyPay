import { AlertTriangle, ShieldCheck, Store, X } from 'lucide-react'
import { shortAddress } from '@/lib/format'
import type { PayLink } from '@/lib/merchant'

type Parsed = { ok: true; link: PayLink } | { ok: false; error: string }

interface Props {
  parsed: Parsed
  now: number
  connected: boolean
  wrongNetwork: boolean
  onPay: (link: PayLink) => void
  onConnect: () => void
  onDismiss: () => void
}

/** Customer side: a merchant payment link opened in GalaxyPay. Nothing is sent until the user reviews and confirms. */
export function PayRequestBanner({ parsed, now, connected, wrongNetwork, onPay, onConnect, onDismiss }: Props) {
  if (!parsed.ok) {
    return (
      <div role="alert" className="flex items-start gap-3 rounded-2xl p-3.5 sm:p-4" style={{ background: 'color-mix(in srgb, var(--danger) 12%, transparent)', border: '1px solid color-mix(in srgb, var(--danger) 38%, transparent)' }}>
        <AlertTriangle className="mt-0.5 size-5 shrink-0" style={{ color: 'var(--danger)' }} />
        <p className="min-w-0 flex-1 text-sm" style={{ color: 'var(--ink)' }}>
          <span className="font-semibold">This payment link is not valid.</span> <span style={{ color: 'var(--muted)' }}>Ask the sender for a new one: {parsed.error}.</span>
        </p>
        <button type="button" onClick={onDismiss} aria-label="Dismiss" className="flex size-11 shrink-0 items-center justify-center rounded-xl hover:bg-[var(--surface-2)]">
          <X className="size-4" />
        </button>
      </div>
    )
  }
  const { link } = parsed
  const expired = link.expiresAt !== undefined && link.expiresAt <= now
  return (
    <section
      aria-label="Payment request"
      className="rounded-2xl p-4 sm:p-5"
      style={{ background: 'color-mix(in srgb, var(--focus) 10%, var(--surface))', border: '1px solid color-mix(in srgb, var(--focus) 35%, transparent)' }}
    >
      <div className="flex items-start gap-3">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-xl text-white" style={{ background: 'var(--grad)' }}>
          <Store className="size-5" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-xs font-semibold uppercase" style={{ color: 'var(--subtle)', letterSpacing: '0.08em' }}>Payment request</p>
          <p className="display break-words text-2xl font-bold tabular-nums sm:text-3xl" style={{ color: 'var(--ink)' }}>
            {link.amount} <span className="text-base font-medium" style={{ color: 'var(--subtle)' }}>USDC</span>
          </p>
          <p className="mt-1 break-words text-sm" style={{ color: 'var(--ink-2)' }}>
            {link.merchantName ? <span className="font-semibold">{link.merchantName}</span> : 'A merchant'} · <span className="mono text-xs" title={link.to}>{shortAddress(link.to, 8, 6)}</span>
          </p>
          {(link.ref || link.description) && (
            <p className="mt-0.5 break-words text-xs" style={{ color: 'var(--muted)' }}>
              {link.ref}
              {link.description ? ` · ${link.description}` : ''}
            </p>
          )}
        </div>
        <button type="button" onClick={onDismiss} aria-label="Dismiss payment request" className="-mr-1 -mt-1 flex size-11 shrink-0 items-center justify-center rounded-xl hover:bg-[var(--surface-2)]" style={{ color: 'var(--muted)' }}>
          <X className="size-4" />
        </button>
      </div>

      {expired && (
        <p role="alert" className="mt-3 rounded-xl px-3 py-2 text-xs font-medium" style={{ background: 'color-mix(in srgb, var(--warn) 15%, transparent)', color: 'var(--ink)' }}>
          This request has expired. Ask the merchant for a fresh link before paying.
        </p>
      )}
      <p className="mt-3 flex items-start gap-1.5 text-xs" style={{ color: 'var(--muted)' }}>
        <ShieldCheck className="mt-0.5 size-3.5 shrink-0" />
        Only pay if you trust whoever sent this link. You will review the full address before confirming in your wallet.
      </p>

      <button type="button" onClick={() => (connected ? onPay(link) : onConnect())} disabled={connected && (expired || wrongNetwork)} className="btn-primary mt-4 w-full sm:w-auto">
        {!connected ? 'Connect wallet to pay' : wrongNetwork ? 'Switch network to pay' : expired ? 'Request expired' : `Review and pay ${link.amount} USDC`}
      </button>
    </section>
  )
}
