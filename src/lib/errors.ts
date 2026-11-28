import { BaseError, UserRejectedRequestError } from 'viem'

export interface DescribedError {
  /** A rejection in the wallet is a user choice, not a failure. */
  rejected: boolean
  message: string
}

const hasCode = (error: unknown, code: number): boolean =>
  typeof error === 'object' && error !== null && (error as { code?: unknown }).code === code

export function describeError(error: unknown): DescribedError {
  if (!error) return { rejected: false, message: 'Something went wrong. Please try again.' }

  const root = error instanceof BaseError ? error.walk() : error
  const raw = [
    error instanceof BaseError ? error.shortMessage : '',
    error instanceof Error ? error.message : '',
    root instanceof Error ? root.message : '',
  ]
    .join(' ')
    .toLowerCase()

  const rejected =
    hasCode(error, 4001) ||
    hasCode(root, 4001) ||
    (error instanceof BaseError && !!error.walk((e) => e instanceof UserRejectedRequestError)) ||
    raw.includes('user rejected') ||
    raw.includes('user denied')

  if (rejected) return { rejected: true, message: 'Request cancelled in your wallet.' }

  if (raw.includes('provider not found') || raw.includes('providernotfound')) {
    return { rejected: false, message: 'No wallet detected. Install MetaMask, then reload this page.' }
  }
  if (hasCode(root, -32002) || raw.includes('already pending')) {
    return { rejected: false, message: 'A request is already open in your wallet. Open MetaMask to finish it.' }
  }
  if (raw.includes('insufficient funds') || raw.includes('exceeds balance') || raw.includes('transfer amount exceeds')) {
    return { rejected: false, message: 'Insufficient balance for this amount plus the network fee.' }
  }
  if (raw.includes('chain mismatch') || raw.includes('does not match the target chain')) {
    return { rejected: false, message: 'Your wallet is on a different network. Switch networks and try again.' }
  }
  if (raw.includes('http request failed') || raw.includes('failed to fetch') || raw.includes('network') || raw.includes('timeout') || raw.includes('timed out')) {
    return { rejected: false, message: 'Network or RPC error. Check your connection and try again.' }
  }
  if (raw.includes('reverted') || raw.includes('execution reverted')) {
    const short = error instanceof BaseError ? error.shortMessage : ''
    return { rejected: false, message: short || 'The transaction was reverted by the contract.' }
  }

  const short = error instanceof BaseError ? error.shortMessage : ''
  return { rejected: false, message: short || 'Something went wrong. Please try again.' }
}
