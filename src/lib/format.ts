import { Amount } from '@/onchain-money'
import { USDC_DECIMALS } from '@/onchain-facts'

export const shortAddress = (address: string, head = 6, tail = 4) =>
  address.length <= head + tail + 3 ? address : `${address.slice(0, head)}...${address.slice(-tail)}`

export const shortHash = (hash: string) => shortAddress(hash, 10, 8)

/** Display an ERC-20 USDC raw amount with grouping, e.g. 1,234.56 (min 2, max 6 decimals). */
export function formatUsdcDisplay(raw: bigint, maxFraction = 6): string {
  const fixed = Amount.fromRaw(raw, USDC_DECIMALS).toFixed(maxFraction)
  const [whole = '0', frac = ''] = fixed.split('.')
  const trimmed = frac.replace(/0+$/, '').padEnd(2, '0')
  const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ',')
  return `${grouped}.${trimmed}`
}

export function formatDateTime(iso: string): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return 'Unknown time'
  return new Intl.DateTimeFormat(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  }).format(date)
}

export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    try {
      const el = document.createElement('textarea')
      el.value = text
      el.setAttribute('readonly', '')
      el.style.position = 'fixed'
      el.style.opacity = '0'
      document.body.appendChild(el)
      el.select()
      const ok = document.execCommand('copy')
      document.body.removeChild(el)
      return ok
    } catch {
      return false
    }
  }
}
