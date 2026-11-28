import { Moon, Sun } from 'lucide-react'
import { AccountMenu } from '@/components/layout/AccountMenu'
import { Logo } from '@/components/Logo'
import { CHAIN_NAME } from '@/lib/network'

interface HeaderProps {
  theme: 'dark' | 'light'
  onToggleTheme: () => void
  address?: string
  connecting: boolean
  onConnect: () => void
  onDisconnect: () => void
  /** Live network state of the connected wallet. */
  network?: 'idle' | 'ok' | 'wrong'
  /** Page title shown beside the sidebar on desktop. */
  title?: string
}

/** Sticky top bar: logo on small screens, page title on desktop, network, theme and wallet. */
export function Header({ theme, onToggleTheme, address, connecting, onConnect, onDisconnect, network = 'idle', title = 'Dashboard' }: HeaderProps) {
  return (
    <header
      className="sticky top-0 z-30"
      style={{ background: 'color-mix(in srgb, var(--bg) 78%, transparent)', backdropFilter: 'blur(18px) saturate(160%)', WebkitBackdropFilter: 'blur(18px) saturate(160%)', paddingTop: 'env(safe-area-inset-top)' }}
    >
      <div className="mx-auto flex h-16 w-full max-w-6xl items-center justify-between gap-2 px-4 sm:px-6 lg:px-8">
        <div className="min-w-0">
          <div className="lg:hidden">
            <Logo />
          </div>
          <h1 className="display hidden text-2xl font-bold lg:block" style={{ color: 'var(--ink)' }}>
            {title}
          </h1>
        </div>
        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
          {address && network !== 'idle' && (
            <span
              className="inner inline-flex min-h-[44px] min-w-[44px] items-center justify-center gap-2 px-3 text-xs font-semibold"
              style={{ color: 'var(--ink-2)' }}
              role="status"
              aria-label={network === 'ok' ? `Connected to ${CHAIN_NAME}` : 'Wrong network'}
            >
              <span className="size-2 rounded-full" style={{ background: network === 'ok' ? 'var(--success)' : 'var(--warn)' }} />
              <span className="hidden md:inline">{network === 'ok' ? CHAIN_NAME : 'Wrong network'}</span>
            </span>
          )}
          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
            className="btn-ghost !min-h-[44px] !w-11 !px-0"
          >
            {theme === 'dark' ? <Sun className="size-[18px]" /> : <Moon className="size-[18px]" />}
          </button>
          <AccountMenu address={address} connecting={connecting} network={network} onConnect={onConnect} onDisconnect={onDisconnect} />
        </div>
      </div>
    </header>
  )
}
