import { MapPin } from "lucide-react";
import type { UnifiedMapPoint } from "./BusinessMapFilters";

function cleanLocation(
  address: string | null | undefined,
  area: string | null | undefined,
  district: string | null | undefined
): string {
  let loc = (address || "").trim();

  // If there's an explicit "Address:" marker, extract what comes after it
  if (/address\s*:\s*/i.test(loc)) {
    loc = loc.replace(/^.*address\s*:\s*/i, "").trim();
  } else if (/^name\s*:\s*/i.test(loc)) {
    // If it starts with "Name: ...", remove up to the first comma or address section
    loc = loc.replace(/^name\s*:[^,]+,\s*/i, "").trim();
  }

  // Remove any trailing phone numbers
  loc = loc.replace(/,?\s*(?:phone|mobile|contact|tel)?\s*:?\s*01\d{9}.*$/i, "").trim();

  // If still empty or contains "Name:", fallback to area/district
  if (!loc || /^name\s*:/i.test(loc)) {
    if (area && district) {
      return area.toLowerCase().includes(district.toLowerCase())
        ? area
        : `${area}, ${district}`;
    }
    return area || district || "Location on record";
  }

  return loc;
}

/** One business in the search results. */
export function MapSearchResult({ pt, onSelect }: { pt: UnifiedMapPoint; onSelect: () => void }) {
  return (
    <button
      type="button"
      onClick={onSelect}
      className="w-full px-3.5 py-3 lg:py-2.5 text-left hover:bg-blue-50/70 dark:hover:bg-blue-900/20 flex items-center justify-between gap-3 transition-colors group cursor-pointer"
    >
      <div className="flex items-start gap-2.5 min-w-0 flex-1">
        <span
          className={`w-2.5 h-2.5 rounded-full mt-1.5 shrink-0 ${
            pt.markerColor === "green"
              ? "bg-emerald-500 shadow-sm shadow-emerald-500/50"
              : pt.markerColor === "yellow"
              ? "bg-yellow-400 shadow-sm shadow-yellow-400/50"
              : pt.markerColor === "gray" || pt.isArchived
              ? "bg-slate-400 shadow-sm shadow-slate-400/50"
              : "bg-rose-500 shadow-sm shadow-rose-500/50"
          }`}
        />
        <div className="min-w-0 flex-1">
          <div className="text-sm font-semibold text-slate-900 dark:text-slate-100 group-hover:text-blue-600 dark:group-hover:text-blue-400 truncate transition-colors">
            {pt.name}
          </div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate flex items-center gap-1 mt-0.5">
            <MapPin className="w-3 h-3 shrink-0 text-slate-400 group-hover:text-blue-500 transition-colors" />
            <span className="truncate">
              {cleanLocation(pt.address, pt.area, pt.district)}
            </span>
          </div>
        </div>
      </div>

      <div className="shrink-0 flex items-center gap-2">
        {pt.markerColor === "green" ? (
          <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-500/20">
            {pt.orderCount} Order{pt.orderCount !== 1 ? "s" : ""}
          </span>
        ) : pt.markerColor === "yellow" ? (
          <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-yellow-50 dark:bg-yellow-500/10 text-yellow-700 dark:text-yellow-400 border border-yellow-300 dark:border-yellow-500/20">
            {pt.pendingOrderCount} Pending
          </span>
        ) : pt.markerColor === "gray" || pt.isArchived ? (
          <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
            Archived ({pt.orderCount})
          </span>
        ) : (
          <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-rose-50 dark:bg-rose-500/10 text-rose-700 dark:text-rose-400 border border-rose-200 dark:border-rose-500/20">
            Lead
          </span>
        )}
      </div>
    </button>
  );
}
