import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { formatUnits } from 'viem'
import { useAccount } from 'wagmi'
import { motion } from 'framer-motion'
import { AlertTriangle, ArrowDownUp, ArrowRight, Loader2, RefreshCw } from 'lucide-react'
import { toast } from 'sonner'
import { Sheet } from '@/components/Sheet'
import { SwapStatus } from '@/components/swap/SwapStatus'
import { TokenPicker } from '@/components/swap/TokenPicker'
import { QUOTE_TTL_MS, useSwapQuote } from '@/hooks/useSwapQuote'
import { useSwapExecution } from '@/hooks/useSwapExecution'
import { useTokenBalances } from '@/hooks/useTokenBalances'
import { formatUsdcDisplay } from '@/lib/format'
import { CHAIN_NAME } from '@/lib/network'
import { providerName, viewQuote } from '@/lib/swapView'
import { toRaw, trimAmount } from '@/lib/swapTokens'
import type { SwapSymbol } from '@/lib/swapTokens'

interface SwapSheetProps {
  open: boolean
  onClose: () => void
  address?: `0x${string}`
  /** 18-decimal native view of the wallet's USDC, used only for gas checks. */
  nativeRaw?: bigint
  wrongNetwork: boolean
  onSwitchNetwork: () => void
  onSettled: () => void
  /** Pair and amount prepared by the assistant. Applied once per `id`; never submitted automatically. */
  prefill?: { id: number; tokenIn: SwapSymbol; tokenOut: SwapSymbol; amount?: string }
}

type Step = 'form' | 'review' | 'tx'
const SLIPPAGE_CHIPS = ['0.1', '0.5', '1']
const BIG_AMOUNT = 100

