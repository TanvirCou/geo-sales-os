import { useId } from "react";

/** The GeoSales OS logo: a map pin holding a rising sales chart. Same artwork as src/app/icon.svg. */
export function LogoMark({ className }: { className?: string }) {
  // Unique per copy: a gradient defined in a hidden copy would not paint in the visible one
  const gradientId = useId();
  return (
    <svg viewBox="0 0 512 512" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={gradientId} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#3b82f6" />
          <stop offset="1" stopColor="#1e40af" />
        </linearGradient>
      </defs>
      <rect width="512" height="512" rx="112" fill={`url(#${gradientId})`} />
      <path d="M149.9 296.5A132 132 0 1 1 362.1 296.5L267.9 423.9Q256 440 244.1 423.9Z" fill="#fff" />
      <rect x="187" y="224" width="36" height="56" rx="9" fill="#60a5fa" />
      <rect x="238" y="188" width="36" height="92" rx="9" fill="#2563eb" />
      <rect x="289" y="152" width="36" height="128" rx="9" fill="#10b981" />
    </svg>
  );
}
