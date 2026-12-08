import { cn } from '@/lib/utils';

/**
 * The Agreg mark: a geometric lowercase "a" in the text color, with a dot in
 * the progress red. Decorative: put the accessible name on the parent.
 */
export function AgregMark({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 32 32"
      aria-hidden="true"
      className={cn('size-6 shrink-0', className)}
    >
      <g fill="none" stroke="currentColor" strokeWidth="4.5">
        <circle cx="12" cy="16" r="8" />
        <path d="M20 6v20.5" />
      </g>
      <circle cx="27" cy="24" r="2.75" className="fill-progress" />
    </svg>
  );
}
