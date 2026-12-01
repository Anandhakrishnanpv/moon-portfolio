/**
 * The mission emblem (an original design, in the tradition of mission patches): a ring, a crescent Moon with a
 * rover's track across it, a star, and the initials. Drawn in the current colour, the accent for the star.
 */
export function Emblem({ className = 'emblem' }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 64 64" aria-hidden="true">
      <circle cx="32" cy="32" r="30" fill="none" stroke="currentColor" strokeWidth="1.6" />
      <circle cx="32" cy="32" r="25.5" fill="none" stroke="currentColor" strokeOpacity="0.35" strokeWidth="0.8" />
      <path d="M38 14a18 18 0 1 0 0 36a14 14 0 1 1 0-36z" fill="currentColor" fillOpacity="0.9" />
      <path d="M18 41c6-3 12-3 18 0" fill="none" stroke="#0a0b10" strokeWidth="1.4" strokeDasharray="1.6 1.6" />
      <path d="M47 18l1.4 3 3.1 0.4-2.3 2.1 0.6 3.1-2.8-1.6-2.8 1.6 0.6-3.1-2.3-2.1 3.1-0.4z" fill="var(--accent, #d8b87a)" />
      <text x="46" y="45" fontFamily="'Geist Mono Variable', monospace" fontSize="7.5" letterSpacing="0.6" fill="currentColor">
        AP
      </text>
    </svg>
  )
}
