import { useEffect, useMemo, useRef, useState } from 'react'
import { ArrowDownLeft, ArrowLeftRight, ArrowUp, ArrowUpRight, ShieldCheck, Sparkles } from 'lucide-react'
import { Sheet } from '@/components/Sheet'
import { useHistory } from '@/hooks/useHistory'
import { useSwapHistory } from '@/hooks/useSwapHistory'
import { useTokenBalances } from '@/hooks/useTokenBalances'
import { ASSISTANT_SUGGESTIONS, buildReply, parseIntent } from '@/lib/assistant'
import type { AssistantAction } from '@/lib/assistant'
import { formatDateTime, formatUsdcDisplay, shortAddress, shortHash } from '@/lib/format'

interface AssistantSheetProps {
  open: boolean
  onClose: () => void
  address?: `0x${string}`
  wrongNetwork: boolean
  /** Opens the normal Send, Swap or Receive screen. The assistant never submits anything. */
  onAction: (action: AssistantAction) => void
}

interface Message {
  id: number
  role: 'user' | 'assistant'
  text: string
  action?: AssistantAction
}

const GREETING: Message = {
  id: 0,
  role: 'assistant',
  text: 'Hi, I am your GalaxyPay assistant. Ask for your balance or recent activity, or tell me a payment in plain words and I will prepare it for review. I never send anything myself.',
}

const actionLabel = (a: AssistantAction) => (a.kind === 'send' ? 'Review payment' : a.kind === 'swap' ? 'Review swap' : 'Show receive address')
const ActionIcon = ({ kind }: { kind: AssistantAction['kind'] }) =>
  kind === 'send' ? <ArrowUpRight className="size-4" /> : kind === 'swap' ? <ArrowLeftRight className="size-4" /> : <ArrowDownLeft className="size-4" />

