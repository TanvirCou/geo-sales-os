"use client";

import { useState } from "react";
import { CheckCircle2, Check, Copy, X } from "lucide-react";
import { useToast } from "@/components/ui/Toast";

export interface MemberLoginDetails {
  title: string;
  name: string;
  phone: string;
  pin: string;
}

/** Shown right after a PIN is set: the only time it can be shared, because only its hash is stored. */
export function MemberLoginDetailsModal({
  details,
  onClose,
}: {
  details: MemberLoginDetails;
  onClose: () => void;
}) {
  const toast = useToast();
  const [isCopied, setIsCopied] = useState(false);
  const isLocalSite = ["localhost", "127.0.0.1"].includes(window.location.hostname);

  const rows = [
    { label: "Website", value: `${window.location.origin}/login` },
    { label: "Mobile Number", value: details.phone },
    { label: "PIN", value: details.pin },
  ];

  const handleCopy = async () => {
    const message = [
      "GeoSales OS Login",
      `Name: ${details.name}`,
      ...rows.map((row) => `${row.label}: ${row.value}`),
    ].join("\n");
    try {
      await navigator.clipboard.writeText(message);
      setIsCopied(true);
      toast.success("Login details copied!");
    } catch {
      toast.error("Could not copy. Please select the text and copy it.");
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/60 backdrop-blur-sm animate-fade-in">
      <div
        role="dialog"
        aria-modal="true"
        aria-label={details.title}
        className="w-full max-w-md max-h-full overflow-y-auto bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 sm:p-6 shadow-2xl space-y-4 text-slate-900 dark:text-slate-100"
      >
        <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
          <h3 className="text-base sm:text-lg font-bold flex items-center gap-2">
            <CheckCircle2 className="w-5 h-5 text-emerald-500" />
            <span>{details.title}</span>
          </h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="p-1 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300">
          Copy these login details and send them to <strong>{details.name}</strong>.
        </p>

        <dl className="rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 divide-y divide-slate-200 dark:divide-slate-700">
          {rows.map((row) => (
            <div key={row.label} className="px-3.5 py-2.5">
              <dt className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">{row.label}</dt>
              <dd className="text-sm font-semibold font-mono break-all select-all">{row.value}</dd>
            </div>
          ))}
        </dl>

        {isLocalSite && (
          <p className="text-xs text-rose-600 dark:text-rose-400">
            This website address only works on this computer. Do this on the live site to get a link you can share.
          </p>
        )}
        <p className="text-xs text-amber-700 dark:text-amber-400">
          The PIN cannot be shown again after you close this. If it is lost, use Reset PIN.
        </p>

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={onClose}
            className="w-full px-4 py-2.5 border border-slate-200 dark:border-slate-700 rounded-xl text-xs sm:text-sm font-semibold hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            Done
          </button>
          <button
            type="button"
            onClick={handleCopy}
            className="w-full flex items-center justify-center gap-2 px-4 py-2.5 bg-blue-600 hover:bg-blue-500 text-white rounded-xl text-xs sm:text-sm font-semibold shadow-sm transition-all cursor-pointer active:scale-95"
          >
            {isCopied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
            <span>{isCopied ? "Copied" : "Copy Login Details"}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
