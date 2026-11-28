import { useCallback, useEffect, useState } from 'react'
import { advanceAfterPayment, loadSchedules, saveSchedules, SCHEDULE_LIMIT } from '@/lib/schedules'
import type { Schedule } from '@/lib/schedules'

/** Recurring payment reminders for the connected wallet, stored in this browser. */
export function useSchedules(address: string | undefined) {
  const [state, setState] = useState(() => ({ address, list: address ? loadSchedules(address) : [] }))
  const [now, setNow] = useState(() => Date.now())

  // Switching wallets loads that wallet's schedules (adjusted during render, not in an effect).
  if (state.address !== address) setState({ address, list: address ? loadSchedules(address) : [] })

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 30_000)
    return () => clearInterval(id)
  }, [])

  const commit = useCallback(
    (update: (list: Schedule[]) => Schedule[]) => {
      if (!address) return
      setState((s) => {
        const list = update(s.list)
        saveSchedules(address, list)
        return { address, list }
      })
    },
    [address],
  )

  const add = useCallback(
    (input: Omit<Schedule, 'id' | 'createdAt' | 'paused'>): boolean => {
      if (state.list.length >= SCHEDULE_LIMIT) return false
      commit((list) => [...list, { ...input, id: crypto.randomUUID(), createdAt: Date.now(), paused: false }])
      return true
    },
    [commit, state.list.length],
  )

  const remove = useCallback((id: string) => commit((list) => list.filter((s) => s.id !== id)), [commit])
  const setPaused = useCallback((id: string, paused: boolean) => commit((list) => list.map((s) => (s.id === id ? { ...s, paused } : s))), [commit])

  /** Call only after the payment is confirmed onchain. Ignores a hash it has already recorded. */
  const markPaid = useCallback(
    (id: string, hash: `0x${string}`) =>
      commit((list) =>
        list.map((s) => {
          if (s.id !== id || s.last?.hash.toLowerCase() === hash.toLowerCase()) return s
          const at = Date.now()
          return { ...s, nextDue: advanceAfterPayment(s, at), last: { hash, at } }
        }),
      ),
    [commit],
  )

  return { schedules: state.list, now, add, remove, setPaused, markPaid }
}
