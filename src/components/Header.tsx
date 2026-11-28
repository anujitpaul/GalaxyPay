import { LogOut, Moon, Sun, Wallet } from 'lucide-react'
import { Logo } from '@/components/Logo'
import { shortAddress } from '@/lib/format'

interface HeaderProps {
  theme: 'dark' | 'light'
  onToggleTheme: () => void
  address?: string
  connecting: boolean
  onConnect: () => void
  onDisconnect: () => void
}

export function Header({ theme, onToggleTheme, address, connecting, onConnect, onDisconnect }: HeaderProps) {
  return (
    <header className="mx-auto flex w-full max-w-5xl items-center justify-between px-4 py-4 sm:px-6">
      <Logo />
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={onToggleTheme}
          aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
          className="btn-ghost !min-h-[44px] !w-11 !px-0"
        >
          {theme === 'dark' ? <Sun className="size-[18px]" /> : <Moon className="size-[18px]" />}
        </button>
        {address ? (
          <div className="flex items-center gap-2">
            <span className="inner mono hidden items-center px-3 py-2.5 text-xs sm:flex" style={{ color: 'var(--ink-2)' }}>
              {shortAddress(address)}
            </span>
            <button type="button" onClick={onDisconnect} className="btn-ghost" aria-label="Disconnect wallet">
              <LogOut className="size-4" />
              <span className="hidden sm:inline">Disconnect</span>
            </button>
          </div>
        ) : (
          <button type="button" onClick={onConnect} disabled={connecting} className="btn-primary">
            <Wallet className="size-4" />
            {connecting ? 'Connecting...' : 'Connect wallet'}
          </button>
        )}
      </div>
    </header>
  )
}