export function SwapSheet({ open, onClose, address, nativeRaw, wrongNetwork, onSwitchNetwork, onSettled, prefill }: SwapSheetProps) {
  const { connector } = useAccount()
  const [tokenIn, setTokenIn] = useState<SwapSymbol>('USDC')
  const [tokenOut, setTokenOut] = useState<SwapSymbol>('EURC')
  const [amount, setAmount] = useState('')
  const [slipPct, setSlipPct] = useState('0.5')
  const [step, setStep] = useState<Step>('form')
  const [flips, setFlips] = useState(0)
  const [now, setNow] = useState(() => Date.now())
  const settled = useRef<string | null>(null)

  const { balances, refetch: refetchBalances } = useTokenBalances(address, open)
  const { phase, run, reset: resetRun } = useSwapExecution(connector, address)
  const busy = phase.state === 'running'

  // Assistant prefill: sets the pair and amount once per request, and never over a swap in flight.
  const [appliedPrefill, setAppliedPrefill] = useState(0)
  if (prefill && prefill.id !== appliedPrefill) {
    setAppliedPrefill(prefill.id)
    if (!busy) {
      setTokenIn(prefill.tokenIn)
      setTokenOut(prefill.tokenOut)
      setAmount(prefill.amount ?? '')
      setStep('form')
    }
  }

  // ---- inputs -------------------------------------------------------------------
  const amountRaw = useMemo(() => {
    if (!/^\d*\.?\d{0,6}$/.test(amount) || amount === '' || amount === '.') return undefined
    const raw = toRaw(amount)
    return raw > 0n ? raw : undefined
  }, [amount])
  const amountError = amount && !amountRaw ? (/^\d*\.?\d*$/.test(amount) && (amount.split('.')[1]?.length ?? 0) > 6 ? 'Up to 6 decimals.' : 'Enter an amount greater than zero.') : null
  const balanceIn = balances[tokenIn]
  const insufficient = amountRaw !== undefined && balanceIn !== undefined && amountRaw > balanceIn

  const slipNumber = Number(slipPct)
  const slippageBps = Math.round(slipNumber * 100)
  const slipValid = slipPct !== '' && Number.isFinite(slipNumber) && slippageBps >= 1 && slippageBps <= 500
  const amountIn = amountRaw !== undefined && slipValid ? formatUnits(amountRaw, 6) : null

  const quote = useSwapQuote({
    connector,
    account: address,
    tokenIn,
    tokenOut,
    amountIn: insufficient ? null : amountIn,
    slippageBps: slipValid ? slippageBps : 50,
    enabled: open && !wrongNetwork && step !== 'tx',
    autoRefresh: step === 'form',
  })

  useEffect(() => {
    if (!open) return
    const id = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(id)
  }, [open])

  const view = quote.status === 'ready' && amountRaw !== undefined ? viewQuote(quote.estimate, amountRaw) : null
  const expired = quote.status === 'ready' && now - quote.at > QUOTE_TTL_MS
  const secondsLeft = quote.status === 'ready' ? Math.max(0, Math.ceil((QUOTE_TTL_MS - (now - quote.at)) / 1000)) : 0
  const gasShort =
    view !== null && amountRaw !== undefined && nativeRaw !== undefined && nativeRaw < view.gasNative + (tokenIn === 'USDC' ? amountRaw * 10n ** 12n : 0n)
  const bigAmount = amountRaw !== undefined && amountRaw > BigInt(BIG_AMOUNT) * 1_000_000n
  const quoteReady = quote.status === 'ready' && !quote.refreshing && !expired
  const canReview = Boolean(view) && quoteReady && !gasShort && !insufficient && !wrongNetwork && slipValid

  // ---- actions --------------------------------------------------------------------
  const selectIn = (s: SwapSymbol) => {
    setTokenIn(s)
    if (s === tokenOut) setTokenOut(tokenIn)
  }
  const selectOut = (s: SwapSymbol) => {
    setTokenOut(s)
    if (s === tokenIn) setTokenIn(tokenOut)
  }
  const flip = () => {
    setTokenIn(tokenOut)
    setTokenOut(tokenIn)
    setAmount('')
    setFlips((n) => n + 1)
  }

  const confirm = () => {
    if (busy || !canReview || !view || amountRaw === undefined || !amountIn) return
    setStep('tx')
    void run({
      request: { tokenIn, tokenOut, amountIn, slippageBps },
      amountRaw,
      minReceived: view.minText,
      gasNative: view.gasNative,
    })
  }

  const close = useCallback(() => {
    onClose()
    if (!busy) {
      setTimeout(() => {
        setStep('form')
        setAmount('')
        resetRun()
      }, 250)
    }
  }, [onClose, busy, resetRun])

  // Balances and history refresh only once the chain receipt has confirmed the swap.
  useEffect(() => {
    if (phase.state !== 'done') return
    const { hash, status } = phase.outcome
    if (settled.current === hash || status === 'pending') return
    settled.current = hash
    if (status === 'success') toast.success('Swap confirmed')
    else toast.error('Swap failed onchain')
    void refetchBalances()
    onSettled()
    setTimeout(onSettled, 5000)
  }, [phase, onSettled, refetchBalances])

  const title = step === 'review' ? 'Review swap' : step === 'tx' ? 'Swap status' : 'Swap'
  const rateLine = view ? `1 ${tokenIn} ≈ ${view.rateText} ${tokenOut}` : '--'

  return (
    <Sheet open={open} onClose={close} title={title} locked={busy}>
      {step === 'form' && (
        <div className="space-y-3">
          {wrongNetwork && (
            <div className="flex items-center justify-between gap-3 rounded-2xl p-3 text-xs" style={{ background: 'color-mix(in srgb, var(--warn) 14%, transparent)', color: 'var(--ink-2)' }}>
              <span>Your wallet is on the wrong network.</span>
              <button type="button" onClick={onSwitchNetwork} className="btn-primary !min-h-[44px] !px-3 text-xs">Switch to {CHAIN_NAME}</button>
            </div>
          )}

          <div className="relative space-y-1.5">
            <div className="inner p-3.5 sm:p-4">
              <div className="flex flex-wrap items-center justify-between gap-x-3">
                <span className="label !mb-0">You pay</span>
                <span className="flex items-center text-xs tabular-nums" style={{ color: 'var(--muted)' }}>
                  Balance: {balanceIn !== undefined ? formatUsdcDisplay(balanceIn) : '...'}
                  <button
                    type="button"
                    disabled={!balanceIn}
                    onClick={() => balanceIn !== undefined && setAmount(formatUnits(balanceIn, 6))}
                    className="ml-1 inline-flex min-h-[44px] min-w-[44px] items-center justify-center font-semibold disabled:opacity-40"
                    style={{ color: 'var(--focus)' }}
                  >
                    Max
                  </button>
                </span>
              </div>
              <div className="flex items-center gap-2 sm:gap-3">
                <input
                  id="swap-amount"
                  aria-label="Amount to swap"
                  inputMode="decimal"
                  autoComplete="off"
                  placeholder="0.00"
                  value={amount}
                  onChange={(e) => {
                    const v = e.target.value.replace(/,/g, '.')
                    if (v === '' || /^\d*\.?\d*$/.test(v)) setAmount(v)
                  }}
                  className="amt-input display min-h-[44px] w-full min-w-0 bg-transparent text-2xl font-bold tabular-nums outline-none placeholder:opacity-40 sm:text-3xl"
                  style={{ color: 'var(--ink)' }}
                />
                <TokenPicker label="From" value={tokenIn} onChange={selectIn} />
              </div>
            </div>

            <div className="absolute left-1/2 top-1/2 z-10 -translate-x-1/2 -translate-y-1/2">
              <motion.button
                type="button"
                aria-label="Switch tokens"
                onClick={flip}
                animate={{ rotate: flips * 180 }}
                transition={{ type: 'spring', stiffness: 300, damping: 20 }}
                whileTap={{ scale: 0.9 }}
                className="flex size-11 items-center justify-center rounded-2xl"
                style={{ background: 'var(--bg)', border: '1px solid var(--border)', color: 'var(--focus)', boxShadow: 'var(--shadow)' }}
              >
                <ArrowDownUp className="size-5" />
              </motion.button>
            </div>

            <div className="inner p-4">
              <div className="flex items-center justify-between">
                <span className="label !mb-0">You receive (estimated)</span>
                <span className="text-xs tabular-nums" style={{ color: 'var(--muted)' }}>
                  Balance: {balances[tokenOut] !== undefined ? formatUsdcDisplay(balances[tokenOut]) : '...'}
                </span>
              </div>
              <div className="mt-1 flex items-center gap-2 sm:gap-3">
                <motion.span
                  key={view?.outText ?? 'none'}
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="display w-full min-w-0 truncate text-2xl font-bold tabular-nums sm:text-3xl"
                  style={{ color: view ? 'var(--ink)' : 'var(--subtle)' }}
                  aria-live="polite"
                >
                  {view ? view.outText : quote.status === 'loading' ? '...' : '0.00'}
                </motion.span>
                <TokenPicker label="To" value={tokenOut} onChange={selectOut} />
              </div>
            </div>
          </div>

          {amountError && <FieldError>{amountError}</FieldError>}
          {insufficient && balanceIn !== undefined && <FieldError>Insufficient {tokenIn}. You have {formatUsdcDisplay(balanceIn)} {tokenIn}.</FieldError>}

          <dl className="inner divide-y text-sm" style={{ borderColor: 'var(--border)' }}>
            <Row label="Rate">{rateLine}</Row>
            <Row label="Minimum received">{view ? `${view.minText} ${tokenOut}` : '--'}</Row>
            <Row label="Network fee (USDC)">{view ? view.gasText : '--'}</Row>
            {view?.otherFees.map((f) => <Row key={f.label} label={f.label}>{f.text}</Row>)}
            <div className="px-4 py-3" style={{ borderColor: 'var(--border)' }}>
              <dt style={{ color: 'var(--muted)' }}>Slippage tolerance</dt>
              <dd className="mt-2 flex flex-wrap items-center gap-1.5">
                {SLIPPAGE_CHIPS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setSlipPct(c)}
                    aria-pressed={slipPct === c}
                    className="min-h-[44px] min-w-[52px] rounded-xl px-3 text-xs font-semibold tabular-nums"
                    style={{ background: slipPct === c ? 'var(--grad)' : 'var(--surface-2)', color: slipPct === c ? '#fff' : 'var(--ink-2)', border: '1px solid var(--border)' }}
                  >
                    {c}%
                  </button>
                ))}
                <input
                  aria-label="Custom slippage percent"
                  inputMode="decimal"
                  value={SLIPPAGE_CHIPS.includes(slipPct) ? '' : slipPct}
                  placeholder="Custom %"
                  onChange={(e) => {
                    const v = e.target.value.replace(/,/g, '.')
                    if (v === '' || /^\d{0,1}\.?\d{0,2}$/.test(v)) setSlipPct(v)
                  }}
                  className="field !min-h-[44px] !w-[92px] !rounded-xl !px-2 !py-1.5 text-center text-xs"
                />
              </dd>
              {!slipValid && <p className="mt-1.5 text-xs" style={{ color: 'var(--danger)' }}>Slippage must be between 0.01% and 5%.</p>}
              {slipValid && slippageBps > 100 && <p className="mt-1.5 text-xs" style={{ color: 'var(--warn)' }}>High slippage lets the price move further against you.</p>}
            </div>
          </dl>

          <div className="flex items-center justify-between gap-3 text-xs" style={{ color: 'var(--muted)' }}>
            <span aria-live="polite">
              {quote.status === 'idle' && 'Enter an amount to get a live quote.'}
              {quote.status === 'loading' && 'Getting a quote...'}
              {quote.status === 'ready' && (expired ? 'Quote expired. Refresh to continue.' : `Quote valid for ${secondsLeft}s${quote.refreshing ? ' (refreshing)' : ''}`)}
              {quote.status === 'error' && 'Quote failed.'}
            </span>
            <button type="button" onClick={quote.refresh} disabled={quote.status === 'idle'} className="inline-flex min-h-[44px] items-center gap-1.5 px-2 font-semibold disabled:opacity-40" style={{ color: 'var(--focus)' }}>
              <RefreshCw className={`size-3.5 ${quote.status === 'loading' || (quote.status === 'ready' && quote.refreshing) ? 'animate-spin' : ''}`} /> Refresh quote
            </button>
          </div>

          {quote.status === 'error' && <Alert tone="danger">Could not get a quote. Nothing was swapped. <Mono>{quote.message}</Mono></Alert>}
          {gasShort && <Alert tone="danger">Not enough USDC left to pay the network fee. Use a slightly smaller amount.</Alert>}

          <button type="button" disabled={!canReview} onClick={() => setStep('review')} className="btn-primary w-full">
            Review swap <ArrowRight className="size-4" />
          </button>
        </div>
      )}

      {step === 'review' && view && amountRaw !== undefined && (
        <div className="space-y-4">
          <div className="text-center">
            <p className="label">You pay</p>
            <p className="display break-words text-3xl font-bold tabular-nums sm:text-4xl" style={{ color: 'var(--ink)' }}>
              {trimAmount(formatUnits(amountRaw, 6))} <span className="text-lg font-medium" style={{ color: 'var(--subtle)' }}>{tokenIn}</span>
            </p>
            <p className="label mt-3">Estimated to receive</p>
            <p className="display break-words text-3xl font-bold tabular-nums sm:text-4xl" style={{ color: 'var(--success)' }}>
              {view.outText} <span className="text-lg font-medium" style={{ color: 'var(--subtle)' }}>{tokenOut}</span>
            </p>
          </div>

          <dl className="inner divide-y text-sm" style={{ borderColor: 'var(--border)' }}>
            <Row label="Network">{CHAIN_NAME}</Row>
            <Row label="Rate">{rateLine}</Row>
            <Row label="Minimum received">{view.minText} {tokenOut}</Row>
            <Row label="Slippage tolerance">{(slippageBps / 100).toString()}%</Row>
            <Row label="Network fee (USDC)">{view.gasText}</Row>
            {view.otherFees.map((f) => <Row key={f.label} label={f.label}>{f.text}</Row>)}
            <Row label="Routed by">{providerName(view.provider)}</Row>
          </dl>

          {expired && <Alert tone="warn">This quote expired. Refresh it, then check the updated amounts before confirming.</Alert>}
          {quote.status === 'ready' && quote.refreshing && <Alert tone="warn">Updating the quote. Check the amounts again before confirming.</Alert>}
          {gasShort && <Alert tone="danger">Not enough USDC left to pay the network fee. Go back and use a smaller amount.</Alert>}
          {bigAmount && <Alert tone="warn">This swap is more than {BIG_AMOUNT} {tokenIn}. It uses real funds on mainnet and cannot be reversed.</Alert>}

          <p className="text-pretty text-center text-xs" style={{ color: 'var(--muted)' }}>
            Swaps use real funds on {CHAIN_NAME} and are final. Your wallet may ask you to sign more than once. The swap is routed through {providerName(view.provider)}, so its terms apply. If the price falls below the minimum received, the swap stops and nothing is spent but the network fee.
          </p>

          <div className="grid grid-cols-[auto_1fr] gap-3">
            <button type="button" onClick={() => setStep('form')} className="btn-ghost">Back</button>
            {expired || (quote.status === 'ready' && quote.refreshing) || quote.status === 'error' ? (
              <button type="button" onClick={quote.refresh} className="btn-primary"><RefreshCw className="size-4" /> Refresh quote</button>
            ) : (
              <button type="button" onClick={confirm} disabled={!canReview || busy} className="btn-primary">
                {busy ? <Loader2 className="size-4 animate-spin" /> : null} Confirm swap
              </button>
            )}
          </div>
        </div>
      )}

      {step === 'tx' && (
        <SwapStatus
          phase={phase}
          tokenIn={tokenIn}
          tokenOut={tokenOut}
          amountText={amountRaw !== undefined ? trimAmount(formatUnits(amountRaw, 6)) : ''}
          onBack={() => {
            resetRun()
            setStep('review')
          }}
          onDone={close}
        />
      )}
    </Sheet>
  )
}

