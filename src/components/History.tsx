import { useMemo, useState } from 'react'
import { ArrowDownLeft, ArrowLeftRight, ArrowUpRight, ExternalLink, RefreshCw, StickyNote, XCircle } from 'lucide-react'
import { useHistory } from '@/hooks/useHistory'
import { useSwapHistory } from '@/hooks/useSwapHistory'
import { addressUrl, txUrl } from '@/lib/network'
import { formatDateTime, formatUsdcDisplay, shortAddress, shortHash } from '@/lib/format'
import { getNote } from '@/lib/notes'

const PAGE = 8

type Tone = 'neutral' | 'positive'
interface Line {
  key: string
  kind: 'sent' | 'received' | 'swap' | 'failed'
  title: string
  /** Verified amounts, from the explorer index or the transaction receipt. */
  amounts: { text: string; tone: Tone }[]
  counterparty?: string
  timestamp: string
  ts: number
  status: 'Confirmed' | 'Failed'
  hash: string
  note?: string
}

export function History({ address }: { address?: `0x${string}` }) {
  const { data, isLoading, isError, isFetching, refetch } = useHistory(address)
  const swaps = useSwapHistory(address)
  const [shown, setShown] = useState(PAGE)

  // Swaps (verified against their receipts) and USDC transfers, newest first. A swap's USDC
  // leg also appears in the transfer index, so it is shown once, as the swap.
  const lines = useMemo<Line[]>(() => {
    const swapRows = swaps.data ?? []
    const swapHashes = new Set(swapRows.map((x) => x.hash.toLowerCase()))
    const out: Line[] = []
    for (const s of swapRows) {
      const ok = s.status === 'success'
      out.push({
        key: s.key,
        kind: ok ? 'swap' : 'failed',
        title: `Swapped ${s.tokenIn} to ${s.tokenOut}`,
        amounts: ok
          ? [
              { text: s.soldRaw !== undefined ? `-${formatUsdcDisplay(s.soldRaw)} ${s.tokenIn}` : `${s.tokenIn} amount not readable`, tone: 'neutral' },
              { text: s.receivedRaw !== undefined ? `+${formatUsdcDisplay(s.receivedRaw)} ${s.tokenOut}` : `${s.tokenOut} amount not readable`, tone: 'positive' },
            ]
          : [],
        timestamp: s.timestamp,
        ts: Date.parse(s.timestamp),
        status: ok ? 'Confirmed' : 'Failed',
        hash: s.hash,
      })
    }
    for (const t of data ?? []) {
      if (swapHashes.has(t.hash.toLowerCase())) continue
      const sent = t.type === 'sent'
      out.push({
        key: t.key,
        kind: sent ? 'sent' : 'received',
        title: sent ? 'Sent' : 'Received',
        amounts: [{ text: `${sent ? '-' : '+'}${formatUsdcDisplay(t.amountRaw)} USDC`, tone: sent ? 'neutral' : 'positive' }],
        counterparty: t.counterparty,
        timestamp: t.timestamp,
        ts: Date.parse(t.timestamp),
        status: 'Confirmed',
        hash: t.hash,
        note: sent ? getNote(t.hash) : undefined,
      })
    }
    return out.sort((a, b) => (Number.isNaN(b.ts) ? 0 : b.ts) - (Number.isNaN(a.ts) ? 0 : a.ts))
  }, [data, swaps.data])
  const hasSwaps = (swaps.data?.length ?? 0) > 0
  const visible = lines.slice(0, shown)

  return (
    <section className="card p-4 sm:p-6" aria-label="Recent transactions">
      <div className="flex items-center justify-between gap-3">
        <h2 className="display text-lg font-bold" style={{ color: 'var(--ink)' }}>
          Recent transactions
        </h2>
        {address && (
          <button type="button" onClick={() => void refetch()} aria-label="Refresh transactions" className="flex size-11 shrink-0 items-center justify-center rounded-xl hover:bg-[var(--surface-2)]" style={{ color: 'var(--muted)' }}>
            <RefreshCw className={`size-4 ${isFetching ? 'animate-spin' : ''}`} />
          </button>
        )}
      </div>

      <div className="mt-2">
        {!address ? (
          <Empty title="Connect your wallet" body="Your USDC transfers and swaps appear here once a wallet is connected." />
        ) : isLoading ? (
          <ul className="space-y-3" aria-busy="true">
            {[0, 1, 2].map((i) => (
              <li key={i} className="inner h-[68px] animate-pulse" />
            ))}
          </ul>
        ) : isError && !hasSwaps ? (
          <Empty
            title="History is unavailable"
            body="The Arc explorer index could not be reached, so no transactions are shown. Your balance and transfers are not affected."
            action={
              <button type="button" onClick={() => void refetch()} className="btn-ghost mt-4">
                Try again
              </button>
            }
          />
        ) : lines.length === 0 ? (
          <Empty title="No transactions yet" body="Sent and received USDC, and swaps made in this browser, will show up here." />
        ) : (
          <>
            {isError && (
              <p className="mt-1 rounded-xl px-3 py-2 text-xs" style={{ background: 'var(--surface-2)', color: 'var(--muted)' }}>
                USDC transfer history is unavailable right now (the Arc explorer index could not be reached). Only swaps are shown.
              </p>
            )}
            {/* Cards on narrow containers, a table once the card is wide enough. */}
            <div className="hx">
              <ul className="hx-cards divide-y" style={{ borderColor: 'var(--border)' }}>
                {visible.map((l) => (
                  <CardRow key={l.key} line={l} />
                ))}
              </ul>
              <div className="hx-table" role="table" aria-label="Transactions">
                <div role="row" className="hx-grid label !mb-0 border-b px-1 pb-2" style={{ borderColor: 'var(--border)' }}>
                  <span role="columnheader">Type</span>
                  <span role="columnheader">Amount</span>
                  <span role="columnheader">Wallet</span>
                  <span role="columnheader">Date</span>
                  <span role="columnheader">Status</span>
                </div>
                {visible.map((l) => (
                  <TableRow key={l.key} line={l} />
                ))}
              </div>
            </div>
            {lines.length > shown && (
              <button type="button" onClick={() => setShown((n) => n + PAGE)} className="btn-ghost mt-3 w-full">
                Show more
              </button>
            )}
          </>
        )}
      </div>
    </section>
  )
}

