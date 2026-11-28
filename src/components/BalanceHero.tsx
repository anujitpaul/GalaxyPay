import { ArrowDownLeft, ArrowLeftRight, ArrowUpRight, Check, Copy, Wallet } from 'lucide-react'
import { TokenEURC, TokenUSDC } from '@web3icons/react'
import { useState } from 'react'
import { copyText, formatUsdcDisplay, shortAddress } from '@/lib/format'
import { CHAIN_NAME } from '@/lib/network'

interface BalanceHeroProps {
  address?: string
  balanceRaw?: bigint
  /** EURC balance, shown as a quiet secondary line. */
  eurcRaw?: bigint
  loading: boolean
  balanceError: boolean
  wrongNetwork: boolean
  connecting: boolean
  hasWallet: boolean
  walletError: string | null
  onConnect: () => void
  onSend: () => void
  onReceive: () => void
  onSwap: () => void
}

export function BalanceHero(props: BalanceHeroProps) {
  const { address, balanceRaw, eurcRaw, loading, balanceError, wrongNetwork, connecting, hasWallet, walletError, onConnect, onSend, onReceive, onSwap } = props
  const [copied, setCopied] = useState(false)
  const connected = Boolean(address)

  const copy = async () => {
    if (!address) return
    if (await copyText(address)) {
      setCopied(true)
      setTimeout(() => setCopied(false), 1500)
    }
  }

  return (
    <section
      className="relative overflow-hidden rounded-3xl p-5 text-white sm:p-7"
      style={{ background: 'var(--hero)', boxShadow: '0 28px 60px -28px rgba(60,50,200,0.7)' }}
      aria-label="USDC balance"
    >
      <div aria-hidden className="pointer-events-none absolute -right-16 -top-20 size-64 rounded-full opacity-40 blur-3xl" style={{ background: '#7a4dff' }} />
      <div aria-hidden className="pointer-events-none absolute -bottom-24 -left-10 size-56 rounded-full opacity-30 blur-3xl" style={{ background: '#2f8bff' }} />
      <svg aria-hidden className="pointer-events-none absolute right-5 top-5 opacity-30" width="120" height="120" viewBox="0 0 120 120" fill="none">
        <ellipse cx="60" cy="60" rx="52" ry="18" transform="rotate(-24 60 60)" stroke="white" strokeWidth="1" />
        <ellipse cx="60" cy="60" rx="34" ry="12" transform="rotate(-24 60 60)" stroke="white" strokeWidth="1" />
        <circle cx="104" cy="38" r="3" fill="white" />
      </svg>

      <div className="relative">
        <div className="flex items-center gap-2 text-xs font-semibold uppercase" style={{ letterSpacing: '0.08em', color: 'rgba(255,255,255,0.75)' }}>
          <TokenUSDC variant="branded" size={18} />
          USDC balance
        </div>

        {connected ? (
          <>
            <div className="mt-3 flex items-baseline gap-2">
              {balanceRaw === undefined && loading ? (
                <span className="skeleton inline-block h-12 w-48 sm:h-14" role="status" aria-label="Loading balance" />
              ) : (
                <span key={balanceRaw?.toString() ?? 'none'} className="rise display text-[clamp(1.9rem,9vw,3.75rem)] font-bold leading-tight tabular-nums">
                  {balanceRaw !== undefined ? formatUsdcDisplay(balanceRaw) : '--'}
                </span>
              )}
              <span className="text-lg font-medium" style={{ color: 'rgba(255,255,255,0.7)' }}>
                USDC
              </span>
            </div>
            <p className="mt-1 text-xs" style={{ color: 'rgba(255,255,255,0.7)' }}>
              {balanceError ? 'Balance could not be loaded from the RPC. Retrying...' : wrongNetwork ? `Switch to ${CHAIN_NAME} to see your balance` : `Live from ${CHAIN_NAME}`}
            </p>

            <div className="mt-4 flex flex-wrap items-center gap-2">
              {eurcRaw !== undefined && !wrongNetwork && (
                <p className="inline-flex min-h-[44px] items-center gap-2 rounded-full px-3.5 text-xs font-medium tabular-nums" style={{ background: 'rgba(255,255,255,0.12)', border: '1px solid rgba(255,255,255,0.2)' }}>
                  <TokenEURC variant="branded" size={16} />
                  {formatUsdcDisplay(eurcRaw)} EURC
                </p>
              )}
              <button
                type="button"
                onClick={() => void copy()}
                className="mono inline-flex min-h-[44px] items-center gap-2 rounded-xl px-3 text-xs transition-colors hover:bg-white/10"
                style={{ border: '1px solid rgba(255,255,255,0.22)' }}
                aria-label="Copy wallet address"
              >
                {shortAddress(address as string, 8, 6)}
                {copied ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
              </button>
            </div>

            <div className="mt-5 grid grid-cols-3 gap-2 sm:gap-3 md:hidden">
              <button type="button" className="btn-light !min-h-[56px] !flex-col !gap-1 !px-2 !text-xs sm:!min-h-[48px] sm:!flex-row sm:!gap-2 sm:!px-5 sm:!text-sm" onClick={onSend} disabled={wrongNetwork}>
                <ArrowUpRight className="size-4" /> Send
              </button>
              <button type="button" className="btn-glass !min-h-[56px] !flex-col !gap-1 !px-2 !text-xs sm:!min-h-[48px] sm:!flex-row sm:!gap-2 sm:!px-5 sm:!text-sm" onClick={onReceive} disabled={wrongNetwork}>
                <ArrowDownLeft className="size-4" /> Receive
              </button>
              <button type="button" className="btn-glass !min-h-[56px] !flex-col !gap-1 !px-2 !text-xs sm:!min-h-[48px] sm:!flex-row sm:!gap-2 sm:!px-5 sm:!text-sm" onClick={onSwap} disabled={wrongNetwork}>
                <ArrowLeftRight className="size-4" /> Swap
              </button>
            </div>
          </>
        ) : (
          <>
            <h1 className="display mt-3 text-balance text-3xl font-bold sm:text-4xl">Send, receive and swap USDC across the galaxy.</h1>
            <p className="mt-2 max-w-sm text-pretty text-sm" style={{ color: 'rgba(255,255,255,0.78)' }}>
              Connect MetaMask to see your live USDC balance on {CHAIN_NAME}. GalaxyPay never asks for your keys or seed phrase.
            </p>
            <ul className="mt-5 flex flex-wrap gap-2 text-xs font-medium" aria-label="What you can do">
              {[
                { icon: ArrowUpRight, label: 'Send USDC' },
                { icon: ArrowDownLeft, label: 'Receive with QR' },
                { icon: ArrowLeftRight, label: 'Swap USDC and EURC' },
              ].map(({ icon: Icon, label }) => (
                <li key={label} className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5" style={{ background: 'rgba(255,255,255,0.12)', border: '1px solid rgba(255,255,255,0.2)' }}>
                  <Icon className="size-3.5" /> {label}
                </li>
              ))}
            </ul>
            <button type="button" onClick={onConnect} disabled={connecting} className="btn-light mt-6 w-full sm:w-auto">
              <Wallet className="size-4" />
              {connecting ? 'Check MetaMask...' : hasWallet ? 'Connect MetaMask' : 'Install MetaMask to connect'}
            </button>
          </>
        )}

        {walletError && (
          <p role="alert" className="mt-4 rounded-xl px-3 py-2 text-xs" style={{ background: 'rgba(255,90,120,0.22)', border: '1px solid rgba(255,140,160,0.5)' }}>
            {walletError}
          </p>
        )}
      </div>
    </section>
  )
}
