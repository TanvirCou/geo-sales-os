"use client";

import { useRef, useState, type ReactNode } from "react";
import { ArrowLeft, Check, ChevronRight, Clock, Loader2, MapPin, Search, SlidersHorizontal, Tag, X } from "lucide-react";
import type { FilterProps, MapFiltersState, UnifiedMapPoint } from "./BusinessMapFilters";
import { MapSearchResult } from "./MapSearchResult";
import { clearRecentSearches, getRecentSearches } from "@/lib/recent-map-searches";

interface MobileMapSearchProps extends Pick<FilterProps, "filters" | "onChange" | "categories" | "districts" | "stats"> {
  suggestions: UnifiedMapPoint[];
  isSearchingLive: boolean;
  onSelect: (pt: UnifiedMapPoint) => void;
  onSelectRecent: (pt: UnifiedMapPoint) => void;
  onClear: () => void;
  onReset: () => void;
}

const iconButton =
  "w-10 h-10 shrink-0 rounded-full flex items-center justify-center text-slate-600 dark:text-slate-300 active:bg-slate-100 dark:active:bg-slate-800";
/** A full-width row that opens its list of options; it turns blue while it is narrowing the map. */
function FilterField({
  icon,
  label,
  text,
  isActive,
  onOpen,
}: {
  icon: ReactNode;
  label: string;
  text: string;
  isActive: boolean;
  onOpen: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onOpen}
      className={`w-full flex items-center gap-3 h-15 px-3 rounded-2xl border text-left ${
        isActive
          ? "bg-blue-50 dark:bg-blue-500/10 border-blue-300 dark:border-blue-500/40"
          : "bg-slate-50 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700"
      }`}
    >
      <span
        className={`w-9 h-9 shrink-0 rounded-xl flex items-center justify-center ${
          isActive
            ? "bg-blue-600 text-white"
            : "bg-white dark:bg-slate-700 text-slate-500 dark:text-slate-300 shadow-sm"
        }`}
      >
        {icon}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-[11px] font-medium text-slate-500 dark:text-slate-400">{label}</span>
        <span className="block truncate text-sm font-semibold text-slate-900 dark:text-slate-100">{text}</span>
      </span>
      <ChevronRight className="w-5 h-5 shrink-0 text-slate-400" />
    </button>
  );
}

/** The options of one filter, shown in place of the filter rows. */
function OptionList({
  title,
  allLabel,
  value,
  options,
  onBack,
  onPick,
}: {
  title: string;
  allLabel: string;
  value: string;
  options: string[];
  onBack: () => void;
  onPick: (value: string) => void;
}) {
  const [search, setSearch] = useState("");
  const wanted = search.trim().toLowerCase();
  const shown = options.filter((option) => option.toLowerCase().includes(wanted));
  const rows = wanted ? shown : ["ALL", ...shown];

  return (
    <>
      <div className="shrink-0 flex items-center gap-1 px-2 pt-2 pb-1">
        <button type="button" onClick={onBack} aria-label="Back to filters" className={iconButton}>
          <ArrowLeft className="w-5 h-5" />
        </button>
        <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">{title}</h2>
      </div>
      {options.length > 8 && (
        <div className="shrink-0 relative mx-4 mb-2">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            autoComplete="off"
            aria-label={`Search ${title}`}
            placeholder="Search"
            className="w-full h-11 pl-9 pr-3 rounded-xl text-base bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-slate-100 placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500/40"
          />
        </div>
      )}
      <div className="min-h-0 overflow-y-auto overscroll-contain px-2 pb-2">
        {rows.map((option) => {
          const isChosen = option === value;
          return (
            <button
              key={option}
              type="button"
              aria-pressed={isChosen}
              onClick={() => onPick(option)}
              className={`w-full min-h-11 px-3 py-2 flex items-center justify-between gap-2 rounded-xl text-left text-sm ${
                isChosen
                  ? "bg-blue-50 dark:bg-blue-500/10 font-semibold text-blue-700 dark:text-blue-400"
                  : "text-slate-700 dark:text-slate-200 active:bg-slate-100 dark:active:bg-slate-800"
              }`}
            >
              {option === "ALL" ? allLabel : option}
              {isChosen && <Check className="w-5 h-5 shrink-0" />}
            </button>
          );
        })}
        {rows.length === 0 && (
          <p className="py-6 text-center text-sm text-slate-500 dark:text-slate-400">Nothing found</p>
        )}
      </div>
    </>
  );
}

