import { AlertTriangle, Check, ExternalLink, Loader2, XCircle } from 'lucide-react'
import { formatUsdcDisplay } from '@/lib/format'
import { txUrl } from '@/lib/network'
import type { SwapPhase } from '@/hooks/useSwapExecution'
import type { SwapSymbol } from '@/lib/swapTokens'

interface SwapStatusProps {
  phase: SwapPhase
  tokenIn: SwapSymbol
  tokenOut: SwapSymbol
  amountText: string
  onBack: () => void
  onDone: () => void
}

/** Progress, failure and verified-result views for a confirmed swap. */
export function SwapStatus({ phase, tokenIn, tokenOut, amountText, onBack, onDone }: SwapStatusProps) {
  if (phase.state === 'idle' || phase.state === 'running') {
    return (
      <div className="flex flex-col items-center py-4 text-center" aria-live="polite">
        <Badge tone="focus"><Loader2 className="size-8 animate-spin" /></Badge>
        <h3 className="display mt-4 text-2xl font-bold" style={{ color: 'var(--ink)' }}>Swapping {amountText} {tokenIn}</h3>
        <p className="mt-1 text-sm" style={{ color: 'var(--muted)' }}>{phase.state === 'running' ? phase.stage : 'Starting...'}</p>
        <p className="mt-4 text-xs" style={{ color: 'var(--subtle)' }}>Keep this window open. Approve every request your wallet shows.</p>
      </div>
    )
  }

  if (phase.state === 'error') {
    return (
      <div className="flex flex-col items-center text-center">
        <Badge tone="danger"><XCircle className="size-8" /></Badge>
        <h3 className="display mt-4 text-2xl font-bold" style={{ color: 'var(--ink)' }}>Swap not completed</h3>
        <p className="mt-1 text-pretty text-sm" style={{ color: 'var(--muted)' }}>{phase.message}</p>
        {phase.detail && (
          <p className="inner mono mt-3 w-full break-all p-3 text-left text-[11px]" style={{ color: 'var(--ink-2)' }}>Error: {phase.detail}</p>
        )}
        <button type="button" onClick={onBack} className="btn-primary mt-5 w-full">Back to review</button>
      </div>
    )
  }

  const { outcome } = phase
  const v = outcome.verified
  const confirmed = outcome.status === 'success'
  const reverted = outcome.status === 'reverted'
  return (
    <div className="flex flex-col items-center text-center">
      <Badge tone={confirmed ? 'success' : reverted ? 'danger' : 'warn'}>
        {confirmed ? <Check className="size-8" /> : reverted ? <XCircle className="size-8" /> : <AlertTriangle className="size-8" />}
      </Badge>
      <h3 className="display mt-4 text-2xl font-bold" style={{ color: 'var(--ink)' }}>
        {confirmed ? 'Swap confirmed' : reverted ? 'Swap failed' : 'Waiting for confirmation'}
      </h3>
      <p className="mt-1 text-pretty text-sm" style={{ color: 'var(--muted)' }}>
        {confirmed
          ? 'Confirmed onchain. The amounts below are read from the transaction receipt.'
          : reverted
            ? 'The transaction was mined but reverted, so no swap happened. Only the network fee was spent.'
            : 'The transaction was submitted but its result could not be confirmed yet. Check it on the explorer before trying again.'}
      </p>

      {confirmed && (
        <dl className="inner mt-4 w-full divide-y text-sm" style={{ borderColor: 'var(--border)' }}>
          <Line label="Sold">{v?.soldRaw !== undefined ? `${formatUsdcDisplay(v.soldRaw)} ${tokenIn}` : 'Not readable from receipt'}</Line>
          <Line label="Received">{v?.receivedRaw !== undefined ? `${formatUsdcDisplay(v.receivedRaw)} ${tokenOut}` : 'Not readable from receipt'}</Line>
        </dl>
      )}

      <div className="inner mt-3 w-full p-3 text-left">
        <span className="label">Transaction hash</span>
        <p className="mono break-all text-xs" style={{ color: 'var(--ink)' }}>{outcome.hash}</p>
      </div>
      <a href={txUrl(outcome.hash)} target="_blank" rel="noopener noreferrer" className="btn-ghost mt-3 w-full">
        View on Arc Explorer <ExternalLink className="size-4" />
      </a>
      <button type="button" onClick={onDone} className="btn-primary mt-3 w-full">Done</button>
    </div>
  )
}

function Line({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-4 px-4 py-3" style={{ borderColor: 'var(--border)' }}>
      <dt style={{ color: 'var(--muted)' }}>{label}</dt>
      <dd className="font-medium tabular-nums" style={{ color: 'var(--ink)' }}>{children}</dd>
    </div>
  )
}

function Badge({ tone, children }: { tone: 'focus' | 'success' | 'danger' | 'warn'; children: React.ReactNode }) {
  const c = `var(--${tone})`
  return (
    <div className="pop flex size-16 items-center justify-center rounded-full" style={{ background: `color-mix(in srgb, ${c} 18%, transparent)`, color: c }}>
      {children}
    </div>
  )
}
