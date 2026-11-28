import { useState } from 'react'
import { ArrowDownLeft, ArrowUpRight, ExternalLink, RefreshCw, StickyNote } from 'lucide-react'
import { useHistory } from '@/hooks/useHistory'
import { addressUrl, txUrl } from '@/lib/network'
import { formatDateTime, formatUsdcDisplay, shortAddress, shortHash } from '@/lib/format'
import { getNote } from '@/lib/notes'

const PAGE = 8

export function History({ address }: { address?: `0x${string}` }) {
  const { data, isLoading, isError, isFetching, refetch } = useHistory(address)
  const [shown, setShown] = useState(PAGE)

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
          <Empty title="Connect your wallet" body="Your USDC transfers appear here once a wallet is connected." />
        ) : isLoading ? (
          <ul className="space-y-3" aria-busy="true">
            {[0, 1, 2].map((i) => (
              <li key={i} className="inner h-[68px] animate-pulse" />
            ))}
          </ul>
        ) : isError ? (
          <Empty
            title="History is unavailable"
            body="The Arc explorer index could not be reached, so no transactions are shown. Your balance and transfers are not affected."
            action={
              <button type="button" onClick={() => void refetch()} className="btn-ghost mt-4">
                Try again
              </button>
            }
          />
        ) : data && data.length === 0 ? (
          <Empty title="No USDC transfers yet" body="Sent and received USDC for this wallet will show up here." />
        ) : (
          <>
            <ul className="divide-y" style={{ borderColor: 'var(--border)' }}>
              {data?.slice(0, shown).map((tx) => {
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
            {data && data.length > shown && (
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
