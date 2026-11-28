import { ArrowDownLeft, ArrowLeftRight, ArrowUpRight, CalendarClock, LayoutDashboard, ShieldCheck, Sparkles, Store } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { Logo } from '@/components/Logo'
import { CHAIN_NAME } from '@/lib/network'

export type NavKey = 'dashboard' | 'send' | 'receive' | 'swap'

export const NAV_ITEMS: { key: NavKey; label: string; icon: LucideIcon }[] = [
  { key: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { key: 'send', label: 'Send', icon: ArrowUpRight },
  { key: 'receive', label: 'Receive', icon: ArrowDownLeft },
  { key: 'swap', label: 'Swap', icon: ArrowLeftRight },
]

interface SidebarProps {
  active: NavKey
  onNavigate: (key: NavKey) => void
  onOpenSchedule: () => void
  onOpenMerchant: () => void
  onOpenAssistant: () => void
  network: 'idle' | 'ok' | 'wrong'
}

/** Fixed sidebar for laptop and desktop (1024px and up). Mobile and tablet use the bottom bar. */
export function Sidebar({ active, onNavigate, onOpenSchedule, onOpenMerchant, onOpenAssistant, network }: SidebarProps) {
  const tools = [
    { label: 'Recurring payments', icon: CalendarClock, onClick: onOpenSchedule },
    { label: 'Merchant', icon: Store, onClick: onOpenMerchant },
    { label: 'Assistant', icon: Sparkles, onClick: onOpenAssistant },
  ]
  return (
    <aside
      className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col border-r lg:flex"
      style={{ background: 'color-mix(in srgb, var(--bg) 82%, transparent)', borderColor: 'var(--border)', backdropFilter: 'blur(22px) saturate(160%)' }}
      aria-label="Sidebar"
    >
      <div className="flex h-16 items-center px-6">
        <Logo />
      </div>

      <nav aria-label="Main" className="mt-2 flex-1 space-y-1 px-3">
        {NAV_ITEMS.map(({ key, label, icon: Icon }) => {
          const on = active === key
          return (
            <button
              key={key}
              type="button"
              onClick={() => onNavigate(key)}
              aria-current={on ? 'page' : undefined}
              className="relative flex min-h-[44px] w-full items-center gap-3 rounded-2xl px-3.5 text-sm font-semibold transition-colors hover:bg-[var(--surface-2)]"
              style={{ color: on ? 'var(--ink)' : 'var(--muted)', background: on ? 'color-mix(in srgb, var(--focus) 14%, transparent)' : undefined }}
            >
              {on && <span aria-hidden className="absolute inset-y-2 left-0 w-1 rounded-full" style={{ background: 'var(--grad)' }} />}
              <Icon className="size-[18px]" style={{ color: on ? 'var(--focus)' : undefined }} />
              {label}
            </button>
          )
        })}

        <p className="label !mb-1 !mt-6 px-3.5">Tools</p>
        {tools.map(({ label, icon: Icon, onClick }) => (
          <button
            key={label}
            type="button"
            onClick={onClick}
            className="flex min-h-[44px] w-full items-center gap-3 rounded-2xl px-3.5 text-sm font-semibold transition-colors hover:bg-[var(--surface-2)]"
            style={{ color: 'var(--muted)' }}
          >
            <Icon className="size-[18px]" />
            {label}
          </button>
        ))}
      </nav>

      <div className="space-y-2 p-4">
        <div className="inner flex items-center gap-2.5 px-3.5 py-3 text-xs font-semibold" style={{ color: 'var(--ink-2)' }}>
          <span className="size-2 shrink-0 rounded-full" style={{ background: network === 'ok' ? 'var(--success)' : network === 'wrong' ? 'var(--warn)' : 'var(--subtle)' }} />
          {network === 'wrong' ? 'Wrong network' : CHAIN_NAME}
        </div>
        <p className="flex items-start gap-1.5 px-1 text-[11px]" style={{ color: 'var(--subtle)' }}>
          <ShieldCheck className="mt-0.5 size-3.5 shrink-0" /> GalaxyPay never asks for your private key or seed phrase.
        </p>
      </div>
    </aside>
  )
}

/** Compact bottom bar for mobile and tablet, safe-area aware. */
export function BottomNav({ active, onNavigate }: Pick<SidebarProps, 'active' | 'onNavigate'>) {
  return (
    <nav
      aria-label="Main"
      className="fixed inset-x-0 bottom-0 z-40 border-t lg:hidden"
      style={{ background: 'color-mix(in srgb, var(--bg) 90%, transparent)', borderColor: 'var(--border)', backdropFilter: 'blur(22px) saturate(160%)', WebkitBackdropFilter: 'blur(22px) saturate(160%)', paddingBottom: 'env(safe-area-inset-bottom)' }}
    >
      <ul className="mx-auto grid max-w-lg grid-cols-4 px-1">
        {NAV_ITEMS.map(({ key, label, icon: Icon }) => {
          const on = active === key
          return (
            <li key={key} className="min-w-0">
              <button
                type="button"
                onClick={() => onNavigate(key)}
                aria-current={on ? 'page' : undefined}
                className="relative flex min-h-[58px] w-full flex-col items-center justify-center gap-1 text-[11px] font-semibold transition-colors"
                style={{ color: on ? 'var(--ink)' : 'var(--muted)' }}
              >
                {on && <span aria-hidden className="absolute inset-x-5 top-0 h-[3px] rounded-b-full" style={{ background: 'var(--grad)' }} />}
                <Icon className="size-5" style={{ color: on ? 'var(--focus)' : undefined }} />
                <span className="max-w-full truncate px-1">{label}</span>
              </button>
            </li>
          )
        })}
      </ul>
    </nav>
  )
}
