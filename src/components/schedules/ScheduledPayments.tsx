import { useState } from 'react'
import { BellRing, CalendarClock, ExternalLink, Pause, Play, Plus, Trash2 } from 'lucide-react'
import { addressUrl, txUrl } from '@/lib/network'
import { formatDateTime, shortAddress, shortHash } from '@/lib/format'
import { frequencyLabel, isDue } from '@/lib/schedules'
import type { Schedule } from '@/lib/schedules'

interface Props {
  address?: string
  schedules: Schedule[]
  now: number
  wrongNetwork: boolean
  onNew: () => void
  onPay: (schedule: Schedule) => void
  onTogglePause: (id: string, paused: boolean) => void
  onDelete: (id: string) => void
}

const dueText = (s: Schedule, now: number) => {
  if (s.paused) return 'Paused'
  if (s.nextDue <= now) return 'Due now'
  return `Next ${new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', year: 'numeric' }).format(s.nextDue)}`
}

/** Banner for payments that are due. Opening one starts the normal Send flow. */
export function DueBanner({ schedules, now, wrongNetwork, onPay }: Pick<Props, 'schedules' | 'now' | 'wrongNetwork' | 'onPay'>) {
  const due = schedules.filter((s) => isDue(s, now)).sort((a, b) => a.nextDue - b.nextDue)
  const first = due[0]
  if (!first) return null
  return (
    <div
      role="status"
      className="flex flex-col gap-3 rounded-2xl p-3.5 sm:flex-row sm:items-center sm:p-4"
      style={{ background: 'color-mix(in srgb, var(--warn) 14%, transparent)', border: '1px solid color-mix(in srgb, var(--warn) 40%, transparent)' }}
    >
      <div className="flex min-w-0 flex-1 items-start gap-3">
      <BellRing className="mt-0.5 size-5 shrink-0" style={{ color: 'var(--warn)' }} />
      <p className="min-w-0 flex-1 break-words text-sm" style={{ color: 'var(--ink)' }}>
        <span className="font-semibold">{due.length === 1 ? 'A recurring payment is due' : `${due.length} recurring payments are due`}</span>
        <span style={{ color: 'var(--muted)' }}> {first.amount} USDC to {shortAddress(first.to)}{first.note ? ` (${first.note})` : ''}</span>
      </p>
      </div>
      <button type="button" onClick={() => onPay(first)} disabled={wrongNetwork} className="btn-primary !min-h-[44px] w-full shrink-0 text-sm sm:w-auto">
        Review and pay
      </button>
    </div>
  )
}

export function ScheduledPayments({ address, schedules, now, wrongNetwork, onNew, onPay, onTogglePause, onDelete }: Props) {
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null)
  const sorted = [...schedules].sort((a, b) => a.nextDue - b.nextDue)

  return (
    <section className="card p-5 sm:p-6" aria-label="Recurring payments">
      <div className="flex items-center justify-between gap-3">
        <h2 className="display text-lg font-bold" style={{ color: 'var(--ink)' }}>Recurring payments</h2>
        <button type="button" onClick={onNew} disabled={!address} className="btn-ghost !min-h-[44px] !px-3 text-xs" aria-label="Add a recurring payment">
          <Plus className="size-4" /> New
        </button>
      </div>

      {!address ? (
        <p className="mt-3 text-xs" style={{ color: 'var(--muted)' }}>Connect your wallet to set up recurring USDC payments.</p>
      ) : sorted.length === 0 ? (
        <div className="flex flex-col items-center px-2 py-6 text-center">
          <CalendarClock className="size-8" style={{ color: 'var(--focus)' }} />
          <p className="mt-2 text-sm font-semibold" style={{ color: 'var(--ink)' }}>No recurring payments yet</p>
          <p className="mt-1 max-w-xs text-pretty text-xs" style={{ color: 'var(--muted)' }}>
            Set a recipient, an amount and how often. GalaxyPay reminds you when it is due, and you confirm each payment in your wallet.
          </p>
        </div>
      ) : (
        <ul className="mt-2 divide-y" style={{ borderColor: 'var(--border)' }}>
          {sorted.map((s) => {
            const due = isDue(s, now)
            return (
              <li key={s.id} className="py-3.5" style={{ borderColor: 'var(--border)' }}>
                <div className="flex items-baseline justify-between gap-3">
                  <span className="display text-base font-bold tabular-nums" style={{ color: 'var(--ink)' }}>
                    {s.amount} <span className="text-xs font-medium" style={{ color: 'var(--subtle)' }}>USDC</span>
                  </span>
                  <span className="text-xs font-semibold" style={{ color: due ? 'var(--warn)' : 'var(--muted)' }}>{dueText(s, now)}</span>
                </div>
                <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs" style={{ color: 'var(--muted)' }}>
                  <span>{frequencyLabel(s.frequency)} to</span>
                  <a href={addressUrl(s.to)} target="_blank" rel="noopener noreferrer" className="mono inline-flex min-h-[28px] items-center hover:underline" title={s.to}>{shortAddress(s.to)}</a>
                  {s.note && <span>({s.note})</span>}
                </div>
                {s.last && (
                  <p className="mt-1 flex flex-wrap items-center gap-x-2 text-xs" style={{ color: 'var(--subtle)' }}>
                    Last paid {formatDateTime(new Date(s.last.at).toISOString())}
                    <a href={txUrl(s.last.hash)} target="_blank" rel="noopener noreferrer" className="mono inline-flex items-center gap-1 hover:underline" title={s.last.hash}>
                      {shortHash(s.last.hash)} <ExternalLink className="size-3" />
                    </a>
                  </p>
                )}
                <div className="mt-2.5 flex flex-wrap items-center gap-2">
                  <button type="button" onClick={() => onPay(s)} disabled={wrongNetwork} className={`${due ? 'btn-primary' : 'btn-ghost'} !min-h-[44px] !px-3 text-xs`}>
                    {due ? 'Review and pay' : 'Pay now'}
                  </button>
                  <button type="button" onClick={() => onTogglePause(s.id, !s.paused)} className="btn-ghost !min-h-[44px] !px-3 text-xs" aria-label={s.paused ? 'Resume reminders' : 'Pause reminders'}>
                    {s.paused ? <Play className="size-3.5" /> : <Pause className="size-3.5" />} {s.paused ? 'Resume' : 'Pause'}
                  </button>
                  {confirmDelete === s.id ? (
                    <>
                      <button type="button" onClick={() => { onDelete(s.id); setConfirmDelete(null) }} className="btn !min-h-[44px] !px-3 text-xs text-white" style={{ background: 'var(--danger)' }}>
                        Delete
                      </button>
                      <button type="button" onClick={() => setConfirmDelete(null)} className="btn-ghost !min-h-[44px] !px-3 text-xs">Keep</button>
                    </>
                  ) : (
                    <button type="button" onClick={() => setConfirmDelete(s.id)} className="flex size-11 items-center justify-center rounded-xl hover:bg-[var(--surface-2)]" style={{ color: 'var(--muted)' }} aria-label="Delete recurring payment">
                      <Trash2 className="size-4" />
                    </button>
                  )}
                </div>
              </li>
            )
          })}
        </ul>
      )}
      {address && sorted.length > 0 && (
        <p className="mt-2 text-[11px]" style={{ color: 'var(--subtle)' }}>Reminders appear while GalaxyPay is open. Nothing is sent without your confirmation in your wallet.</p>
      )}
    </section>
  )
}
