import { useEffect, useState } from 'react'
import QRCode from 'qrcode'
import { Check, Copy, ExternalLink, Share2 } from 'lucide-react'
import { TokenUSDC } from '@web3icons/react'
import { Sheet } from '@/components/Sheet'
import { copyText } from '@/lib/format'
import { addressUrl, CHAIN_NAME } from '@/lib/network'

interface ReceiveSheetProps {
  open: boolean
  onClose: () => void
  address?: string
}

export function ReceiveSheet({ open, onClose, address }: ReceiveSheetProps) {
  const [qrState, setQrState] = useState<{ address: string; url: string | null; failed: boolean } | null>(null)
  const [copied, setCopied] = useState(false)
  const canShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function'

  // The QR payload is exactly the connected wallet address.
  useEffect(() => {
    if (!open || !address) return
    let cancelled = false
    QRCode.toDataURL(address, { width: 480, margin: 1, errorCorrectionLevel: 'M', color: { dark: '#12153a', light: '#ffffff' } })
      .then((url) => !cancelled && setQrState({ address, url, failed: false }))
      .catch(() => !cancelled && setQrState({ address, url: null, failed: true }))
    return () => {
      cancelled = true
    }
  }, [open, address])
  const current = open && address && qrState?.address === address ? qrState : null
  const qr = current?.url ?? null
  const qrFailed = current?.failed ?? false

  const copy = async () => {
    if (!address) return
    if (await copyText(address)) {
      setCopied(true)
      setTimeout(() => setCopied(false), 1600)
    }
  }

  const share = async () => {
    if (!address) return
    try {
      await navigator.share({ title: 'My GalaxyPay address', text: `Send USDC on ${CHAIN_NAME} to ${address}` })
    } catch {
      // dismissed or unsupported: fall back to copying
      void copy()
    }
  }

  return (
    <Sheet open={open} onClose={onClose} title="Receive USDC">
      {address ? (
        <div className="flex flex-col items-center">
          <div className="rounded-3xl bg-white p-3 shadow-lg" style={{ boxShadow: '0 20px 50px -20px rgba(70,60,220,0.55)' }}>
            {qr ? (
              <img src={qr} alt={`QR code for wallet address ${address}`} width={208} height={208} className="aspect-square w-[min(13rem,62vw)]" />
            ) : (
              <div className="flex aspect-square w-[min(13rem,62vw)] items-center justify-center text-xs text-slate-500">{qrFailed ? 'QR code could not be generated' : 'Generating QR...'}</div>
            )}
          </div>
          <p className="mt-3 text-center text-xs" style={{ color: 'var(--muted)' }}>
            Scan to copy the address of this wallet.
          </p>

          <div className="inner mt-5 w-full p-4">
            <span className="label">Your wallet address</span>
            <p className="mono break-all text-sm leading-relaxed" style={{ color: 'var(--ink)' }}>
              {address}
            </p>
          </div>

          <dl className="mt-3 grid w-full grid-cols-1 gap-3 text-xs min-[380px]:grid-cols-2">
            <div className="inner p-3">
              <dt style={{ color: 'var(--subtle)' }}>Network</dt>
              <dd className="mt-1 text-sm font-semibold" style={{ color: 'var(--ink)' }}>
                {CHAIN_NAME}
              </dd>
            </div>
            <div className="inner p-3">
              <dt style={{ color: 'var(--subtle)' }}>Accepted token</dt>
              <dd className="mt-1 flex items-center gap-1.5 text-sm font-semibold" style={{ color: 'var(--ink)' }}>
                <TokenUSDC variant="branded" size={16} /> USDC
              </dd>
            </div>
          </dl>

          <p className="mt-3 text-pretty text-center text-xs" style={{ color: 'var(--muted)' }}>
            Only send USDC on {CHAIN_NAME} to this address. Tokens sent on another network will not arrive.
          </p>

          <div className={`mt-5 grid w-full gap-3 ${canShare ? 'grid-cols-2' : 'grid-cols-1'}`}>
            <button type="button" onClick={() => void copy()} className="btn-primary">
              {copied ? <Check className="size-4" /> : <Copy className="size-4" />}
              {copied ? 'Copied' : 'Copy address'}
            </button>
            {canShare && (
              <button type="button" onClick={() => void share()} className="btn-ghost">
                <Share2 className="size-4" /> Share
              </button>
            )}
          </div>
          <a href={addressUrl(address)} target="_blank" rel="noopener noreferrer" className="mt-3 inline-flex min-h-[44px] items-center gap-1.5 text-xs font-semibold hover:underline" style={{ color: 'var(--focus)' }}>
            View address on Arc Explorer <ExternalLink className="size-3" />
          </a>
        </div>
      ) : (
        <p className="py-8 text-center text-sm" style={{ color: 'var(--muted)' }}>
          Connect your wallet to get your receiving address.
        </p>
      )}
    </Sheet>
  )
}
