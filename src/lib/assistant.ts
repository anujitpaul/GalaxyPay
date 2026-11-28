import { getAddress, isAddress } from 'viem'
import type { Address } from 'viem'
import { formatUsdcDisplay } from '@/lib/format'
import { CHAIN_NAME } from '@/lib/network'
import { toRaw } from '@/lib/swapTokens'
import type { SwapSymbol } from '@/lib/swapTokens'

/**
 * GalaxyPay's payment assistant. It understands plain-language requests locally in the
 * browser (no external AI service, no keys, nothing leaves the device) and can only
 * (a) answer from live wallet data or (b) prefill the Send or Swap form. It never signs
 * or submits anything: every payment still goes through the normal review and wallet confirmation.
 */
export type Intent =
  | { kind: 'send'; amount?: string; amountError?: string; recipient?: Address; badRecipient?: string; note?: string; wrongToken?: SwapSymbol }
  | { kind: 'swap'; amount?: string; amountError?: string; tokenIn: SwapSymbol; tokenOut: SwapSymbol; assumedPair: boolean }
  | { kind: 'receive' }
  | { kind: 'balance' }
  | { kind: 'history' }
  | { kind: 'help' }
  | { kind: 'unknown' }

export type AssistantAction =
  | { kind: 'send'; to?: Address; amount?: string; note?: string }
  | { kind: 'swap'; tokenIn: SwapSymbol; tokenOut: SwapSymbol; amount?: string }
  | { kind: 'receive' }

export interface Reply {
  text: string
  action?: AssistantAction
}

export interface AssistantContext {
  address?: string
  wrongNetwork: boolean
  usdc?: bigint
  eurc?: bigint
  history: { state: 'loading' | 'ready' | 'unavailable'; lines: string[] }
}

const TOKEN_WORDS: Record<string, SwapSymbol> = { usdc: 'USDC', usd: 'USDC', dollar: 'USDC', dollars: 'USDC', eurc: 'EURC', eur: 'EURC', euro: 'EURC', euros: 'EURC' }

export const ASSISTANT_SUGGESTIONS = ['What is my balance?', 'Swap 10 USDC to EURC', 'Show my recent activity', 'Show my receive address']

function tokensIn(text: string): SwapSymbol[] {
  const found: SwapSymbol[] = []
  for (const word of text.toLowerCase().match(/[a-z]+/g) ?? []) {
    const t = TOKEN_WORDS[word]
    if (t) found.push(t)
  }
  return found
}

function readAmount(text: string): { amount?: string; error?: string } {
  const m = /(?:^|[^\w.])(\d+(?:[.,]\d+)?|[.,]\d+)(?!\d)/.exec(text)
  if (!m?.[1]) return {}
  const value = m[1].replace(',', '.')
  const normalized = value.startsWith('.') ? `0${value}` : value
  const frac = normalized.split('.')[1] ?? ''
  if (frac.length > 6) return { error: 'Amounts can have at most 6 decimals.' }
  if (toRaw(normalized) <= 0n) return { error: 'The amount must be greater than zero.' }
  return { amount: normalized }
}

