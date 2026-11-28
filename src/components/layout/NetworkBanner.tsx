import { AlertTriangle, Loader2 } from 'lucide-react'
import { CHAIN_NAME } from '@/lib/network'

/** Shown at the top of the dashboard when the wallet is on another network, with the fix one tap away. */
export function NetworkBanner({ switching, onSwitch }: { switching: boolean; onSwitch: () => void }) {
  return (
    <div
      role="alert"
      className="flex flex-col gap-3 rounded-2xl p-3.5 sm:flex-row sm:items-center sm:p-4"
      style={{ background: 'color-mix(in srgb, var(--warn) 14%, transparent)', border: '1px solid color-mix(in srgb, var(--warn) 40%, transparent)' }}
    >
      <div className="flex min-w-0 flex-1 items-start gap-3">
        <AlertTriangle className="mt-0.5 size-5 shrink-0" style={{ color: 'var(--warn)' }} />
        <p className="min-w-0 flex-1 text-sm" style={{ color: 'var(--ink)' }}>
          <span className="font-semibold">Your wallet is on a different network.</span>
          <span style={{ color: 'var(--muted)' }}> Switch to {CHAIN_NAME} to see your balance and send, receive or swap.</span>
        </p>
      </div>
      <button type="button" onClick={onSwitch} disabled={switching} className="btn-primary w-full shrink-0 sm:w-auto">
        {switching ? <Loader2 className="size-4 animate-spin" /> : null}
        {switching ? 'Check your wallet...' : `Switch to ${CHAIN_NAME}`}
      </button>
    </div>
  )
}