/** Phone and tablet version of the map filters: a search bar and chips floating over a full-screen map. */
export function MobileMapSearch({
  filters,
  onChange,
  categories,
  districts,
  stats,
  suggestions,
  isSearchingLive,
  onSelect,
  onSelectRecent,
  onClear,
  onReset,
}: MobileMapSearchProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [isSearching, setIsSearching] = useState(false);
  const [isFilterOpen, setIsFilterOpen] = useState(false);
  const [openList, setOpenList] = useState<"category" | "district" | null>(null);
  const [recent, setRecent] = useState<UnifiedMapPoint[]>([]);

  const query = filters.q.trim();
  const activeFilters = Number(filters.category !== "ALL") + Number(filters.district !== "ALL");

  const closeFilters = () => {
    setIsFilterOpen(false);
    setOpenList(null);
  };
  const openSearch = () => {
    setRecent(getRecentSearches());
    closeFilters();
    setIsSearching(true);
  };
  const closeSearch = () => {
    setIsSearching(false);
    inputRef.current?.blur();
  };
  const pick = (select: (pt: UnifiedMapPoint) => void, pt: UnifiedMapPoint) => {
    closeSearch();
    select(pt);
  };

  const chips: { value: MapFiltersState["orderColor"]; label: string; dot: string; count: number }[] = [
    { value: "GREEN", label: "Clients", dot: "bg-emerald-500", count: stats.green },
    { value: "YELLOW", label: "Pending", dot: "bg-yellow-400", count: stats.yellow },
    { value: "RED", label: "Leads", dot: "bg-rose-500", count: stats.red },
    { value: "GRAY", label: "Archived", dot: "bg-slate-500", count: stats.gray },
  ];

  return (
    <div className="lg:hidden">
      {isFilterOpen && (
        <div className="fixed inset-0 z-20" onClick={closeFilters} aria-hidden="true" />
      )}

      <div
        className={
          isSearching
            ? "fixed inset-0 z-50 flex flex-col bg-slate-100 dark:bg-slate-950"
            : "fixed inset-x-0 top-0 z-20 pointer-events-none"
        }
        onKeyDown={(e) => {
          if (e.key === "Escape") {
            closeSearch();
            closeFilters();
          }
        }}
      >
        <form
          role="search"
          className="px-3 pt-[calc(0.75rem+env(safe-area-inset-top))]"
          onSubmit={(e) => {
            e.preventDefault();
            if (suggestions[0]) pick(onSelect, suggestions[0]);
          }}
        >
          <div className="pointer-events-auto h-12 px-1 flex items-center rounded-full bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border border-slate-200 dark:border-slate-700 shadow-lg">
            {isSearching ? (
              <button type="button" onClick={closeSearch} aria-label="Back to map" className={iconButton}>
                <ArrowLeft className="w-5 h-5" />
              </button>
            ) : (
              <span className="w-10 shrink-0 flex justify-center text-slate-400">
                <Search className="w-5 h-5" />
              </span>
            )}
            {/* 16px text stops iPhones from zooming in on focus */}
            <input
              ref={inputRef}
              type="text"
              enterKeyHint="search"
              autoComplete="off"
              aria-label="Search the map"
              placeholder="Search name, phone or area"
              value={filters.q}
              onFocus={openSearch}
              onChange={(e) => onChange({ ...filters, q: e.target.value })}
              className="flex-1 min-w-0 h-full bg-transparent text-base text-slate-900 dark:text-slate-100 placeholder-slate-500 dark:placeholder-slate-400 focus:outline-none"
            />
            {filters.q && (
              <button type="button" onClick={onClear} aria-label="Clear search" className={iconButton}>
                <X className="w-5 h-5" />
              </button>
            )}
            {!isSearching && (
              <button
                type="button"
                onClick={() => (isFilterOpen ? closeFilters() : setIsFilterOpen(true))}
                aria-label="Filters"
                aria-expanded={isFilterOpen}
                className={`relative ${iconButton} ${
                  isFilterOpen || activeFilters ? "bg-blue-50 dark:bg-blue-500/15 text-blue-600 dark:text-blue-400" : ""
                }`}
              >
                <SlidersHorizontal className="w-5 h-5" />
                {activeFilters > 0 && (
                  <span className="absolute top-0 right-0 min-w-4 h-4 px-1 rounded-full bg-blue-600 text-white text-[10px] font-bold leading-4">
                    {activeFilters}
                  </span>
                )}
              </button>
            )}
          </div>
        </form>

        {!isSearching && (
          <div
            data-map-top-bar
            className="pointer-events-auto flex gap-2 px-3 py-2 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          >
            {chips.map((chip) => {
              const isActive = filters.orderColor === chip.value;
              if (chip.value === "GRAY" && !chip.count && !isActive) return null;
              return (
                <button
                  key={chip.value}
                  type="button"
                  aria-pressed={isActive}
                  onClick={() => onChange({ ...filters, orderColor: isActive ? "ALL" : chip.value })}
                  className={`h-9 px-3 shrink-0 rounded-full border shadow-md text-xs font-semibold flex items-center gap-1.5 ${
                    isActive
                      ? "bg-blue-600 border-blue-600 text-white"
                      : "bg-white/95 dark:bg-slate-900/95 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200"
                  }`}
                >
                  <span className={`w-2.5 h-2.5 rounded-full ${chip.dot}`} />
                  {chip.label}
                  {/* The other counts are 0 while one kind of pin is chosen, so leave them out */}
                  {(isActive || filters.orderColor === "ALL") && <span className="tabular-nums">{chip.count}</span>}
                </button>
              );
            })}
          </div>
        )}

        {!isSearching && isFilterOpen && (
          <div
            role="dialog"
            aria-label="Filters"
            className="pointer-events-auto mx-3 flex flex-col max-h-[calc(100dvh-var(--mobile-nav-height)-7.75rem-env(safe-area-inset-top))] rounded-3xl overflow-hidden bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-700 shadow-2xl"
          >
            {openList === "category" ? (
              <OptionList
                title="Category"
                allLabel="All categories"
                value={filters.category}
                options={categories}
                onBack={() => setOpenList(null)}
                onPick={(category) => {
                  onChange({ ...filters, category });
                  setOpenList(null);
                }}
              />
            ) : openList === "district" ? (
              <OptionList
                title="District"
                allLabel="All districts"
                value={filters.district}
                options={districts}
                onBack={() => setOpenList(null)}
                onPick={(district) => {
                  onChange({ ...filters, district, area: "ALL" });
                  setOpenList(null);
                }}
              />
            ) : (
              <>
                <div className="flex items-center justify-between pl-5 pr-2 pt-2">
                  <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">Filters</h2>
                  <button type="button" onClick={closeFilters} aria-label="Close filters" className={iconButton}>
                    <X className="w-5 h-5" />
                  </button>
                </div>
                <div className="px-4 pt-1 pb-4 space-y-2.5">
                  <FilterField
                    icon={<Tag className="w-5 h-5" />}
                    label="Category"
                    text={filters.category === "ALL" ? "All categories" : filters.category}
                    isActive={filters.category !== "ALL"}
                    onOpen={() => setOpenList("category")}
                  />
                  <FilterField
                    icon={<MapPin className="w-5 h-5" />}
                    label="District"
                    text={filters.district === "ALL" ? "All districts" : filters.district}
                    isActive={filters.district !== "ALL"}
                    onOpen={() => setOpenList("district")}
                  />
                </div>
                <div className="flex items-center gap-2 px-4 py-3 border-t border-slate-100 dark:border-slate-800 text-sm font-semibold">
                  <button
                    type="button"
                    onClick={onReset}
                    disabled={!activeFilters && filters.orderColor === "ALL" && !filters.q}
                    className="h-11 px-4 rounded-full text-blue-600 dark:text-blue-400 active:bg-blue-50 dark:active:bg-blue-500/10 disabled:text-slate-400 dark:disabled:text-slate-600"
                  >
                    Clear all
                  </button>
                  <button
                    type="button"
                    onClick={closeFilters}
                    className="h-11 flex-1 rounded-full bg-blue-600 active:bg-blue-700 text-white"
                  >
                    Show {stats.total.toLocaleString("en-US")} {stats.total === 1 ? "pin" : "pins"}
                  </button>
                </div>
              </>
            )}
          </div>
        )}

        {isSearching && (
          <div className="flex-1 min-h-0 overflow-y-auto px-3 pt-2 pb-[calc(1rem+env(safe-area-inset-bottom))]">
            {!query ? (
              recent.length > 0 ? (
                <>
                  <div className="flex items-center justify-between px-2 text-xs font-semibold text-slate-500 dark:text-slate-400">
                    Recent
                    <button
                      type="button"
                      onClick={() => {
                        clearRecentSearches();
                        setRecent([]);
                      }}
                      className="p-2 -mr-2 text-blue-600 dark:text-blue-400"
                    >
                      Clear
                    </button>
                  </div>
                  <div className="rounded-2xl overflow-hidden bg-white dark:bg-slate-900 divide-y divide-slate-100 dark:divide-slate-800">
                    {recent.map((pt) => (
                      <button
                        key={pt.id}
                        type="button"
                        onClick={() => pick(onSelectRecent, pt)}
                        className="w-full px-3.5 py-3 flex items-center gap-3 text-left"
                      >
                        <Clock className="w-5 h-5 shrink-0 text-slate-400" />
                        <span className="min-w-0">
                          <span className="block truncate text-sm font-medium text-slate-900 dark:text-slate-100">
                            {pt.name}
                          </span>
                          <span className="block truncate text-xs text-slate-500 dark:text-slate-400">{pt.address}</span>
                        </span>
                      </button>
                    ))}
                  </div>
                </>
              ) : (
                <p className="py-10 text-center text-sm text-slate-500 dark:text-slate-400">
                  Type a shop name, phone number or area
                </p>
              )
            ) : (
              <>
                {suggestions.length > 0 && (
                  <div className="rounded-2xl overflow-hidden bg-white dark:bg-slate-900 divide-y divide-slate-100 dark:divide-slate-800">
                    {suggestions.map((pt) => (
                      <MapSearchResult key={pt.id} pt={pt} onSelect={() => pick(onSelect, pt)} />
                    ))}
                  </div>
                )}
                <div className="py-4 text-center text-sm text-slate-500 dark:text-slate-400">
                  {isSearchingLive ? (
                    <p className="flex items-center justify-center gap-2">
                      <Loader2 className="w-4 h-4 animate-spin" /> Searching all of Bangladesh…
                    </p>
                  ) : (
                    suggestions.length === 0 && <p>Nothing found for “{query}”</p>
                  )}
                  {suggestions.length === 0 && (activeFilters > 0 || filters.orderColor !== "ALL") && (
                    <button
                      type="button"
                      onClick={() => onChange({ ...filters, category: "ALL", district: "ALL", area: "ALL", orderColor: "ALL" })}
                      className="mt-1 p-2 font-semibold text-blue-600 dark:text-blue-400"
                    >
                      Remove filters and search again
                    </button>
                  )}
                </div>
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
