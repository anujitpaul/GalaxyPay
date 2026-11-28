import { useEffect, useRef, useState } from 'react'
import { Check, Copy, ExternalLink, LogOut, Wallet } from 'lucide-react'
import { copyText, shortAddress } from '@/lib/format'
import { addressUrl, CHAIN_NAME } from '@/lib/network'

interface AccountMenuProps {
  address?: string
  connecting: boolean
  network: 'idle' | 'ok' | 'wrong'
  onConnect: () => void
  onDisconnect: () => void
}

/** Wallet connect button, or the connected account with a small menu (address, copy, disconnect). */
export function AccountMenu({ address, connecting, network, onConnect, onDisconnect }: AccountMenuProps) {
  const [open, setOpen] = useState(false)
  const [copied, setCopied] = useState(false)
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    const onDown = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false)
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false)
    }
    document.addEventListener('pointerdown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('pointerdown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  if (!address) {
    return (
      <button type="button" onClick={onConnect} disabled={connecting} className="btn-primary !px-4">
        <Wallet className="size-4" />
        <span className="sm:hidden">{connecting ? '...' : 'Connect'}</span>
        <span className="hidden sm:inline">{connecting ? 'Connecting...' : 'Connect wallet'}</span>
      </button>
    )
  }

  const copy = async () => {
    if (await copyText(address)) {
      setCopied(true)
      setTimeout(() => setCopied(false), 1500)
    }
  }

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`Account ${shortAddress(address)}`}
        className="btn-ghost !min-w-[44px] !px-3"
      >
        <Wallet className="size-4" />
        <span className="mono hidden text-xs sm:inline">{shortAddress(address)}</span>
      </button>
      {open && (
        <div
          role="menu"
          className="card absolute right-0 top-[calc(100%+0.5rem)] z-50 w-72 max-w-[calc(100vw-2rem)] p-4"
          style={{ background: 'var(--bg)', backdropFilter: 'none' }}
        >
          <span className="label">Connected wallet</span>
          <p className="mono break-all text-xs leading-relaxed" style={{ color: 'var(--ink)' }}>{address}</p>
          <p className="mt-2 flex items-center gap-2 text-xs font-medium" style={{ color: 'var(--muted)' }}>
            <span className="size-2 rounded-full" style={{ background: network === 'ok' ? 'var(--success)' : 'var(--warn)' }} />
            {network === 'ok' ? CHAIN_NAME : 'Wrong network'}
          </p>
          <div className="mt-3 grid grid-cols-2 gap-2">
            <button type="button" role="menuitem" onClick={() => void copy()} className="btn-ghost !px-2 text-xs">
              {copied ? <Check className="size-3.5" /> : <Copy className="size-3.5" />} {copied ? 'Copied' : 'Copy'}
            </button>
            <a role="menuitem" href={addressUrl(address)} target="_blank" rel="noopener noreferrer" className="btn-ghost !px-2 text-xs">
              <ExternalLink className="size-3.5" /> Explorer
            </a>
          </div>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setOpen(false)
              onDisconnect()
            }}
            className="btn-ghost mt-2 w-full text-xs"
          >
            <LogOut className="size-3.5" /> Disconnect
          </button>
        </div>
      )}
    </div>
  )
}
