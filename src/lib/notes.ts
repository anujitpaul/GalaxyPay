/**
 * Optional payment notes. An ERC-20 transfer cannot carry text, so notes are kept only in
 * this browser, keyed by transaction hash. They are never sent onchain.
 */
const KEY = 'galaxypay-notes'

const read = (): Record<string, string> => {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(KEY) ?? '{}')
    return typeof parsed === 'object' && parsed !== null ? (parsed as Record<string, string>) : {}
  } catch {
    return {}
  }
}

export function saveNote(hash: string, note: string) {
  const trimmed = note.trim()
  if (!trimmed) return
  try {
    localStorage.setItem(KEY, JSON.stringify({ ...read(), [hash.toLowerCase()]: trimmed.slice(0, 120) }))
  } catch {
    // storage unavailable
  }
}

export const getNote = (hash: string): string | undefined => read()[hash.toLowerCase()]
