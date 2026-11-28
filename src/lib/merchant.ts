import { erc20Abi, formatUnits, getAddress, isAddress, parseEventLogs, parseUnits, zeroAddress } from 'viem'
import type { Address } from 'viem'
import { arcPublicClient, USDC_ADDRESS } from '@/lib/network'

/**
 * Merchant payment requests. A request is a payment link plus a record kept in this browser.
 * Payment is detected from real USDC transfers to the merchant wallet and confirmed against the
 * transaction receipt. GalaxyPay never holds funds: customers pay the merchant wallet directly.
 */
export interface MerchantRequest {
  id: string
  /** Merchant-facing reference, for example an invoice number. */
  ref: string
  /** Exact amount the customer pays, as a decimal string with at most 6 decimals. */
  amount: string
  /** Amount before the optional unique tag. */
  baseAmount: string
  tagged: boolean
  description?: string
  merchantName?: string
  createdAt: number
  expiresAt?: number
  cancelled?: boolean
  paid?: { hash: `0x${string}`; from: string; at: number }
}

export type RequestStatus = 'paid' | 'cancelled' | 'expired' | 'pending'

export const EXPIRY_OPTIONS = [
  { value: 0, label: 'No expiry' },
  { value: 15 * 60_000, label: '15 minutes' },
  { value: 60 * 60_000, label: '1 hour' },
  { value: 24 * 60 * 60_000, label: '24 hours' },
  { value: 7 * 24 * 60 * 60_000, label: '7 days' },
] as const

const MAX_REQUESTS = 50
const MAX_AMOUNT = 1_000_000_000n * 1_000_000n
const KEY = (address: string) => `galaxypay-merchant:${address.toLowerCase()}`

export const toRaw = (amount: string): bigint => {
  const [whole = '0', frac = ''] = amount.split('.')
  return parseUnits(`${whole || '0'}.${frac.padEnd(1, '0')}`, 6)
}

export const statusOf = (r: MerchantRequest, now: number): RequestStatus =>
  r.paid ? 'paid' : r.cancelled ? 'cancelled' : r.expiresAt !== undefined && r.expiresAt <= now ? 'expired' : 'pending'

// ---- validation --------------------------------------------------------------------------

const REF_RE = /^[A-Za-z0-9][A-Za-z0-9 _.#/-]{0,39}$/
const AMOUNT_RE = /^\d{1,9}(\.\d{1,6})?$/

export function validateAmount(amount: string): string | null {
  if (!AMOUNT_RE.test(amount)) return 'Enter an amount below 1,000,000,000 with up to 6 decimals.'
  const raw = toRaw(amount)
  if (raw <= 0n) return 'Amount must be greater than zero.'
  if (raw > MAX_AMOUNT) return 'Amount is too large.'
  return null
}

const clean = (s: string | undefined, max: number) => {
  const t = (s ?? '').replace(/[\u0000-\u001f\u007f<>]/g, '').trim().slice(0, max)
  return t || undefined
}

export interface NewRequestInput {
  amount: string
  ref: string
  description?: string
  merchantName?: string
  expiryMs: number
  tagged: boolean
}

export function randomTag(): bigint {
  const buf = new Uint32Array(1)
  crypto.getRandomValues(buf)
  return BigInt(((buf[0] ?? 0) % 999) + 1) // 0.000001 to 0.000999 USDC
}

export function buildRequest(
  input: NewRequestInput,
  existing: MerchantRequest[],
  now: number,
): { ok: true; request: MerchantRequest } | { ok: false; field: 'amount' | 'ref' | 'general'; message: string } {
  const amountError = validateAmount(input.amount)
  if (amountError) return { ok: false, field: 'amount', message: amountError }
  const ref = clean(input.ref, 40)
  if (!ref || !REF_RE.test(ref)) return { ok: false, field: 'ref', message: 'Use 1 to 40 letters, numbers, spaces or . _ # / -.' }
  const activeRefs = existing.filter((r) => !r.cancelled).map((r) => r.ref.toLowerCase())
  if (activeRefs.includes(ref.toLowerCase())) return { ok: false, field: 'ref', message: 'That reference is already used.' }

  let raw = toRaw(input.amount)
  const baseAmount = formatUnits(raw, 6)
  if (input.tagged) {
    const open = new Set(existing.filter((r) => !r.paid && !r.cancelled).map((r) => toRaw(r.amount).toString()))
    let tries = 0
    let candidate = raw + randomTag()
    while (open.has(candidate.toString()) && tries++ < 25) candidate = raw + randomTag()
    if (open.has(candidate.toString())) return { ok: false, field: 'general', message: 'Could not find a free unique amount. Try again.' }
    raw = candidate
  }
  const id = crypto.randomUUID()
  return {
    ok: true,
    request: {
      id,
      ref,
      amount: formatUnits(raw, 6),
      baseAmount,
      tagged: input.tagged,
      description: clean(input.description, 80),
      merchantName: clean(input.merchantName, 40),
      createdAt: now,
      expiresAt: input.expiryMs > 0 ? now + input.expiryMs : undefined,
    },
  }
}

// ---- storage ------------------------------------------------------------------------------

const isReq = (v: unknown): v is MerchantRequest => {
  if (typeof v !== 'object' || v === null) return false
  const r = v as Partial<MerchantRequest>
  return typeof r.id === 'string' && typeof r.ref === 'string' && typeof r.amount === 'string' && AMOUNT_RE.test(r.amount) && typeof r.createdAt === 'number'
}

export function loadRequests(address: string): MerchantRequest[] {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(KEY(address)) ?? '[]')
    return Array.isArray(parsed) ? parsed.filter(isReq) : []
  } catch {
    return []
  }
}

