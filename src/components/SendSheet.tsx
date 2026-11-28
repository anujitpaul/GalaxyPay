import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { erc20Abi, getAddress, isAddress, zeroAddress } from 'viem'
import { useAccount, useSwitchChain, useWaitForTransactionReceipt, useWriteContract } from 'wagmi'
import { AlertTriangle, ArrowRight, Check, ExternalLink, Loader2, XCircle } from 'lucide-react'
import { toast } from 'sonner'
import { Sheet } from '@/components/Sheet'
import { useTransferQuote } from '@/hooks/useTransferQuote'
import { describeError } from '@/lib/errors'
import { formatUsdcDisplay, shortAddress } from '@/lib/format'
import { CHAIN_NAME, TARGET_CHAIN_ID, txUrl, USDC_ADDRESS } from '@/lib/network'
import { saveNote } from '@/lib/notes'
import { toRaw } from '@/lib/swapTokens'
import { checkRpc, checkWalletRpc, exactError, PreflightError, prepareTransfer, readWalletChainId } from '@/lib/preflight'
import { Amount, formatUsdc, gasTokenDecimalsFor, parseAmount, usdcToGasToken } from '@/onchain-money'

interface SendSheetProps {
  open: boolean
  onClose: () => void
  address?: `0x${string}`
  balanceRaw?: bigint
  nativeRaw?: bigint
  wrongNetwork: boolean
  onSwitchNetwork: () => void
  onSettled: () => void
  /** Form values prepared by the assistant. Applied once per `id`; never submitted automatically. */
  prefill?: { id: number; to?: string; amount?: string; note?: string; scheduleId?: string }
  /** A recurring payment was paid and its receipt confirmed onchain with the scheduled recipient and amount. */
  onPaid?: (scheduleId: string, hash: `0x${string}`) => void
}

type Step = 'form' | 'review' | 'tx'

