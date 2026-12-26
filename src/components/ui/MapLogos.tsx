/** Google Maps pin, for links and labels that point to the Google map. */
export function GoogleMapLogo({ className }: { className?: string }) {
  return (
    <svg viewBox="-20 0 132.3 132.3" className={className} aria-hidden="true">
      <path fill="#1a73e8" d="M60.2 2.2C55.8.8 51 0 46.1 0 32 0 19.3 6.4 10.8 16.5l21.8 18.3L60.2 2.2z" />
      <path fill="#ea4335" d="M10.8 16.5C4.1 24.5 0 34.9 0 46.1c0 8.7 1.7 15.7 4.6 22l28-33.3-21.8-18.3z" />
      <path fill="#4285f4" d="M46.2 28.5c9.8 0 17.7 7.9 17.7 17.7 0 4.3-1.6 8.3-4.2 11.4 0 0 13.9-16.6 27.5-32.7-5.6-10.8-15.3-19-27-22.7L32.6 34.8c3.3-3.8 8.1-6.3 13.6-6.3" />
      <path fill="#fbbc04" d="M46.2 63.8c-9.8 0-17.7-7.9-17.7-17.7 0-4.3 1.5-8.3 4.1-11.3l-28 33.3c4.8 10.6 12.8 19.2 21 29.9l34.1-40.5c-3.3 3.9-8.1 6.3-13.5 6.3" />
      <path fill="#34a853" d="M59.1 109.2c15.4-24.1 33.3-35 33.3-63 0-7.7-1.9-14.9-5.2-21.3L25.6 98c2.6 3.4 5.3 7.3 7.9 11.3 9.4 14.5 6.8 23.1 12.8 23.1s3.4-8.7 12.8-23.2" />
    </svg>
  );
}

/** OpenStreetMap's map under a magnifying glass, simplified so it stays clear at icon size. */
export function OpenStreetMapLogo({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
      <path fill="#7ebc6f" d="M4 12l18-6v46L4 58z" />
      <path fill="#a9d59b" d="M22 6l19 6v46l-19-6z" />
      <path fill="#7ebc6f" d="M41 12l19-6v46l-19 6z" />
      <path fill="none" stroke="#f6c453" strokeWidth="4" d="M4 42l18-10 19 10 19-14" />
      <path stroke="#475569" strokeWidth="8" strokeLinecap="round" d="M43 43l14 14" />
      <circle cx="31" cy="30" r="16" fill="#eaf4fb" fillOpacity="0.85" stroke="#475569" strokeWidth="5" />
      <path fill="none" stroke="#5b8fd6" strokeWidth="4" strokeLinecap="round" d="M23 34c4-8 9 2 16-8" />
    </svg>
  );
}
