import { useId } from 'react';

interface ZikoEmblemProps {
  size?: number;
  className?: string;
}

export function ZikoEmblem({ size = 28, className = '' }: ZikoEmblemProps) {
  const gradId = useId();
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 28 28"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={gradId} x1="2" y1="2" x2="26" y2="26" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#1A73E8" />
          <stop offset="55%" stopColor="#4285F4" />
          <stop offset="100%" stopColor="#7C5CFF" />
        </linearGradient>
      </defs>
      <path
        d="M14 2C14.65 8.85 19.15 13.35 26 14C19.15 14.65 14.65 19.15 14 26C13.35 19.15 8.85 14.65 2 14C8.85 13.35 13.35 8.85 14 2Z"
        fill={`url(#${gradId})`}
      />
    </svg>
  );
}