export function parseIntent(input: string): Intent {
  const text = input.trim().slice(0, 400)
  if (!text) return { kind: 'unknown' }
  const lower = text.toLowerCase()

  // Pull out any 0x token first so its digits are never read as an amount.
  const hexMatches = text.match(/0x[0-9a-fA-F]+/g) ?? []
  const withoutHex = hexMatches.reduce((acc, h) => acc.replace(h, ' '), text)
  const has = (re: RegExp) => re.test(lower)

  if (has(/\b(swap|exchange|convert|trade)\b/)) {
    const toks = tokensIn(withoutHex)
    const first = toks[0]
    const second = toks.find((t) => t !== first)
    const assumedPair = !first
    const tokenIn: SwapSymbol = first ?? 'USDC'
    const tokenOut: SwapSymbol = second ?? (tokenIn === 'USDC' ? 'EURC' : 'USDC')
    const { amount, error } = readAmount(withoutHex)
    return { kind: 'swap', amount, amountError: error, tokenIn, tokenOut, assumedPair }
  }

  if (has(/\b(send|pay|transfer|tip|give)\b/)) {
    const toks = tokensIn(withoutHex)
    const { amount, error } = readAmount(withoutHex)
    const noteMatch = /\b(?:for|note|memo)\b[:\s-]+["“']?(.{1,120}?)["”']?\s*$/i.exec(withoutHex.replace(/\s+/g, ' '))
    const note = noteMatch?.[1]?.trim()
    const valid = hexMatches.find((h) => isAddress(h))
    const bad = hexMatches.find((h) => !isAddress(h))
    return {
      kind: 'send',
      amount,
      amountError: error,
      recipient: valid ? getAddress(valid) : undefined,
      badRecipient: valid ? undefined : bad,
      note: note || undefined,
      wrongToken: toks.includes('EURC') ? 'EURC' : undefined,
    }
  }

  if (has(/\b(receive|request|qr|deposit)\b|my address|get paid|wallet address/)) return { kind: 'receive' }
  if (has(/\b(balance|balances|funds)\b|how much (do i|usdc|eurc)/)) return { kind: 'balance' }
  if (has(/\b(history|recent|activity|transactions?|last)\b/)) return { kind: 'history' }
  if (has(/\b(help|what can you|commands?)\b|^(hi|hello|hey)\b/)) return { kind: 'help' }
  return { kind: 'unknown' }
}

const HELP =
  'I can prefill a payment, answer from your live wallet data, or open your receive address. Try: "send 5 USDC to 0x... for lunch", "swap 10 USDC to EURC", "what is my balance", or "show my recent activity". I never send anything myself: you always review and confirm in your wallet.'

/** Builds the reply from the live context. Numbers come only from `ctx`. */
export function buildReply(intent: Intent, ctx: AssistantContext): Reply {
  const connected = Boolean(ctx.address)
  const needWallet = (what: string): Reply => ({ text: `Connect your wallet first, then I can ${what}.` })

  switch (intent.kind) {
    case 'help':
    case 'unknown':
      return { text: intent.kind === 'unknown' ? `I did not understand that. ${HELP}` : HELP }

    case 'receive':
      if (!connected) return needWallet('show your receive address')
      return { text: `Your receive address and QR code are ready. Only send USDC on ${CHAIN_NAME} to it.`, action: { kind: 'receive' } }

    case 'balance': {
      if (!connected) return needWallet('read your balances')
      if (ctx.wrongNetwork) return { text: `Your wallet is on another network. Switch to ${CHAIN_NAME} and ask again.` }
      if (ctx.usdc === undefined || ctx.eurc === undefined) return { text: 'Still reading your balances from the network. Ask again in a moment.' }
      return { text: `On ${CHAIN_NAME} you hold ${formatUsdcDisplay(ctx.usdc)} USDC and ${formatUsdcDisplay(ctx.eurc)} EURC.` }
    }

    case 'history': {
      if (!connected) return needWallet('read your activity')
      if (ctx.history.state === 'loading') return { text: 'Still loading your activity. Ask again in a moment.' }
      if (ctx.history.lines.length === 0) {
        return { text: ctx.history.state === 'unavailable' ? 'Transfer history is unavailable right now, and no swaps from this browser were found.' : 'No transactions found for this wallet yet.' }
      }
      const note = ctx.history.state === 'unavailable' ? ' (USDC transfer history is unavailable, so this shows swaps only)' : ''
      return { text: `Your latest activity${note}:\n${ctx.history.lines.join('\n')}` }
    }

    case 'send': {
      if (!connected) return needWallet('prepare a payment')
      if (intent.wrongToken) return { text: 'GalaxyPay sends USDC only. To get EURC, swap USDC to EURC first. EURC can be swapped back, but not sent.' }
      if (intent.amountError) return { text: intent.amountError }
      if (intent.badRecipient) return { text: `"${intent.badRecipient.slice(0, 12)}..." is not a valid wallet address (wrong length or bad checksum). Check it and try again.` }
      const parts: string[] = []
      if (intent.amount) parts.push(`${intent.amount} USDC`)
      if (intent.recipient) parts.push(`to ${intent.recipient}`)
      if (intent.note) parts.push(`with note "${intent.note}"`)
      const missing = [!intent.amount && 'an amount', !intent.recipient && 'a recipient 0x address'].filter(Boolean).join(' and ')
      const over = intent.amount && ctx.usdc !== undefined && toRaw(intent.amount) > ctx.usdc ? ` Heads up: that is more than your balance of ${formatUsdcDisplay(ctx.usdc)} USDC.` : ''
      const head = parts.length > 0 ? `I prepared a payment of ${parts.join(' ')}.` : 'I opened a blank payment.'
      const tail = missing ? ` I still need ${missing}; you can fill it in on the form.` : ' Check the details on the next screen. Nothing is sent until you confirm in your wallet.'
      return { text: `${head}${over}${tail}`, action: { kind: 'send', to: intent.recipient, amount: intent.amount, note: intent.note } }
    }

    case 'swap': {
      if (!connected) return needWallet('prepare a swap')
      if (intent.amountError) return { text: intent.amountError }
      const pair = `${intent.tokenIn} to ${intent.tokenOut}`
      const assumed = intent.assumedPair ? ` You did not name tokens, so I picked ${pair}; change it on the form if needed.` : ''
      const bal = intent.tokenIn === 'USDC' ? ctx.usdc : ctx.eurc
      const over = intent.amount && bal !== undefined && toRaw(intent.amount) > bal ? ` Heads up: that is more than your ${intent.tokenIn} balance of ${formatUsdcDisplay(bal)}.` : ''
      const head = intent.amount ? `I prepared a swap of ${intent.amount} ${pair}.` : `I opened a ${pair} swap.`
      return {
        text: `${head}${assumed}${over} A live quote with the minimum received and fees appears on the next screen. Nothing is swapped until you confirm.`,
        action: { kind: 'swap', tokenIn: intent.tokenIn, tokenOut: intent.tokenOut, amount: intent.amount },
      }
    }
  }
}