export function AssistantSheet({ open, onClose, address, wrongNetwork, onAction }: AssistantSheetProps) {
  const [messages, setMessages] = useState<Message[]>([GREETING])
  const [text, setText] = useState('')
  const listRef = useRef<HTMLDivElement>(null)
  const nextId = useRef(1)

  const { balances } = useTokenBalances(address, open)
  const transfers = useHistory(address)
  const swaps = useSwapHistory(address)

  // Latest activity as plain lines, built only from the wallet's real history.
  const history = useMemo(() => {
    const rows = [
      ...(swaps.data ?? []).map((s) => ({
        ts: Date.parse(s.timestamp),
        line:
          s.status === 'success'
            ? `- Swapped ${s.soldRaw !== undefined ? formatUsdcDisplay(s.soldRaw) : '?'} ${s.tokenIn} for ${s.receivedRaw !== undefined ? formatUsdcDisplay(s.receivedRaw) : '?'} ${s.tokenOut}, ${formatDateTime(s.timestamp)} (${shortHash(s.hash)})`
            : `- Failed swap ${s.tokenIn} to ${s.tokenOut}, ${formatDateTime(s.timestamp)} (${shortHash(s.hash)})`,
        hash: s.hash.toLowerCase(),
      })),
      ...(transfers.data ?? []).map((t) => ({
        ts: Date.parse(t.timestamp),
        line: `- ${t.type === 'sent' ? 'Sent' : 'Received'} ${formatUsdcDisplay(t.amountRaw)} USDC ${t.type === 'sent' ? 'to' : 'from'} ${shortAddress(t.counterparty)}, ${formatDateTime(t.timestamp)} (${shortHash(t.hash)})`,
        hash: t.hash.toLowerCase(),
      })),
    ]
    const swapHashes = new Set((swaps.data ?? []).map((s) => s.hash.toLowerCase()))
    const unique = rows.filter((r, i) => !(i >= (swaps.data?.length ?? 0) && swapHashes.has(r.hash)))
    unique.sort((a, b) => (Number.isNaN(b.ts) ? 0 : b.ts) - (Number.isNaN(a.ts) ? 0 : a.ts))
    const state: 'loading' | 'ready' | 'unavailable' = transfers.isLoading || swaps.isLoading ? 'loading' : transfers.isError ? 'unavailable' : 'ready'
    return { state, lines: unique.slice(0, 4).map((r) => r.line) }
  }, [transfers.data, transfers.isLoading, transfers.isError, swaps.data, swaps.isLoading])

  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: 'smooth' })
  }, [messages, open])

  const ask = (raw: string) => {
    const question = raw.trim()
    if (!question) return
    const reply = buildReply(parseIntent(question), { address, wrongNetwork, usdc: balances.USDC, eurc: balances.EURC, history })
    const base = nextId.current
    nextId.current += 2
    setMessages((m) => [...m, { id: base, role: 'user', text: question }, { id: base + 1, role: 'assistant', text: reply.text, action: reply.action }])
    setText('')
  }

  return (
    <Sheet open={open} onClose={onClose} title="Payment assistant">
      <div className="flex flex-col gap-3">
        <div ref={listRef} className="max-h-[44dvh] min-h-[180px] space-y-2.5 overflow-y-auto pr-1" role="log" aria-live="polite" aria-label="Conversation">
          {messages.map((m) => (
            <div key={m.id} className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}>
              <div
                className="max-w-[88%] rounded-2xl px-3.5 py-2.5 text-sm"
                style={
                  m.role === 'user'
                    ? { background: 'var(--grad)', color: '#fff', borderBottomRightRadius: 6 }
                    : { background: 'var(--surface-2)', color: 'var(--ink)', border: '1px solid var(--border)', borderBottomLeftRadius: 6 }
                }
              >
                <p className="whitespace-pre-line break-words text-pretty">{m.text}</p>
                {m.action && (
                  <button type="button" onClick={() => onAction(m.action as AssistantAction)} className="btn-primary mt-2.5 w-full !min-h-[44px] text-xs">
                    <ActionIcon kind={m.action.kind} /> {actionLabel(m.action)}
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>

        <div className="flex flex-wrap gap-1.5">
          {ASSISTANT_SUGGESTIONS.map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => ask(s)}
              className="min-h-[36px] rounded-full px-3 text-xs font-medium transition-colors hover:border-[var(--focus)]"
              style={{ background: 'var(--surface-2)', border: '1px solid var(--border)', color: 'var(--ink-2)' }}
            >
              {s}
            </button>
          ))}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault()
            ask(text)
          }}
          className="flex items-center gap-2"
        >
          <label htmlFor="assistant-input" className="sr-only">Ask the assistant</label>
          <input
            id="assistant-input"
            className="field"
            placeholder='Try "send 5 USDC to 0x..."'
            value={text}
            maxLength={400}
            autoComplete="off"
            onChange={(e) => setText(e.target.value)}
          />
          <button type="submit" disabled={!text.trim()} aria-label="Send message" className="btn-primary !w-11 shrink-0 !px-0">
            <ArrowUp className="size-5" />
          </button>
        </form>

        <p className="flex items-start gap-1.5 text-[11px]" style={{ color: 'var(--subtle)' }}>
          <ShieldCheck className="mt-0.5 size-3.5 shrink-0" />
          Runs in your browser with no outside AI service. It only reads your live balances and activity, and prepares forms. Every payment still needs your review and wallet confirmation.
        </p>
      </div>
    </Sheet>
  )
}

export function AssistantButton({ onClick }: { onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label="Open payment assistant"
      className="fixed right-4 z-40 inline-flex min-h-[48px] min-w-[48px] items-center justify-center gap-2 rounded-full px-3.5 text-sm font-semibold text-white transition-transform hover:scale-[1.03] active:scale-95 sm:px-4"
      style={{ bottom: 'max(1rem, env(safe-area-inset-bottom))', background: 'var(--grad)', boxShadow: '0 14px 34px -12px rgba(88,70,240,0.85)' }}
    >
      <Sparkles className="size-4" /> <span className="hidden sm:inline">Assistant</span>
    </button>
  )
}
