import { useState } from 'react'
import { CalendarClock } from 'lucide-react'
import { Sheet } from '@/components/Sheet'
import { FREQUENCIES, validateSchedule } from '@/lib/schedules'
import type { Frequency, Schedule } from '@/lib/schedules'

interface ScheduleSheetProps {
  open: boolean
  onClose: () => void
  owner?: string
  onSave: (schedule: Omit<Schedule, 'id' | 'createdAt' | 'paused'>) => boolean
}

const todayInput = () => {
  const d = new Date()
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

/** Create a recurring USDC payment reminder. It never sends anything. */
export function ScheduleSheet({ open, onClose, owner, onSave }: ScheduleSheetProps) {
  const [to, setTo] = useState('')
  const [amount, setAmount] = useState('')
  const [frequency, setFrequency] = useState<Frequency>('monthly')
  const [startDate, setStartDate] = useState(todayInput)
  const [note, setNote] = useState('')
  const [error, setError] = useState<{ field: string; message: string } | null>(null)

  const close = () => {
    onClose()
    setTimeout(() => {
      setTo('')
      setAmount('')
      setNote('')
      setError(null)
      setFrequency('monthly')
      setStartDate(todayInput())
    }, 250)
  }

  const save = () => {
    const result = validateSchedule({ to, amount, frequency, startDate, note }, owner)
    if (!result.ok) {
      setError({ field: result.field, message: result.message })
      return
    }
    if (!onSave(result.schedule)) {
      setError({ field: 'to', message: 'You have reached the limit of 20 recurring payments. Delete one first.' })
      return
    }
    close()
  }

  const err = (field: string) => (error?.field === field ? error.message : null)

  return (
    <Sheet open={open} onClose={close} title="New recurring payment">
      <div className="space-y-4">
        <p className="flex items-start gap-2 rounded-2xl p-3 text-xs" style={{ background: 'var(--surface-2)', color: 'var(--ink-2)', border: '1px solid var(--border)' }}>
          <CalendarClock className="mt-0.5 size-4 shrink-0" style={{ color: 'var(--focus)' }} />
          <span>GalaxyPay reminds you when a payment is due. You then review it and confirm in your wallet. It never sends money on its own.</span>
        </p>

        <div>
          <label htmlFor="sch-to" className="label">Recipient address</label>
          <input id="sch-to" className="field mono" placeholder="0x..." autoComplete="off" spellCheck={false} value={to} onChange={(e) => setTo(e.target.value)} aria-invalid={err('to') !== null} />
          {err('to') && <p role="alert" className="mt-1.5 text-xs font-medium" style={{ color: 'var(--danger)' }}>{err('to')}</p>}
        </div>

        <div>
          <label htmlFor="sch-amount" className="label">Amount (USDC)</label>
          <input
            id="sch-amount"
            className="field tabular-nums"
            inputMode="decimal"
            placeholder="0.00"
            autoComplete="off"
            value={amount}
            onChange={(e) => {
              const v = e.target.value.replace(/,/g, '.')
              if (v === '' || /^\d*\.?\d*$/.test(v)) setAmount(v)
            }}
            aria-invalid={err('amount') !== null}
          />
          {err('amount') && <p role="alert" className="mt-1.5 text-xs font-medium" style={{ color: 'var(--danger)' }}>{err('amount')}</p>}
        </div>

        <div>
          <span className="label">Repeats</span>
          <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label="Frequency">
            {FREQUENCIES.map((f) => (
              <button
                key={f.value}
                type="button"
                role="radio"
                aria-checked={frequency === f.value}
                onClick={() => setFrequency(f.value)}
                className="min-h-[44px] rounded-2xl text-sm font-semibold transition-colors"
                style={{ background: frequency === f.value ? 'var(--grad)' : 'var(--surface-2)', color: frequency === f.value ? '#fff' : 'var(--ink-2)', border: '1px solid var(--border)' }}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>

        <div>
          <label htmlFor="sch-date" className="label">First payment due</label>
          <input id="sch-date" type="date" className="field" value={startDate} onChange={(e) => setStartDate(e.target.value)} aria-invalid={err('startDate') !== null} />
          {err('startDate') && <p role="alert" className="mt-1.5 text-xs font-medium" style={{ color: 'var(--danger)' }}>{err('startDate')}</p>}
        </div>

        <div>
          <label htmlFor="sch-note" className="label">Note (optional)</label>
          <input id="sch-note" className="field" maxLength={120} placeholder="Rent, subscription..." value={note} onChange={(e) => setNote(e.target.value)} />
          <p className="mt-1.5 text-xs" style={{ color: 'var(--subtle)' }}>Stays in this browser. Not written onchain.</p>
        </div>

        <button type="button" onClick={save} className="btn-primary w-full">Save recurring payment</button>
      </div>
    </Sheet>
  )
}
