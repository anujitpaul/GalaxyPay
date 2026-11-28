import { useEffect, useRef, useState } from 'react'
import { Check, ChevronDown } from 'lucide-react'
import { TokenEURC, TokenUSDC } from '@web3icons/react'
import { SWAP_SYMBOLS, SWAP_TOKENS } from '@/lib/swapTokens'
import type { SwapSymbol } from '@/lib/swapTokens'

export function TokenIcon({ symbol, size = 24 }: { symbol: SwapSymbol; size?: number }) {
  return symbol === 'USDC' ? <TokenUSDC variant="branded" size={size} /> : <TokenEURC variant="branded" size={size} />
}

interface TokenPickerProps {
  label: string
  value: SwapSymbol
  disabled?: boolean
  onChange: (symbol: SwapSymbol) => void
}

/** Token selector limited to the supported Arc pair. */
export function TokenPicker({ label, value, disabled, onChange }: TokenPickerProps) {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    const onDown = (e: MouseEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false)
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation()
        setOpen(false)
      }
    }
    document.addEventListener('mousedown', onDown)
    document.addEventListener('keydown', onKey, true)
    return () => {
      document.removeEventListener('mousedown', onDown)
      document.removeEventListener('keydown', onKey, true)
    }
  }, [open])

  return (
    <div ref={ref} className="relative shrink-0">
      <button
        type="button"
        aria-label={`${label} token: ${value}`}
        aria-haspopup="listbox"
        aria-expanded={open}
        disabled={disabled}
        onClick={() => setOpen((o) => !o)}
        className="inline-flex min-h-[44px] items-center gap-2 rounded-2xl px-3 text-sm font-semibold transition-colors hover:border-[var(--focus)] disabled:opacity-50"
        style={{ background: 'var(--surface)', border: '1px solid var(--border)', color: 'var(--ink)' }}
      >
        <TokenIcon symbol={value} />
        {value}
        <ChevronDown className={`size-4 transition-transform ${open ? 'rotate-180' : ''}`} style={{ color: 'var(--subtle)' }} />
      </button>
      {open && (
        <ul
          role="listbox"
          aria-label={`${label} token`}
          className="absolute right-0 z-20 mt-2 w-56 overflow-hidden rounded-2xl p-1.5"
          style={{ background: 'var(--bg)', border: '1px solid var(--border)', boxShadow: 'var(--shadow)' }}
        >
          {SWAP_SYMBOLS.map((symbol) => {
            const token = SWAP_TOKENS[symbol]
            return (
              <li key={symbol} role="option" aria-selected={symbol === value}>
                <button
                  type="button"
                  onClick={() => {
                    onChange(symbol)
                    setOpen(false)
                  }}
                  className="flex min-h-[48px] w-full items-center gap-3 rounded-xl px-2.5 text-left transition-colors hover:bg-[var(--surface-2)]"
                >
                  <TokenIcon symbol={symbol} size={28} />
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-semibold" style={{ color: 'var(--ink)' }}>{symbol}</span>
                    <span className="block text-xs" style={{ color: 'var(--muted)' }}>{token.name}</span>
                  </span>
                  {symbol === value && <Check className="size-4" style={{ color: 'var(--focus)' }} />}
                </button>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
