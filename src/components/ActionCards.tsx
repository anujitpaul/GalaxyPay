import { ArrowDownLeft, ArrowLeftRight, ArrowUpRight } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'

interface ActionCardsProps {
  connected: boolean
  onConnect: () => void
  onSend: () => void
  onReceive: () => void
  onSwap: () => void
}

const CARDS: { key: 'send' | 'receive' | 'swap'; title: string; body: string; cta: string; icon: LucideIcon }[] = [
  { key: 'send', title: 'Send USDC', body: 'Pay any wallet on Arc Mainnet. Review every detail before you confirm.', cta: 'Send', icon: ArrowUpRight },
  { key: 'receive', title: 'Receive USDC', body: 'Share your address or QR code to get paid in USDC.', cta: 'Receive', icon: ArrowDownLeft },
  { key: 'swap', title: 'Swap', body: 'Trade USDC and EURC with a live quote and a protected minimum.', cta: 'Swap', icon: ArrowLeftRight },
]

/** Send, Receive and Swap cards for tablet and desktop. On phones the bottom bar and balance card cover these. */
export function ActionCards({ connected, onConnect, onSend, onReceive, onSwap }: ActionCardsProps) {
  const handlers = { send: onSend, receive: onReceive, swap: onSwap }
  return (
    <section aria-label="Actions" className="hidden gap-4 md:grid md:grid-cols-3">
      {CARDS.map(({ key, title, body, cta, icon: Icon }) => (
        <div key={key} className="card flex min-w-0 flex-col p-5">
          <span className="flex size-11 items-center justify-center rounded-2xl text-white" style={{ background: 'var(--grad)' }}>
            <Icon className="size-5" />
          </span>
          <h2 className="display mt-4 text-lg font-bold" style={{ color: 'var(--ink)' }}>{title}</h2>
          <p className="mt-1 flex-1 text-pretty text-sm" style={{ color: 'var(--muted)' }}>{body}</p>
          <button type="button" onClick={connected ? handlers[key] : onConnect} className={`${key === 'send' ? 'btn-primary' : 'btn-ghost'} mt-4 w-full`}>
            {connected ? cta : 'Connect wallet'}
          </button>
        </div>
      ))}
    </section>
  )
}
