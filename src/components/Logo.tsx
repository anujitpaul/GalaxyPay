import { useId } from 'react'

export function LogoMark({ size = 36 }: { size?: number }) {
  const id = useId()
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" fill="none" aria-hidden="true">
      <defs>
        <linearGradient id={`${id}-bg`} x1="0" y1="0" x2="40" y2="40" gradientUnits="userSpaceOnUse">
          <stop stopColor="#7a4dff" />
          <stop offset="0.55" stopColor="#4a4df0" />
          <stop offset="1" stopColor="#2f8bff" />
        </linearGradient>
      </defs>
      <rect width="40" height="40" rx="12" fill={`url(#${id}-bg)`} />
      <ellipse cx="20" cy="20" rx="14" ry="5.4" transform="rotate(-24 20 20)" stroke="white" strokeOpacity="0.85" strokeWidth="1.6" />
      <circle cx="20" cy="20" r="6" fill="white" />
      <circle cx="31.6" cy="13.8" r="2" fill="white" />
      <circle cx="9" cy="28.5" r="1.1" fill="white" fillOpacity="0.8" />
    </svg>
  )
}

export function Logo() {
  return (
    <div className="flex items-center gap-2.5">
      <LogoMark />
      <span className="display text-xl font-bold" style={{ color: 'var(--ink)' }}>
        Galaxy<span style={{ background: 'var(--grad)', WebkitBackgroundClip: 'text', backgroundClip: 'text', color: 'transparent' }}>Pay</span>
      </span>
    </div>
  )
}
