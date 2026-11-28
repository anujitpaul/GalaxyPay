import { useState } from 'react'
import { ArrowLeft } from 'lucide-react'
import { Sheet } from '@/components/Sheet'
import { RequestDetail } from '@/components/merchant/RequestDetail'
import { EXPIRY_OPTIONS, validateAmount } from '@/lib/merchant'
import type { MerchantRequest, NewRequestInput } from '@/lib/merchant'

type View = { kind: 'create' } | { kind: 'detail'; id: string }
type CreateResult = { ok: true; request: MerchantRequest } | { ok: false; field: 'amount' | 'ref' | 'general'; message: string }

interface Props {
  open: boolean
  onClose: () => void
  address?: string
  requests: MerchantRequest[]
  now: number
  detection: 'ok' | 'loading' | 'unavailable'
  create: (input: NewRequestInput) => CreateResult
  cancel: (id: string) => void
  remove: (id: string) => void
  /** Which screen to show when opened. `n` changes on every request so the same target can be reopened. */
  target?: { n: number; id?: string }
}

const NAME_KEY = 'galaxypay-merchant-name'
const readName = () => {
  try {
    return localStorage.getItem(NAME_KEY) ?? ''
  } catch {
    return ''
  }
}

const nextRef = (requests: MerchantRequest[]) => `GP-${String(requests.length + 1).padStart(3, '0')}`

export function MerchantSheet({ open, onClose, address, requests, now, detection, create, cancel, remove, target }: Props) {
  const [view, setView] = useState<View>({ kind: 'create' })
  const [appliedTarget, setAppliedTarget] = useState(0)
  const [name, setName] = useState(readName)
  const [amount, setAmount] = useState('')
  const [ref, setRef] = useState(() => nextRef(requests))
  const [description, setDescription] = useState('')
  const [expiryMs, setExpiryMs] = useState<number>(60 * 60_000)
  const [tagged, setTagged] = useState(false)
  const [error, setError] = useState<{ field: string; message: string } | null>(null)

  // Open on the requested screen once per request.
  if (target && target.n !== appliedTarget) {
    setAppliedTarget(target.n)
    if (target.id) setView({ kind: 'detail', id: target.id })
    else {
      setView({ kind: 'create' })
      setRef(nextRef(requests))
      setAmount('')
      setDescription('')
      setError(null)
    }
  }

  const amountError = amount ? validateAmount(amount) : null
  const current = view.kind === 'detail' ? requests.find((r) => r.id === view.id) : undefined

  const submit = () => {
    setError(null)
    try {
      if (name.trim()) localStorage.setItem(NAME_KEY, name.trim())
    } catch {
      // storage unavailable
    }
    const result = create({ amount, ref, description, merchantName: name, expiryMs, tagged })
    if (!result.ok) {
      setError({ field: result.field, message: result.message })
      return
    }
    setView({ kind: 'detail', id: result.request.id })
  }

  const title = view.kind === 'detail' && current ? `Request ${current.ref}` : 'New payment request'

  return (
    <Sheet open={open} onClose={onClose} title={title}>
      {!address ? (
        <p className="py-8 text-center text-sm" style={{ color: 'var(--muted)' }}>Connect your wallet to create payment requests.</p>
      ) : view.kind === 'detail' && current ? (
        <div className="space-y-3">
          <button type="button" onClick={() => { setView({ kind: 'create' }); setRef(nextRef(requests)); setAmount(''); setError(null) }} className="inline-flex min-h-[44px] items-center gap-1.5 text-sm font-semibold" style={{ color: 'var(--focus)' }}>
            <ArrowLeft className="size-4" /> New request
          </button>
          <RequestDetail
            request={current}
            merchant={address}
            now={now}
            detection={detection}
            onCancel={() => cancel(current.id)}
            onDelete={() => { remove(current.id); setView({ kind: 'create' }) }}
          />
        </div>
      ) : (
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault()
            submit()
          }}
        >
          <p className="text-pretty text-xs" style={{ color: 'var(--muted)' }}>
            Customers pay your connected wallet directly in USDC. GalaxyPay never holds the funds.
          </p>

          <div>
            <label htmlFor="m-name" className="label">Business name (shown to the customer)</label>
            <input id="m-name" className="field" maxLength={40} placeholder="Optional" value={name} onChange={(e) => setName(e.target.value)} autoComplete="organization" />
          </div>

          <div>
            <label htmlFor="m-amount" className="label">Amount (USDC)</label>
            <input
              id="m-amount"
              className="field tabular-nums"
              inputMode="decimal"
              placeholder="0.00"
              value={amount}
              onChange={(e) => {
                const v = e.target.value.replace(/,/g, '.')
                if (v === '' || /^\d*\.?\d*$/.test(v)) setAmount(v)
              }}
              aria-invalid={Boolean(amountError)}
            />
            {(amountError || error?.field === 'amount') && <p role="alert" className="mt-1.5 text-xs font-medium" style={{ color: 'var(--danger)' }}>{amountError ?? error?.message}</p>}
          </div>

          <div>
            <label htmlFor="m-ref" className="label">Reference</label>
            <input id="m-ref" className="field" maxLength={40} value={ref} onChange={(e) => setRef(e.target.value)} />
            {error?.field === 'ref' && <p role="alert" className="mt-1.5 text-xs font-medium" style={{ color: 'var(--danger)' }}>{error.message}</p>}
          </div>

          <div>
            <label htmlFor="m-desc" className="label">Description (optional)</label>
            <input id="m-desc" className="field" maxLength={80} placeholder="What is this payment for?" value={description} onChange={(e) => setDescription(e.target.value)} />
          </div>

          <div>
            <label htmlFor="m-exp" className="label">Link expires</label>
            <select id="m-exp" className="field" value={expiryMs} onChange={(e) => setExpiryMs(Number(e.target.value))}>
              {EXPIRY_OPTIONS.map((o) => (
                <option key={o.value} value={o.value}>{o.label}</option>
              ))}
            </select>
          </div>

          <label className="inner flex min-h-[44px] cursor-pointer items-start gap-3 p-3.5 text-sm">
            <input type="checkbox" checked={tagged} onChange={(e) => setTagged(e.target.checked)} className="mt-0.5 size-5 shrink-0 accent-[var(--focus)]" />
            <span className="min-w-0">
              <span className="font-semibold" style={{ color: 'var(--ink)' }}>Make the amount unique</span>
              <span className="mt-0.5 block text-xs" style={{ color: 'var(--muted)' }}>
                Adds up to 0.000999 USDC so two open requests never share an amount. Use it when you expect several payments of the same size.
              </span>
            </span>
          </label>

          {error?.field === 'general' && <p role="alert" className="text-xs font-medium" style={{ color: 'var(--danger)' }}>{error.message}</p>}

          <button type="submit" disabled={!amount || Boolean(amountError)} className="btn-primary w-full">Create payment request</button>
        </form>
      )}
    </Sheet>
  )
}
