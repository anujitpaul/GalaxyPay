import { useMemo, useState } from 'react'
import { ArrowDownLeft, ArrowLeftRight, ArrowUpRight, ExternalLink, RefreshCw, StickyNote, XCircle } from 'lucide-react'
import { useHistory } from '@/hooks/useHistory'
import type { HistoryItem } from '@/hooks/useHistory'
import { useSwapHistory } from '@/hooks/useSwapHistory'
import type { SwapHistoryItem } from '@/hooks/useSwapHistory'
import { addressUrl, txUrl } from '@/lib/network'
import { formatDateTime, formatUsdcDisplay, shortAddress, shortHash } from '@/lib/format'
import { getNote } from '@/lib/notes'

const PAGE = 8

type Row = ({ kind: 'transfer'; ts: number } & HistoryItem) | ({ kind: 'swap'; ts: number } & SwapHistoryItem)

export function History({ address }: { address?: `0x${string}` }) {
  const { data, isLoading, isError, isFetching, refetch } = useHistory(address)
  const swaps = useSwapHistory(address)
  const [shown, setShown] = useState(PAGE)

  // Swaps (verified against their receipts) and USDC transfers, newest first. A swap's USDC
  // leg also appears in the transfer index, so it is shown once, as the swap.
  const rows = useMemo<Row[]>(() => {
    const swapRows = swaps.data ?? []
    const swapHashes = new Set(swapRows.map((x) => x.hash.toLowerCase()))
    const merged: Row[] = [
      ...swapRows.map((x) => ({ kind: 'swap' as const, ts: Date.parse(x.timestamp), ...x })),
      ...(data ?? []).filter((t) => !swapHashes.has(t.hash.toLowerCase())).map((t) => ({ kind: 'transfer' as const, ts: Date.parse(t.timestamp), ...t })),
    ]
    return merged.sort((a, b) => (Number.isNaN(b.ts) ? 0 : b.ts) - (Number.isNaN(a.ts) ? 0 : a.ts))
  }, [data, swaps.data])
  const hasSwaps = (swaps.data?.length ?? 0) > 0

  return (
    <section className="card p-5 sm:p-6" aria-label="Recent transactions">
      <div className="flex items-center justify-between">
        <h2 className="display text-lg font-bold" style={{ color: 'var(--ink)' }}>
          Recent transactions
        </h2>
        {address && (
          <button type="button" onClick={() => void refetch()} aria-label="Refresh transactions" className="flex size-11 items-center justify-center rounded-xl hover:bg-[var(--surface-2)]" style={{ color: 'var(--muted)' }}>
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
        ) : rows.length === 0 ? (
          <Empty title="No transactions yet" body="Sent and received USDC, and swaps made in this browser, will show up here." />
        ) : (
          <>
            {isError && (
              <p className="mt-1 rounded-xl px-3 py-2 text-xs" style={{ background: 'var(--surface-2)', color: 'var(--muted)' }}>
                USDC transfer history is unavailable right now (the Arc explorer index could not be reached). Only swaps are shown.
              </p>
            )}
            <ul className="divide-y" style={{ borderColor: 'var(--border)' }}>
              {rows.slice(0, shown).map((tx) => {
                if (tx.kind === 'swap') return <SwapRow key={tx.key} swap={tx} />
                const sent = tx.type === 'sent'
                const note = sent ? getNote(tx.hash) : undefined
                return (
                  <li key={tx.key} className="flex items-start gap-3 py-3.5" style={{ borderColor: 'var(--border)' }}>
                    <span
                      className="mt-0.5 flex size-10 shrink-0 items-center justify-center rounded-xl"
                      style={{ background: sent ? 'var(--surface-2)' : 'color-mix(in srgb, var(--success) 16%, transparent)', color: sent ? 'var(--ink-2)' : 'var(--success)' }}
                    >
                      {sent ? <ArrowUpRight className="size-5" /> : <ArrowDownLeft className="size-5" />}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-baseline justify-between gap-3">
                        <span className="text-sm font-semibold" style={{ color: 'var(--ink)' }}>
                          {sent ? 'Sent' : 'Received'}
                        </span>
                        <span className="display text-base font-bold tabular-nums" style={{ color: sent ? 'var(--ink)' : 'var(--success)' }}>
                          {sent ? '-' : '+'}
                          {formatUsdcDisplay(tx.amountRaw)} <span className="text-xs font-medium" style={{ color: 'var(--subtle)' }}>USDC</span>
                        </span>
                      </div>
                      <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs" style={{ color: 'var(--muted)' }}>
                        <span>{sent ? 'To' : 'From'}</span>
                        <a href={addressUrl(tx.counterparty)} target="_blank" rel="noopener noreferrer" className="mono hover:underline" title={tx.counterparty}>
                          {shortAddress(tx.counterparty)}
                        </a>
                      </div>
                      <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs" style={{ color: 'var(--subtle)' }}>
                        <span>{formatDateTime(tx.timestamp)}</span>
                        <span className="font-semibold" style={{ color: 'var(--success)' }}>
                          Confirmed
                        </span>
                        <a href={txUrl(tx.hash)} target="_blank" rel="noopener noreferrer" className="mono inline-flex items-center gap-1 hover:underline" title={tx.hash}>
                          {shortHash(tx.hash)} <ExternalLink className="size-3" />
                        </a>
                      </div>
                      {note && (
                        <p className="mt-1.5 inline-flex items-center gap-1.5 text-xs" style={{ color: 'var(--ink-2)' }}>
                          <StickyNote className="size-3" /> {note}
                        </p>
                      )}
                    </div>
                  </li>
                )
              })}
            </ul>
            {rows.length > shown && (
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

function SwapRow({ swap }: { swap: SwapHistoryItem }) {
  const ok = swap.status === 'success'
  return (
    <li className="flex items-start gap-3 py-3.5" style={{ borderColor: 'var(--border)' }}>
      <span
        className="mt-0.5 flex size-10 shrink-0 items-center justify-center rounded-xl"
        style={{ background: ok ? 'color-mix(in srgb, var(--focus) 16%, transparent)' : 'color-mix(in srgb, var(--danger) 16%, transparent)', color: ok ? 'var(--focus)' : 'var(--danger)' }}
      >
        {ok ? <ArrowLeftRight className="size-5" /> : <XCircle className="size-5" />}
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex items-baseline justify-between gap-3">
          <span className="text-sm font-semibold" style={{ color: 'var(--ink)' }}>
            Swapped {swap.tokenIn} to {swap.tokenOut}
          </span>
        </div>
        {ok ? (
          <div className="mt-0.5 space-y-0.5 text-xs tabular-nums" style={{ color: 'var(--muted)' }}>
            <p>
              Sold{' '}
              <span className="font-semibold" style={{ color: 'var(--ink)' }}>
                {swap.soldRaw !== undefined ? `${formatUsdcDisplay(swap.soldRaw)} ${swap.tokenIn}` : 'amount not readable'}
              </span>
            </p>
            <p>
              Received{' '}
              <span className="font-semibold" style={{ color: 'var(--success)' }}>
                {swap.receivedRaw !== undefined ? `${formatUsdcDisplay(swap.receivedRaw)} ${swap.tokenOut}` : 'amount not readable'}
              </span>
            </p>
          </div>
        ) : (
          <p className="mt-0.5 text-xs" style={{ color: 'var(--muted)' }}>The transaction reverted. No swap happened.</p>
        )}
        <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs" style={{ color: 'var(--subtle)' }}>
          <span>{formatDateTime(swap.timestamp)}</span>
          <span className="font-semibold" style={{ color: ok ? 'var(--success)' : 'var(--danger)' }}>
            {ok ? 'Confirmed' : 'Failed'}
          </span>
          <a href={txUrl(swap.hash)} target="_blank" rel="noopener noreferrer" className="mono inline-flex items-center gap-1 hover:underline" title={swap.hash}>
            {shortHash(swap.hash)} <ExternalLink className="size-3" />
          </a>
        </div>
      </div>
    </li>
  )
}
