import type { Trip } from "@/lib/use-live-route";

/** Distance and time left to the chosen business, with a shortcut to Google Maps navigation. */
export function RouteCard({
  trip,
  from,
  className,
  onClose,
}: {
  trip: Trip;
  from: string;
  className: string;
  onClose: () => void;
}) {
  const { destination, meters, seconds, status } = trip;
  const distance = meters < 1000 ? `${Math.round(meters / 10) * 10} m` : `${(meters / 1000).toFixed(1)} km`;

  return (
    <div
      className={`absolute left-1/2 -translate-x-1/2 z-20 w-max max-w-[calc(100%-8.5rem)] sm:max-w-xs p-4 rounded-xl bg-slate-900/95 backdrop-blur-md border border-blue-500/40 shadow-2xl space-y-2 text-white ${className}`}
    >
      <div className="flex items-center justify-between gap-3">
        <span className="text-xs font-bold text-blue-400">
          🚗 Distance &amp; Time
          {status === "live" && <span className="ml-1.5 text-emerald-400">● Live</span>}
        </span>
        <button onClick={onClose} aria-label="Close route" className="text-slate-400 hover:text-slate-200 text-xs p-1">
          ✕
        </button>
      </div>
      {status === "arrived" ? (
        <p className="text-base font-bold text-emerald-400">✅ You have arrived</p>
      ) : (
        <div>
          <span className="text-2xl font-black text-slate-100 font-mono">{distance}</span>{" "}
          <span className="text-xs text-slate-400 font-medium">
            {status === "rerouting" ? "Finding new route…" : `(~${Math.max(1, Math.round(seconds / 60))} mins)`}
          </span>
        </div>
      )}
      <p className="text-[11px] text-slate-400">
        {from} → {destination.name}
      </p>
      <a
        href={`https://www.google.com/maps/dir/?api=1&destination=${destination.lat},${destination.lng}&travelmode=driving`}
        target="_blank"
        rel="noopener noreferrer"
        className="block text-center px-3 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-xs font-bold"
      >
        Open in Google Maps
      </a>
    </div>
  );
}
