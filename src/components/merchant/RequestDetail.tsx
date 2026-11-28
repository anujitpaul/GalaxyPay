import { useEffect, useState } from 'react'
import QRCode from 'qrcode'
import { Check, Code2, ExternalLink, Link2, Share2 } from 'lucide-react'
import { copyText, formatDateTime, shortAddress } from '@/lib/format'
import { linkQuery, statusOf } from '@/lib/merchant'
import type { MerchantRequest } from '@/lib/merchant'
import { addressUrl, txUrl } from '@/lib/network'
import { buildShareLink } from '@/lib/share'

export const STATUS_LABEL = { pending: 'Awaiting payment', paid: 'Paid', expired: 'Expired', cancelled: 'Cancelled' } as const

export function StatusBadge({ status }: { status: keyof typeof STATUS_LABEL }) {
  const tone = status === 'paid' ? 'var(--success)' : status === 'pending' ? 'var(--focus)' : status === 'expired' ? 'var(--warn)' : 'var(--subtle)'
  return (
    <span
      className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-[11px] font-semibold"
      style={{ background: `color-mix(in srgb, ${tone} 15%, transparent)`, color: tone }}
    >
      <span className="size-1.5 rounded-full" style={{ background: tone }} />
      {STATUS_LABEL[status]}
    </span>
  )
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;')

interface Props {
  request: MerchantRequest
  merchant: string
  now: number
  detection: 'ok' | 'loading' | 'unavailable'
  onCancel: () => void
  onDelete: () => void
}

/** Payment link, QR code and live status for one request. */
export function RequestDetail({ request, merchant, now, detection, onCancel, onDelete }: Props) {
  const [link, setLink] = useState<{ key: string; url: string } | null>(null)
  const [qr, setQr] = useState<{ url: string; data: string } | null>(null)
  const [copied, setCopied] = useState<'link' | 'html' | null>(null)
  const canShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function'
  const status = statusOf(request, now)
  const query = linkQuery(request, merchant)

  // The link base is the app's own public address, resolved once per request.
  useEffect(() => {
    const live = { current: true }
    buildShareLink(`/?${query}`)
      .then((url) => live.current && setLink({ key: query, url }))
      .catch(() => undefined)
    return () => {
      live.current = false
    }
  }, [query])
  const url = link?.key === query ? link.url : null

  useEffect(() => {
    if (!url) return
    let cancelled = false
    QRCode.toDataURL(url, { width: 480, margin: 1, errorCorrectionLevel: 'M', color: { dark: '#12153a', light: '#ffffff' } })
      .then((data) => !cancelled && setQr({ url, data }))
      .catch(() => undefined)
    return () => {
      cancelled = true
    }
  }, [url])
  const qrData = qr?.url === url ? qr?.data : null

  const html = url
    ? `<a href="${esc(url)}" target="_blank" rel="noopener noreferrer" style="display:inline-block;padding:12px 20px;border-radius:12px;background:#4a4df0;color:#ffffff;font:600 14px/1.2 sans-serif;text-decoration:none">Pay ${esc(request.amount)} USDC with GalaxyPay</a>`
    : ''

  const copy = async (what: 'link' | 'html', text: string) => {
    if (await copyText(text)) {
      setCopied(what)
      window.setTimeout(() => setCopied(null), 1500)
    }
  }
  const share = async () => {
    if (!url) return
    try {
      await navigator.share({ title: `Payment request ${request.ref}`, text: `Pay ${request.amount} USDC (${request.ref})`, url })
    } catch {
      void copy('link', url)
    }
  }

  return (
    <div className="space-y-4">
      <div className="text-center">
        <StatusBadge status={status} />
        <p className="display mt-3 break-words text-4xl font-bold tabular-nums" style={{ color: 'var(--ink)' }}>
          {request.amount} <span className="text-lg font-medium" style={{ color: 'var(--subtle)' }}>USDC</span>
        </p>
        <p className="mt-1 text-sm" style={{ color: 'var(--muted)' }}>
          {request.ref}
          {request.description ? ` · ${request.description}` : ''}
        </p>
        {request.tagged && (
          <p className="mx-auto mt-2 max-w-xs text-pretty text-xs" style={{ color: 'var(--muted)' }}>
            Includes a unique tag ({request.baseAmount} + {(Number(request.amount) - Number(request.baseAmount)).toFixed(6)}) so this payment can be matched exactly.
          </p>
        )}
      </div>

      {status === 'paid' && request.paid ? (
        <div className="inner space-y-2 p-4 text-sm">
          <p className="font-semibold" style={{ color: 'var(--success)' }}>
            <Check className="mr-1 inline size-4" /> Payment confirmed onchain
          </p>
          <p style={{ color: 'var(--muted)' }}>
            From{' '}
            <a href={addressUrl(request.paid.from)} target="_blank" rel="noopener noreferrer" className="mono hover:underline" title={request.paid.from}>
              {shortAddress(request.paid.from)}
            </a>{' '}
            on {formatDateTime(new Date(request.paid.at).toISOString())}
          </p>
          <a href={txUrl(request.paid.hash)} target="_blank" rel="noopener noreferrer" className="mono inline-flex min-h-[28px] items-center gap-1 break-all text-xs hover:underline" style={{ color: 'var(--focus)' }}>
            {request.paid.hash} <ExternalLink className="size-3 shrink-0" />
          </a>
        </div>
      ) : (
        <>
          <div className="flex justify-center">
            <div className="rounded-3xl bg-white p-3" style={{ boxShadow: '0 20px 50px -20px rgba(70,60,220,0.55)' }}>
              {qrData ? (
                <img src={qrData} alt={`QR code for payment request ${request.ref}`} width={208} height={208} className="aspect-square w-[min(13rem,62vw)]" />
              ) : (
                <div className="flex aspect-square w-[min(13rem,62vw)] items-center justify-center text-xs text-slate-500">Generating QR...</div>
              )}
            </div>
          </div>
          <div className="inner p-3">
            <span className="label">Payment link</span>
            <p className="mono break-all text-xs" style={{ color: 'var(--ink)' }}>{url ?? '...'}</p>
          </div>
          <div className={`grid gap-2 ${canShare ? 'grid-cols-2' : 'grid-cols-1'}`}>
            <button type="button" disabled={!url} onClick={() => url && void copy('link', url)} className="btn-primary">
              {copied === 'link' ? <Check className="size-4" /> : <Link2 className="size-4" />}
              {copied === 'link' ? 'Copied' : 'Copy link'}
            </button>
            {canShare && (
              <button type="button" disabled={!url} onClick={() => void share()} className="btn-ghost">
                <Share2 className="size-4" /> Share
              </button>
            )}
          </div>
          <button type="button" disabled={!url} onClick={() => void copy('html', html)} className="btn-ghost w-full">
            {copied === 'html' ? <Check className="size-4" /> : <Code2 className="size-4" />}
            {copied === 'html' ? 'Copied' : 'Copy "Pay with GalaxyPay" button HTML'}
          </button>
          <p className="text-pretty text-center text-xs" style={{ color: 'var(--muted)' }}>
            {detection === 'unavailable'
              ? 'Automatic payment detection is unavailable right now (the Arc explorer index could not be reached). Check your wallet history.'
              : status === 'pending'
                ? 'This page updates when a payment of the exact amount arrives. Each match is confirmed against the transaction receipt.'
                : status === 'expired'
                  ? 'This request expired. Customers see a warning on the link, and a late payment is still matched.'
                  : 'This request was cancelled. Customers who open the link can still pay, so remove it only after you stop sharing it.'}
          </p>
        </>
      )}

      <div className="flex gap-2">
        {status === 'pending' && (
          <button type="button" onClick={onCancel} className="btn-ghost flex-1">Cancel request</button>
        )}
        <button type="button" onClick={onDelete} className="btn-ghost flex-1" aria-label="Remove from list">
          Remove from list
        </button>
      </div>
    </div>
  )
}
