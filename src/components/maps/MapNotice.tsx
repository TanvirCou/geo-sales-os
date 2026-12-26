"use client";

import { useEffect } from "react";
import { X } from "lucide-react";

/** Result of a scan or an action. On phones it floats over the map, so it leaves by itself. */
export function MapNotice({ message, onClose }: { message: string | null; onClose: () => void }) {
  useEffect(() => {
    if (!message || !window.matchMedia("(max-width: 1023px)").matches) return;
    const timer = setTimeout(onClose, message.startsWith("✅") ? 5000 : 10000);
    return () => clearTimeout(timer);
  }, [message]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!message) return null;
  return (
    <div
      role="status"
      className="flex items-center justify-between gap-2 p-3.5 rounded-xl bg-blue-50 dark:bg-blue-950 lg:dark:bg-blue-500/10 border border-blue-200 dark:border-blue-500/20 text-xs text-blue-900 dark:text-blue-200 font-medium max-lg:fixed max-lg:inset-x-3 max-lg:top-[calc(7.25rem+env(safe-area-inset-top))] max-lg:z-15 max-lg:py-2 max-lg:shadow-lg"
    >
      <span>{message}</span>
      <button
        type="button"
        onClick={onClose}
        aria-label="Close message"
        className="p-1.5 -m-1 shrink-0 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
      >
        <X className="w-4 h-4" />
      </button>
    </div>
  );
}
