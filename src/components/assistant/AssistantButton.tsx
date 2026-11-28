import { Sparkles } from 'lucide-react'

/** Floating assistant button. Sits above the bottom bar on phones and tablets. */
export function AssistantButton({ onClick }: { onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label="Open payment assistant"
      className="fixed right-4 z-40 inline-flex min-h-[48px] min-w-[48px] items-center justify-center gap-2 rounded-full px-3.5 text-sm font-semibold text-white transition-transform hover:scale-[1.03] active:scale-95 bottom-[calc(5.25rem+env(safe-area-inset-bottom))] sm:px-4 lg:bottom-6 lg:right-8"
      style={{ background: 'var(--grad)', boxShadow: '0 14px 34px -12px rgba(88,70,240,0.85)' }}
    >
      <Sparkles className="size-4" /> <span className="hidden sm:inline">Assistant</span>
    </button>
  )
}
