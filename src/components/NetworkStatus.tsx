import { AlertTriangle, Loader2 } from 'lucide-react'
import { useBlockNumber } from 'wagmi'
import { CHAIN_NAME, IS_TESTNET, TARGET_CHAIN_ID } from '@/lib/network'

interface NetworkStatusProps {
  isConnected: boolean
  wrongNetwork: boolean
  switching: boolean
  onSwitch: () => void
}

export function NetworkStatus({ isConnected, wrongNetwork, switching, onSwitch }: NetworkStatusProps) {
  const { data: block, isError } = useBlockNumber({ chainId: TARGET_CHAIN_ID, watch: false, query: { refetchInterval: 10_000 } })

  const state = !isConnected ? 'idle' : wrongNetwork ? 'wrong' : 'ok'
  const dot = state === 'ok' ? 'var(--success)' : state === 'wrong' ? 'var(--warn)' : 'var(--subtle)'
  const label =
    state === 'ok' ? `Connected to ${CHAIN_NAME}` : state === 'wrong' ? 'Wrong network' : 'Wallet not connected'

  return (
    <section className="card p-5" aria-label="Network status">
      <div className="flex items-center justify-between">
        <span className="label !mb-0">Network</span>
        {IS_TESTNET && (
          <span className="rounded-full px-2.5 py-1 text-[10px] font-semibold uppercase" style={{ background: 'var(--surface-2)', color: 'var(--muted)', letterSpacing: '0.08em' }}>
            Testnet
          </span>
        )}
      </div>

      <div className="mt-3 flex items-center gap-2.5">
        <span className="relative flex size-2.5">
          {state === 'ok' && <span className="absolute inline-flex size-full animate-ping rounded-full opacity-60" style={{ background: dot }} />}
          <span className="relative inline-flex size-2.5 rounded-full" style={{ background: dot }} />
        </span>
        <span className="text-sm font-semibold" style={{ color: 'var(--ink)' }}>
          {label}
        </span>
      </div>

      <dl className="mt-4 grid grid-cols-2 gap-3 text-xs">
        <div className="inner p-3">
          <dt style={{ color: 'var(--subtle)' }}>Chain ID</dt>
          <dd className="mono mt-1 text-sm font-medium tabular-nums" style={{ color: 'var(--ink)' }}>
            {TARGET_CHAIN_ID}
          </dd>
        </div>
        <div className="inner p-3">
          <dt style={{ color: 'var(--subtle)' }}>Latest block</dt>
          <dd className="mono mt-1 text-sm font-medium tabular-nums" style={{ color: 'var(--ink)' }}>
            {block !== undefined ? block.toLocaleString() : isError ? 'RPC error' : '...'}
          </dd>
        </div>
      </dl>
      <p className="mt-3 text-xs" style={{ color: 'var(--muted)' }}>
        Gas is paid in USDC on Arc, so there is no separate gas token to hold.
      </p>

      {wrongNetwork && (
        <div className="mt-4 rounded-2xl p-3" style={{ background: 'color-mix(in srgb, var(--warn) 14%, transparent)', border: '1px solid color-mix(in srgb, var(--warn) 40%, transparent)' }}>
          <div className="flex items-start gap-2 text-xs" style={{ color: 'var(--ink-2)' }}>
            <AlertTriangle className="mt-0.5 size-4 shrink-0" style={{ color: 'var(--warn)' }} />
            Your wallet is on a different network. Switch to {CHAIN_NAME} to send or receive USDC.
          </div>
          <button type="button" onClick={onSwitch} disabled={switching} className="btn-primary mt-3 w-full">
            {switching ? <Loader2 className="size-4 animate-spin" /> : null}
            {switching ? 'Check your wallet...' : `Switch to ${CHAIN_NAME}`}
          </button>
        </div>
      )}
    </section>
  )
}