function KindIcon({ kind }: { kind: Line['kind'] }) {
  const style =
    kind === 'received'
      ? { background: 'color-mix(in srgb, var(--success) 16%, transparent)', color: 'var(--success)' }
      : kind === 'swap'
        ? { background: 'color-mix(in srgb, var(--focus) 16%, transparent)', color: 'var(--focus)' }
        : kind === 'failed'
          ? { background: 'color-mix(in srgb, var(--danger) 16%, transparent)', color: 'var(--danger)' }
          : { background: 'var(--surface-2)', color: 'var(--ink-2)' }
  return (
    <span className="flex size-10 shrink-0 items-center justify-center rounded-xl" style={style}>
      {kind === 'sent' ? <ArrowUpRight className="size-5" /> : kind === 'received' ? <ArrowDownLeft className="size-5" /> : kind === 'swap' ? <ArrowLeftRight className="size-5" /> : <XCircle className="size-5" />}
    </span>
  )
}

const amountColor = (tone: Tone) => (tone === 'positive' ? 'var(--success)' : 'var(--ink)')

function HashLink({ hash, compact = false }: { hash: string; compact?: boolean }) {
  return (
    <a href={txUrl(hash)} target="_blank" rel="noopener noreferrer" className="mono inline-flex min-h-[28px] max-w-full items-center gap-1 hover:underline" title={hash}>
      <span className="truncate">{compact ? shortAddress(hash, 6, 4) : shortHash(hash)}</span> <ExternalLink className="size-3 shrink-0" />
    </a>
  )
}

function Counterparty({ line }: { line: Line }) {
  if (!line.counterparty) return <span style={{ color: 'var(--subtle)' }}>Circle swap on Arc</span>
  return (
    <a href={addressUrl(line.counterparty)} target="_blank" rel="noopener noreferrer" className="mono inline-flex min-h-[28px] items-center hover:underline" title={line.counterparty}>
      {shortAddress(line.counterparty)}
    </a>
  )
}

