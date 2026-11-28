import { useEffect, type ReactNode } from 'react'
import { AnimatePresence, motion, useDragControls } from 'framer-motion'
import { X } from 'lucide-react'

interface SheetProps {
  open: boolean
  title: string
  onClose: () => void
  /** Blocks closing while the wallet prompt owns the flow. */
  locked?: boolean
  children: ReactNode
}

/** Bottom sheet on mobile (drag the handle down to dismiss), centered dialog on larger screens. */
export function Sheet({ open, title, onClose, locked = false, children }: SheetProps) {
  const controls = useDragControls()

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !locked) onClose()
    }
    window.addEventListener('keydown', onKey)
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      window.removeEventListener('keydown', onKey)
      document.body.style.overflow = prev
    }
  }, [open, locked, onClose])

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-6"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={() => !locked && onClose()}
        >
          <div className="absolute inset-0 bg-[#02041a]/60 backdrop-blur-sm" />
          <motion.section
            role="dialog"
            aria-modal="true"
            aria-label={title}
            className="card relative max-h-[92dvh] w-full max-w-md overflow-y-auto rounded-b-none sm:rounded-b-3xl"
            style={{ background: 'var(--bg)', backdropFilter: 'none', paddingBottom: 'env(safe-area-inset-bottom)' }}
            initial={{ y: 40, opacity: 0, scale: 0.98 }}
            animate={{ y: 0, opacity: 1, scale: 1 }}
            exit={{ y: 40, opacity: 0, scale: 0.98 }}
            transition={{ type: 'spring', stiffness: 380, damping: 34 }}
            drag={locked ? false : 'y'}
            dragListener={false}
            dragControls={controls}
            dragConstraints={{ top: 0, bottom: 0 }}
            dragElastic={{ top: 0, bottom: 0.5 }}
            onDragEnd={(_, info) => {
              if (!locked && (info.offset.y > 120 || info.velocity.y > 600)) onClose()
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="h-1" style={{ background: 'var(--grad)' }} />
            <div
              className="flex cursor-grab touch-none justify-center pb-1 pt-2.5 sm:hidden"
              onPointerDown={(e) => controls.start(e)}
              aria-hidden="true"
            >
              <span className="h-1 w-10 rounded-full" style={{ background: 'var(--border)' }} />
            </div>
            <header className="flex items-center justify-between px-5 pb-1 pt-1 sm:pt-4">
              <h2 className="display text-xl font-bold" style={{ color: 'var(--ink)' }}>
                {title}
              </h2>
              <button
                type="button"
                aria-label="Close"
                disabled={locked}
                onClick={onClose}
                className="flex size-11 items-center justify-center rounded-xl transition-colors hover:bg-[var(--surface-2)] disabled:opacity-40"
                style={{ color: 'var(--muted)' }}
              >
                <X className="size-5" />
              </button>
            </header>
            <div className="px-5 pb-6 pt-2">{children}</div>
          </motion.section>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
