"use client";

import { useSyncExternalStore } from "react";
import { Download } from "lucide-react";

interface InstallPromptEvent extends Event {
  prompt: () => Promise<{ outcome: "accepted" | "dismissed" }>;
}

declare global {
  interface Window {
    /** Chrome's install event, saved by the script in the root layout because it can fire before React starts. */
    __installPrompt?: InstallPromptEvent | null;
  }
}

type InstallState = "prompt" | "ios" | "none";

function subscribe(onChange: () => void) {
  window.addEventListener("installpromptchange", onChange);
  return () => window.removeEventListener("installpromptchange", onChange);
}

function getState(): InstallState {
  if (window.matchMedia("(display-mode: standalone)").matches) return "none";
  if (window.__installPrompt) return "prompt";
  // iPhones have no install event; the user adds the app from the Share menu
  return /iPhone|iPad|iPod/.test(navigator.userAgent) ? "ios" : "none";
}

/** Shown only where the app can be installed and is not already running as an app. */
export function InstallAppButton() {
  const state = useSyncExternalStore(subscribe, getState, () => "none" as const);
  if (state === "none") return null;

  if (state === "ios") {
    return (
      <p className="p-3 rounded-xl bg-blue-50 dark:bg-blue-500/10 border border-blue-200 dark:border-blue-500/20 text-xs text-blue-700 dark:text-blue-300">
        To install the app, tap <strong>Share</strong>, then <strong>Add to Home Screen</strong>.
      </p>
    );
  }

  const install = async () => {
    const event = window.__installPrompt;
    if (!event) return;
    // The browser allows each event to be used once and sends a new one if it can ask again
    window.__installPrompt = null;
    await event.prompt().catch(() => undefined);
    window.dispatchEvent(new Event("installpromptchange"));
  };

  return (
    <button
      onClick={install}
      className="w-full flex items-center justify-center gap-2 p-3 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold transition-all active:scale-98 cursor-pointer"
    >
      <Download className="w-4 h-4" />
      <span>Install App</span>
    </button>
  );
}
