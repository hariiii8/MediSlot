import type { ReactElement } from 'react';

interface BrandMarkProps {
  readonly size?: number;
}

/**
 * MediSlot dual-arch monogram with integrated medical cross,
 * matching the official brand identity guidelines.
 */
export function BrandMark({ size = 36 }: BrandMarkProps): ReactElement {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-label="MediSlot logo"
    >
      <path
        d="M12 48V28C12 18.0589 20.0589 10 30 10C34.2 10 38.05 11.44 41.1 13.86"
        stroke="#D8A743"
        strokeWidth="10"
        strokeLinecap="round"
      />
      <path
        d="M52 48V28C52 18.0589 43.9411 10 34 10C29.8 10 25.95 11.44 22.9 13.86"
        stroke="#E47A4E"
        strokeWidth="10"
        strokeLinecap="round"
      />
      <path d="M32 33V45M26 39H38" stroke="#E47A4E" strokeWidth="4.5" strokeLinecap="round" />
    </svg>
  );
}
