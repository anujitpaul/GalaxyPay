import { getAddress, isAddress, zeroAddress } from 'viem'
import type { Address } from 'viem'
import { USDC_ADDRESS } from '@/lib/network'
import { toRaw } from '@/lib/swapTokens'

/**
 * Recurring USDC payments are reminders, not autopay. A wallet in the browser cannot sign
 * while you are away, and GalaxyPay holds no keys, so each payment comes due, you open it in
 * the normal Send flow, and you confirm it in your wallet. Schedules live only in this browser.
 */
export type Frequency = 'daily' | 'weekly' | 'monthly'

export interface Schedule {
  id: string
  to: Address
  /** Decimal USDC amount, at most 6 decimals, e.g. "12.5". */
  amount: string
  frequency: Frequency
  /** Next due time, epoch ms. */
  nextDue: number
  /** Day of month the schedule started on, so a monthly schedule does not drift after short months. */
  anchorDay: number
  note?: string
  paused: boolean
  createdAt: number
  /** Last payment confirmed onchain through this schedule. */
  last?: { hash: `0x${string}`; at: number }
}

export const FREQUENCIES: { value: Frequency; label: string }[] = [
  { value: 'daily', label: 'Daily' },
  { value: 'weekly', label: 'Weekly' },
  { value: 'monthly', label: 'Monthly' },
]

export const frequencyLabel = (f: Frequency) => FREQUENCIES.find((x) => x.value === f)?.label ?? f

const isFrequency = (v: unknown): v is Frequency => v === 'daily' || v === 'weekly' || v === 'monthly'
const key = (address: string) => `galaxypay-schedules:${address.toLowerCase()}`
const MAX_SCHEDULES = 20

/** The due time after `ts`, in local calendar terms (DST safe). */
export function addPeriod(ts: number, frequency: Frequency, anchorDay: number): number {
  const d = new Date(ts)
  if (frequency === 'daily') d.setDate(d.getDate() + 1)
  else if (frequency === 'weekly') d.setDate(d.getDate() + 7)
  else {
    d.setDate(1)
    d.setMonth(d.getMonth() + 1)
    const lastDay = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate()
    d.setDate(Math.min(anchorDay, lastDay))
  }
  return d.getTime()
}

/** After a confirmed payment: one period later, and never in the past. Missed periods are not stacked. */
export function advanceAfterPayment(s: Schedule, now: number): number {
  let next = addPeriod(s.nextDue, s.frequency, s.anchorDay)
  while (next <= now) next = addPeriod(next, s.frequency, s.anchorDay)
  return next
}

export const isDue = (s: Schedule, now: number) => !s.paused && s.nextDue <= now

export interface ScheduleInput {
  to: string
  amount: string
  frequency: Frequency
  /** First due date as yyyy-mm-dd, local time. */
  startDate: string
  note: string
}

/** Same rules as the Send form: valid address, not yourself, not the USDC contract, a real amount. */
export function validateSchedule(input: ScheduleInput, owner?: string): { ok: true; schedule: Omit<Schedule, 'id' | 'createdAt' | 'paused'> } | { ok: false; field: 'to' | 'amount' | 'startDate'; message: string } {
  const to = input.to.trim()
  if (!isAddress(to)) return { ok: false, field: 'to', message: 'Enter a valid 0x wallet address.' }
  const addr = getAddress(to)
  if (addr === zeroAddress) return { ok: false, field: 'to', message: 'You cannot pay the zero address.' }
  if (owner && addr === getAddress(owner)) return { ok: false, field: 'to', message: 'This is your own address.' }
  if (addr === getAddress(USDC_ADDRESS)) return { ok: false, field: 'to', message: 'This is the USDC contract. Funds sent there would be lost.' }

  const amount = input.amount.trim()
  if (!/^\d+(\.\d{1,6})?$/.test(amount) || toRaw(amount) <= 0n) return { ok: false, field: 'amount', message: 'Enter an amount above zero with up to 6 decimals.' }

  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(input.startDate)
  if (!m) return { ok: false, field: 'startDate', message: 'Pick a first payment date.' }
  const start = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]))
  if (Number.isNaN(start.getTime())) return { ok: false, field: 'startDate', message: 'Pick a valid date.' }

  const note = input.note.trim().slice(0, 120)
  return { ok: true, schedule: { to: addr, amount, frequency: input.frequency, nextDue: start.getTime(), anchorDay: start.getDate(), note: note || undefined } }
}

export function loadSchedules(address: string): Schedule[] {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(key(address)) ?? '[]')
    if (!Array.isArray(parsed)) return []
    return parsed.filter(
      (s): s is Schedule =>
        typeof s === 'object' &&
        s !== null &&
        typeof (s as Schedule).id === 'string' &&
        typeof (s as Schedule).to === 'string' &&
        isAddress((s as Schedule).to) &&
        typeof (s as Schedule).amount === 'string' &&
        /^\d+(\.\d{1,6})?$/.test((s as Schedule).amount) &&
        isFrequency((s as Schedule).frequency) &&
        Number.isFinite((s as Schedule).nextDue) &&
        Number.isInteger((s as Schedule).anchorDay) &&
        typeof (s as Schedule).paused === 'boolean',
    )
  } catch {
    return []
  }
}

export function saveSchedules(address: string, list: Schedule[]) {
  try {
    localStorage.setItem(key(address), JSON.stringify(list.slice(0, MAX_SCHEDULES)))
  } catch {
    // storage unavailable
  }
}

export const SCHEDULE_LIMIT = MAX_SCHEDULES