function FieldError({ children }: { children: React.ReactNode }) {
  return (
    <p role="alert" className="text-xs font-medium" style={{ color: 'var(--danger)' }}>
      {children}
    </p>
  )
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-4 px-4 py-3" style={{ borderColor: 'var(--border)' }}>
      <dt className="shrink-0" style={{ color: 'var(--muted)' }}>{label}</dt>
      <dd className="min-w-0 text-right font-medium tabular-nums" style={{ color: 'var(--ink)' }}>{children}</dd>
    </div>
  )
}

function Mono({ children }: { children: React.ReactNode }) {
  return <span className="mono mt-1.5 block break-all text-[11px] opacity-80">{children}</span>
}

function Alert({ tone, children }: { tone: 'danger' | 'warn'; children: React.ReactNode }) {
  const c = tone === 'danger' ? 'var(--danger)' : 'var(--warn)'
  return (
    <div role="alert" className="flex items-start gap-2 rounded-2xl p-3 text-xs" style={{ background: `color-mix(in srgb, ${c} 13%, transparent)`, border: `1px solid color-mix(in srgb, ${c} 38%, transparent)`, color: 'var(--ink-2)' }}>
      <AlertTriangle className="mt-0.5 size-4 shrink-0" style={{ color: c }} />
      <span className="min-w-0">{children}</span>
    </div>
  )
}