export function saveRequests(address: string, list: MerchantRequest[]) {
  try {
    localStorage.setItem(KEY(address), JSON.stringify(list.slice(-MAX_REQUESTS)))
  } catch {
    // storage unavailable
  }
}

export const REQUEST_LIMIT = MAX_REQUESTS

// ---- payment links ----------------------------------------------------------------------

export interface PayLink {
  to: Address
  amount: string
  ref?: string
  merchantName?: string
  description?: string
  /** Unix milliseconds. */
  expiresAt?: number
}

/** Query string for a payment link. Contains no secrets: only the merchant address, amount and labels. */
export function linkQuery(r: MerchantRequest, merchant: string): string {
  const p = new URLSearchParams()
  p.set('to', getAddress(merchant))
  p.set('amt', r.amount)
  p.set('ref', r.ref)
  if (r.merchantName) p.set('m', r.merchantName)
  if (r.description) p.set('d', r.description)
  if (r.expiresAt) p.set('exp', String(Math.floor(r.expiresAt / 1000)))
  return p.toString()
}

/** Reads a payment link from a location search string. Returns null when it is not a payment link. */
export function parsePayLink(search: string): { ok: true; link: PayLink } | { ok: false; error: string } | null {
  const p = new URLSearchParams(search)
  const to = p.get('to')
  const amt = p.get('amt')
  if (to === null && amt === null) return null
  if (!to || !isAddress(to)) return { ok: false, error: 'the recipient address is not valid' }
  if (getAddress(to) === zeroAddress) return { ok: false, error: 'the recipient address is not valid' }
  if (getAddress(to) === getAddress(USDC_ADDRESS)) return { ok: false, error: 'the recipient is the USDC contract' }
  if (!amt || validateAmount(amt)) return { ok: false, error: 'the amount is not valid' }
  const exp = p.get('exp')
  const expNum = exp ? Number(exp) : undefined
  if (exp && (!Number.isFinite(expNum) || (expNum ?? 0) <= 0)) return { ok: false, error: 'the expiry is not valid' }
  const ref = clean(p.get('ref') ?? undefined, 40)
  return {
    ok: true,
    link: {
      to: getAddress(to),
      amount: amt,
      ref,
      merchantName: clean(p.get('m') ?? undefined, 40),
      description: clean(p.get('d') ?? undefined, 80),
      expiresAt: expNum ? expNum * 1000 : undefined,
    },
  }
}

// ---- detection -----------------------------------------------------------------------------

export interface IncomingTransfer {
  hash: `0x${string}`
  from: string
  amountRaw: bigint
  /** Milliseconds since epoch. */
  at: number
}

/**
 * Pairs unpaid requests with received transfers of the exact same amount made after the request
 * was created. Oldest request first, and each transfer pays at most one request.
 */
export function matchPayments(requests: MerchantRequest[], incoming: IncomingTransfer[]): { id: string; transfer: IncomingTransfer }[] {
  const claimed = new Set(requests.filter((r) => r.paid).map((r) => r.paid!.hash.toLowerCase()))
  const out: { id: string; transfer: IncomingTransfer }[] = []
  const open = requests.filter((r) => !r.paid && !r.cancelled).sort((a, b) => a.createdAt - b.createdAt)
  const pool = [...incoming].sort((a, b) => a.at - b.at)
  for (const r of open) {
    const want = toRaw(r.amount)
    const hit = pool.find((t) => !claimed.has(t.hash.toLowerCase()) && t.amountRaw === want && t.at >= r.createdAt)
    if (hit) {
      claimed.add(hit.hash.toLowerCase())
      out.push({ id: r.id, transfer: hit })
    }
  }
  return out
}

/** Confirms against the chain that a successful transaction moved exactly this USDC amount to the merchant. */
export async function verifyIncoming(hash: `0x${string}`, merchant: string, amountRaw: bigint): Promise<{ from: string; at: number } | null> {
  const receipt = await arcPublicClient.getTransactionReceipt({ hash }).catch(() => null)
  if (!receipt || receipt.status !== 'success') return null
  const logs = parseEventLogs({ abi: erc20Abi, eventName: 'Transfer', logs: receipt.logs })
  const me = merchant.toLowerCase()
  const hit = logs.find((l) => l.address.toLowerCase() === USDC_ADDRESS.toLowerCase() && l.args.to.toLowerCase() === me && l.args.value === amountRaw)
  if (!hit) return null
  const block = await arcPublicClient.getBlock({ blockNumber: receipt.blockNumber })
  return { from: hit.args.from, at: Number(block.timestamp) * 1000 }
}