export function SendSheet({ open, onClose, address, balanceRaw, nativeRaw, wrongNetwork, onSwitchNetwork, onSettled, prefill, onPaid }: SendSheetProps) {
  const [recipient, setRecipient] = useState('')
  const [amount, setAmount] = useState('')
  const [note, setNote] = useState('')
  const [step, setStep] = useState<Step>('form')
  const [hash, setHash] = useState<`0x${string}` | undefined>()
  const [submitError, setSubmitError] = useState<string | null>(null)
  const [submitDetail, setSubmitDetail] = useState<string | null>(null)
  const [stage, setStage] = useState<string | null>(null)
  const [scheduleId, setScheduleId] = useState<string | null>(null)
  const submitting = useRef(false)
  const settledFor = useRef<string | null>(null)

  const { connector } = useAccount()
  const { switchChainAsync } = useSwitchChain()
  const { writeContractAsync, isPending: walletPending, reset: resetWrite } = useWriteContract()
  const receipt = useWaitForTransactionReceipt({ hash, chainId: TARGET_CHAIN_ID, query: { enabled: Boolean(hash) } })
  const reverted = receipt.data?.status === 'reverted'
  const confirmed = receipt.data?.status === 'success'
  const txPending = step === 'tx' && !confirmed && !reverted

  // Assistant prefill: fills the form once per request, and never over a payment in flight.
  const [appliedPrefill, setAppliedPrefill] = useState(prefill?.id ?? 0)
  if (prefill && prefill.id !== appliedPrefill) {
    setAppliedPrefill(prefill.id)
    if (!txPending && !walletPending) {
      setRecipient(prefill.to ?? '')
      setAmount(prefill.amount ?? '')
      setNote(prefill.note ?? '')
      setScheduleId(prefill.scheduleId ?? null)
      setStep('form')
      setHash(undefined)
      setSubmitError(null)
      setSubmitDetail(null)
    }
  }

  // ---- validation -------------------------------------------------------------
  const trimmedRecipient = recipient.trim()
  const recipientError = useMemo(() => {
    if (!trimmedRecipient) return null
    if (!isAddress(trimmedRecipient)) return 'Enter a valid 0x wallet address.'
    const normalized = getAddress(trimmedRecipient)
    if (normalized === zeroAddress) return 'You cannot send to the zero address.'
    if (address && normalized === getAddress(address)) return 'This is your own address.'
    if (normalized === getAddress(USDC_ADDRESS)) return 'This is the USDC contract. Funds sent there would be lost.'
    return null
  }, [trimmedRecipient, address])
  const to = trimmedRecipient && isAddress(trimmedRecipient) && !recipientError ? getAddress(trimmedRecipient) : undefined

  const parsed = useMemo(() => {
    if (!amount) return { value: undefined as Amount | undefined, error: null as string | null }
    try {
      const value = parseAmount(TARGET_CHAIN_ID, amount)
      if (!value.isPositive()) return { value: undefined, error: 'Amount must be greater than zero.' }
      return { value, error: null }
    } catch {
      return { value: undefined, error: 'Enter a valid amount with up to 6 decimals.' }
    }
  }, [amount])

  const insufficient = parsed.value !== undefined && balanceRaw !== undefined && parsed.value.raw > balanceRaw
  const formReady = Boolean(to) && parsed.value !== undefined && !insufficient && !wrongNetwork && balanceRaw !== undefined

  // ---- fee quote and gas check ---------------------------------------------------
  const quote = useTransferQuote(open && step === 'review', address, to, parsed.value?.raw)
  const gasShort = useMemo(() => {
    if (quote.status !== 'ready' || !parsed.value || nativeRaw === undefined) return false
    const needed = usdcToGasToken(TARGET_CHAIN_ID, parsed.value).add(Amount.fromRaw(quote.feeNative, gasTokenDecimalsFor(TARGET_CHAIN_ID)))
    return needed.raw > nativeRaw
  }, [quote, parsed.value, nativeRaw])
  const feeLabel = useMemo(() => {
    if (quote.status !== 'ready') return null
    const fee = Amount.fromRaw(quote.feeNative, gasTokenDecimalsFor(TARGET_CHAIN_ID))
    const text = fee.toFixed(6)
    return Number(text) === 0 ? '< 0.000001' : text
  }, [quote])

  // ---- lifecycle -------------------------------------------------------------------
  const reset = useCallback(() => {
    setRecipient('')
    setAmount('')
    setNote('')
    setStep('form')
    setHash(undefined)
    setSubmitError(null)
    setSubmitDetail(null)
    setStage(null)
    setScheduleId(null)
    submitting.current = false
    settledFor.current = null
    resetWrite()
  }, [resetWrite])

  const close = () => {
    onClose()
    if (!txPending) setTimeout(reset, 250)
  }

  // Refresh balance and history once, only after the receipt says the transfer is final.
  useEffect(() => {
    if (!hash || settledFor.current === hash) return
    if (confirmed) {
      settledFor.current = hash
      toast.success('USDC sent')
      // Mark a recurring payment as paid only for the exact recipient and amount it was prepared with.
      if (scheduleId && onPaid && prefill?.to && prefill.amount && to && parsed.value && prefill.to.toLowerCase() === to.toLowerCase() && toRaw(prefill.amount) === parsed.value.raw) {
        onPaid(scheduleId, hash)
      }
      onSettled()
      setTimeout(onSettled, 5000) // the explorer index can trail the chain by a few seconds
    } else if (reverted) {
      settledFor.current = hash
      toast.error('Transfer failed onchain')
    }
  }, [hash, confirmed, reverted, onSettled, scheduleId, onPaid, prefill, to, parsed.value])

  const submit = async () => {
    // One submission at a time: the ref blocks a second click before React re-renders.
    if (submitting.current || hash || !to || !parsed.value || !address || !connector) return
    submitting.current = true
    setSubmitError(null)
    setSubmitDetail(null)
    try {
      setStage('Checking the Arc Mainnet RPC...')
      await checkRpc()

      // Verify the wallet's network before every transfer; ask for a switch if it is wrong.
      setStage('Checking your wallet network...')
      const provider = (await connector.getProvider()) as Parameters<typeof readWalletChainId>[0]
      let walletChain = await readWalletChainId(provider)
      if (walletChain !== TARGET_CHAIN_ID) {
        setStage(`Switch your wallet to ${CHAIN_NAME}...`)
        try {
          await switchChainAsync({ chainId: TARGET_CHAIN_ID })
        } catch (e) {
          const { rejected } = describeError(e)
          throw new PreflightError(
            rejected ? `Network switch cancelled. Switch to ${CHAIN_NAME} to send. Nothing was sent.` : `Could not switch your wallet to ${CHAIN_NAME}. Nothing was sent.`,
            rejected ? undefined : exactError(e),
          )
        }
        walletChain = await readWalletChainId(provider)
        if (walletChain !== TARGET_CHAIN_ID) {
          throw new PreflightError(`Your wallet is still on chain ID ${walletChain}. Switch to ${CHAIN_NAME} (chain ID ${TARGET_CHAIN_ID}). Nothing was sent.`)
        }
      }

      setStage('Checking your wallet RPC...')
      await checkWalletRpc(provider, address)

      setStage('Reading nonce and estimating gas...')
      const prepared = await prepareTransfer(address, to, parsed.value.raw)

      setStage('Confirm in your wallet...')
      const sent = await writeContractAsync({
        address: USDC_ADDRESS,
        abi: erc20Abi,
        functionName: 'transfer',
        args: [to, parsed.value.raw],
        chainId: TARGET_CHAIN_ID,
        nonce: prepared.nonce,
        gas: prepared.gas,
        ...(prepared.maxFeePerGas !== undefined && prepared.maxPriorityFeePerGas !== undefined
          ? { maxFeePerGas: prepared.maxFeePerGas, maxPriorityFeePerGas: prepared.maxPriorityFeePerGas }
          : {}),
      })
      saveNote(sent, note)
      setHash(sent)
      setStep('tx')
    } catch (e) {
      if (e instanceof PreflightError) {
        setSubmitError(e.message)
        setSubmitDetail(e.detail ?? null)
      } else {
        const { rejected, message } = describeError(e)
        setSubmitError(rejected ? 'You rejected the request in your wallet. Nothing was sent.' : message)
        setSubmitDetail(rejected ? null : exactError(e))
      }
    } finally {
      setStage(null)
      submitting.current = false
    }
  }

  const busy = stage !== null || walletPending
  const reviewBlocked = quote.status !== 'ready' || gasShort || nativeRaw === undefined

  return (
    <Sheet open={open} onClose={close} title={step === 'review' ? 'Review payment' : step === 'tx' ? 'Payment status' : 'Send USDC'} locked={busy}>
      {step === 'form' && (
        <div className="space-y-4">
          {wrongNetwork && (
            <div className="flex items-center justify-between gap-3 rounded-2xl p-3 text-xs" style={{ background: 'color-mix(in srgb, var(--warn) 14%, transparent)', color: 'var(--ink-2)' }}>
              <span>Your wallet is on the wrong network.</span>
              <button type="button" onClick={onSwitchNetwork} className="btn-primary !min-h-[44px] !px-3 text-xs">
                Switch to {CHAIN_NAME}
              </button>
            </div>
          )}

          <div>
            <label htmlFor="recipient" className="label">Recipient address</label>
            <input
              id="recipient"
              className="field mono"
              placeholder="0x..."
              autoComplete="off"
              spellCheck={false}
              value={recipient}
              onChange={(e) => setRecipient(e.target.value)}
              aria-invalid={Boolean(recipientError)}
            />
            {recipientError && <FieldError>{recipientError}</FieldError>}
          </div>

          <div>
            <label htmlFor="amount" className="label">Amount</label>
            <div className="inner p-4">
              <div className="flex items-baseline gap-2">
                <input
                  id="amount"
                  inputMode="decimal"
                  autoComplete="off"
                  placeholder="0.00"
                  value={amount}
                  onChange={(e) => {
                    const v = e.target.value.replace(/,/g, '.')
                    if (v === '' || /^\d*\.?\d*$/.test(v)) setAmount(v)
                  }}
                  className="amt-input display min-h-[44px] w-full min-w-0 bg-transparent text-3xl font-bold tabular-nums outline-none placeholder:opacity-40 sm:text-4xl"
                  style={{ color: 'var(--ink)' }}
                />
                <span className="text-sm font-semibold" style={{ color: 'var(--subtle)' }}>USDC</span>
              </div>
              <div className="mt-2 flex items-center justify-between text-xs">
                <span style={{ color: 'var(--muted)' }}>
                  Balance: {balanceRaw !== undefined ? `${formatUsdcDisplay(balanceRaw)} USDC` : 'loading...'}
                </span>
                <button
                  type="button"
                  disabled={balanceRaw === undefined || balanceRaw === 0n}
                  onClick={() => balanceRaw !== undefined && setAmount(formatUsdc(balanceRaw))}
                  className="min-h-[44px] min-w-[44px] px-2 font-semibold disabled:opacity-40"
                  style={{ color: 'var(--focus)' }}
                >
                  Max
                </button>
              </div>
              <div className="mt-1 flex gap-2" role="group" aria-label="Quick amounts">
                {[25, 50, 75].map((pct) => (
                  <button
                    key={pct}
                    type="button"
                    disabled={balanceRaw === undefined || balanceRaw === 0n}
                    onClick={() => balanceRaw !== undefined && setAmount(formatUsdc((balanceRaw * BigInt(pct)) / 100n))}
                    className="min-h-[44px] flex-1 rounded-xl text-xs font-semibold tabular-nums transition-colors hover:border-[var(--focus)] disabled:opacity-40"
                    style={{ background: 'var(--surface)', border: '1px solid var(--border)', color: 'var(--ink-2)' }}
                  >
                    {pct}%
                  </button>
                ))}
              </div>
            </div>
            {parsed.error && <FieldError>{parsed.error}</FieldError>}
            {insufficient && balanceRaw !== undefined && <FieldError>Insufficient USDC. You have {formatUsdcDisplay(balanceRaw)} USDC.</FieldError>}
          </div>

          <div>
            <label htmlFor="note" className="label">Note (optional)</label>
            <input id="note" className="field" maxLength={120} placeholder="What is this for?" value={note} onChange={(e) => setNote(e.target.value)} />
            <p className="mt-1.5 text-xs" style={{ color: 'var(--subtle)' }}>
              Notes stay in this browser. They are not written onchain.
            </p>
          </div>

          <button type="button" disabled={!formReady} onClick={() => setStep('review')} className="btn-primary w-full">
            Review payment <ArrowRight className="size-4" />
          </button>
        </div>
      )}

      {step === 'review' && to && parsed.value && (
        <div className="space-y-4">
          <div className="text-center">
            <p className="label">You are sending</p>
            <p className="display text-5xl font-bold tabular-nums" style={{ color: 'var(--ink)' }}>
              {formatUsdcDisplay(parsed.value.raw)} <span className="text-lg font-medium" style={{ color: 'var(--subtle)' }}>USDC</span>
            </p>
          </div>

          <dl className="inner divide-y text-sm" style={{ borderColor: 'var(--border)' }}>
            <Row label="To"><span className="mono break-all text-right text-xs">{to}</span></Row>
            <Row label="Network">{CHAIN_NAME}</Row>
            <Row label="Network fee (in USDC)">
              {quote.status === 'loading' ? <span style={{ color: 'var(--subtle)' }}>Estimating...</span> : feeLabel ? `~ ${feeLabel} USDC` : '--'}
            </Row>
            {note.trim() && <Row label="Note (this device only)"><span className="text-right">{note.trim()}</span></Row>}
          </dl>

          {quote.status === 'error' && <Alert tone="danger">This transfer would fail: {quote.message}</Alert>}
          {gasShort && <Alert tone="danger">Not enough USDC left to pay the network fee. Go back and send a slightly smaller amount.</Alert>}
          {nativeRaw === undefined && <Alert tone="warn">Could not read your gas balance yet. Wait a moment and try again.</Alert>}
          {wrongNetwork && <Alert tone="warn">Your wallet is on another network. Sending will ask it to switch to {CHAIN_NAME}.</Alert>}
          {submitError && (
            <Alert tone="danger">
              {submitError}
              {submitDetail && <span className="mono mt-1.5 block break-all text-[11px] opacity-80">RPC error: {submitDetail}</span>}
            </Alert>
          )}

          <p className="text-center text-xs" style={{ color: 'var(--muted)' }}>
            Your wallet will ask you to confirm. Transfers are final and cannot be reversed.
          </p>

          <div className="grid grid-cols-[auto_1fr] gap-3">
            <button type="button" onClick={() => { setStep('form'); setSubmitError(null); setSubmitDetail(null) }} disabled={busy} className="btn-ghost">Back</button>
            <button type="button" onClick={() => void submit()} disabled={reviewBlocked || busy} className="btn-primary">
              {busy ? <><Loader2 className="size-4 animate-spin" /> {stage ?? 'Confirm in wallet...'}</> : `Send ${formatUsdcDisplay(parsed.value.raw)} USDC`}
            </button>
          </div>
        </div>
      )}

      {step === 'tx' && hash && parsed.value && to && (
        <div className="flex flex-col items-center text-center">
          <div
            key={confirmed ? 'ok' : reverted ? 'fail' : 'wait'}
            className={`flex size-16 items-center justify-center rounded-full ${confirmed || reverted ? 'pop' : ''}`}
            style={{
              background: `color-mix(in srgb, ${confirmed ? 'var(--success)' : reverted ? 'var(--danger)' : 'var(--focus)'} 18%, transparent)`,
              color: confirmed ? 'var(--success)' : reverted ? 'var(--danger)' : 'var(--focus)',
            }}
          >
            {confirmed ? <Check className="size-8" /> : reverted ? <XCircle className="size-8" /> : <Loader2 className="size-8 animate-spin" />}
          </div>
          <h3 className="display mt-4 text-2xl font-bold" style={{ color: 'var(--ink)' }}>
            {confirmed ? 'Payment confirmed' : reverted ? 'Payment failed' : 'Confirming on Arc Mainnet...'}
          </h3>
          <p className="mt-1 text-pretty text-sm" style={{ color: 'var(--muted)' }}>
            {confirmed
              ? `${formatUsdcDisplay(parsed.value.raw)} USDC sent to ${shortAddress(to)}.`
              : reverted
                ? 'The transaction was mined but reverted, so no USDC moved. Only the network fee was spent.'
                : receipt.isError
                  ? 'We could not read the result from the RPC yet. Check the transaction on the explorer.'
                  : 'Submitted. Waiting for the network to confirm it.'}
          </p>

          <div className="inner mt-5 w-full p-3 text-left">
            <span className="label">Transaction hash</span>
            <p className="mono break-all text-xs" style={{ color: 'var(--ink)' }}>{hash}</p>
          </div>
          <a href={txUrl(hash)} target="_blank" rel="noopener noreferrer" className="btn-ghost mt-3 w-full">
            View on Arc Explorer <ExternalLink className="size-4" />
          </a>
          <button type="button" onClick={close} className="btn-primary mt-3 w-full">
            {txPending ? 'Close (keeps confirming)' : 'Done'}
          </button>
        </div>
      )}
    </Sheet>
  )
}

function FieldError({ children }: { children: React.ReactNode }) {
  return (
    <p role="alert" className="mt-1.5 text-xs font-medium" style={{ color: 'var(--danger)' }}>
      {children}
    </p>
  )
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-4 px-4 py-3" style={{ borderColor: 'var(--border)' }}>
      <dt className="shrink-0" style={{ color: 'var(--muted)' }}>{label}</dt>
      <dd className="min-w-0 font-medium tabular-nums" style={{ color: 'var(--ink)' }}>{children}</dd>
    </div>
  )
}

function Alert({ tone, children }: { tone: 'danger' | 'warn'; children: React.ReactNode }) {
  const c = tone === 'danger' ? 'var(--danger)' : 'var(--warn)'
  return (
    <div role="alert" className="flex items-start gap-2 rounded-2xl p-3 text-xs" style={{ background: `color-mix(in srgb, ${c} 13%, transparent)`, border: `1px solid color-mix(in srgb, ${c} 38%, transparent)`, color: 'var(--ink-2)' }}>
      <AlertTriangle className="mt-0.5 size-4 shrink-0" style={{ color: c }} />
      <span>{children}</span>
    </div>
  )
}