function CardRow({ line }: { line: Line }) {
  const failed = line.status === 'Failed'
  return (
    <li className="flex items-start gap-3 py-3.5" style={{ borderColor: 'var(--border)' }}>
      <span className="mt-0.5">
        <KindIcon kind={line.kind} />
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex items-start justify-between gap-3">
          <span className="min-w-0 break-words text-sm font-semibold" style={{ color: 'var(--ink)' }}>
            {line.title}
          </span>
          <span className="shrink-0 text-right">
            {line.amounts.map((a) => (
              <span key={a.text} className="display block text-sm font-bold tabular-nums sm:text-base" style={{ color: amountColor(a.tone) }}>
                {a.text}
              </span>
            ))}
          </span>
        </div>
        {line.kind !== 'failed' && (
          <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs" style={{ color: 'var(--muted)' }}>
            <span>{line.kind === 'sent' ? 'To' : line.kind === 'received' ? 'From' : 'Via'}</span>
            <Counterparty line={line} />
          </div>
        )}
        <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs" style={{ color: 'var(--subtle)' }}>
          <span>{formatDateTime(line.timestamp)}</span>
          <span className="font-semibold" style={{ color: failed ? 'var(--danger)' : 'var(--success)' }}>
            {line.status}
          </span>
          <HashLink hash={line.hash} />
        </div>
        {line.note && (
          <p className="mt-1.5 inline-flex max-w-full items-start gap-1.5 break-words text-xs" style={{ color: 'var(--ink-2)' }}>
            <StickyNote className="mt-0.5 size-3 shrink-0" /> {line.note}
          </p>
        )}
      </div>
    </li>
  )
}

function TableRow({ line }: { line: Line }) {
  const failed = line.status === 'Failed'
  return (
    <div role="row" className="hx-grid items-center border-b px-1 py-3 text-sm last:border-b-0" style={{ borderColor: 'var(--border)' }}>
      <span role="cell" className="flex min-w-0 items-center gap-3">
        <KindIcon kind={line.kind} />
        <span className="min-w-0">
          <span className="block truncate font-semibold" style={{ color: 'var(--ink)' }}>{line.title}</span>
          {line.note && <span className="block truncate text-xs" style={{ color: 'var(--muted)' }} title={line.note}>{line.note}</span>}
        </span>
      </span>
      <span role="cell" className="min-w-0 font-bold tabular-nums">
        {line.amounts.length === 0 ? <span style={{ color: 'var(--subtle)' }}>No funds moved</span> : line.amounts.map((a) => (
          <span key={a.text} className="block truncate" style={{ color: amountColor(a.tone) }}>{a.text}</span>
        ))}
      </span>
      <span role="cell" className="min-w-0 truncate text-xs" style={{ color: 'var(--muted)' }}>
        {line.kind === 'failed' ? <span style={{ color: 'var(--subtle)' }}>-</span> : <Counterparty line={line} />}
      </span>
      <span role="cell" className="min-w-0 text-xs" style={{ color: 'var(--muted)' }}>{formatDateTime(line.timestamp)}</span>
      <span role="cell" className="min-w-0 text-xs">
        <span className="block font-semibold" style={{ color: failed ? 'var(--danger)' : 'var(--success)' }}>{line.status}</span>
        <span className="block" style={{ color: 'var(--subtle)' }}><HashLink hash={line.hash} compact /></span>
      </span>
    </div>
  )
}

function Empty({ title, body, action }: { title: string; body: string; action?: React.ReactNode }) {
  return (
    <div className="flex flex-col items-center px-4 py-10 text-center">
      <p className="text-sm font-semibold" style={{ color: 'var(--ink)' }}>
        {title}
      </p>
      <p className="mt-1 max-w-xs text-pretty text-xs" style={{ color: 'var(--muted)' }}>
        {body}
      </p>
      {action}
    </div>
  )
}
