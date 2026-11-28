import { formatUnits, parseUnits } from 'viem'
import type { SwapEstimate } from '@circle-fin/app-kit'
import { toRaw, trimAmount } from '@/lib/swapTokens'

export interface QuoteView {
  outText: string
  minText: string
  /** Units of output per 1 unit of input, e.g. "0.914461". */
  rateText: string
  /** Network (gas) fee, always paid in USDC on Arc. */
  gasText: string
  gasKnown: boolean
  /** Gas fee in 18-decimal native units, for balance checks. */
  gasNative: bigint
  otherFees: { label: string; text: string }[]
  provider?: string
}

/** Turns an App Kit estimate into display strings. Every number comes from the quote. */
export function viewQuote(est: SwapEstimate, amountRaw: bigint): QuoteView {
  const outRaw = toRaw(est.estimatedOutput.amount)
  const rate = amountRaw > 0n ? (outRaw * 1_000_000n) / amountRaw : 0n

  let gasText = 'Unavailable'
  let gasKnown = false
  let gasNative = 0n
  const otherFees: QuoteView['otherFees'] = []
  for (const fee of est.fees ?? []) {
    if (fee.amount === null) {
      if (fee.type === 'gas') continue
      otherFees.push({ label: feeLabel(fee.type), text: 'Unavailable' })
      continue
    }
    if (fee.type === 'gas') {
      try {
        gasNative = parseUnits(fee.amount, 18)
        gasKnown = true
        gasText = `~ ${trimAmount(fee.amount)} ${fee.token}`
      } catch {
        gasText = 'Unavailable'
      }
    } else {
      otherFees.push({ label: feeLabel(fee.type), text: `${trimAmount(fee.amount)} ${fee.token}` })
    }
  }

  return {
    outText: trimAmount(est.estimatedOutput.amount),
    minText: trimAmount(est.stopLimit.amount),
    rateText: trimAmount(formatUnits(rate, 6)),
    gasText,
    gasKnown,
    gasNative,
    otherFees,
    provider: est.route?.provider,
  }
}

const feeLabel = (type: string) => (type === 'provider' ? 'Swap fee' : `${type.charAt(0).toUpperCase()}${type.slice(1)} fee`)

export const providerName = (provider?: string) => (provider === 'lifi' ? 'LI.FI' : provider === 'circle' ? 'Circle' : (provider ?? 'swap provider'))
