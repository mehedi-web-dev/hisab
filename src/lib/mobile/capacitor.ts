import { Capacitor } from "@capacitor/core";

export function isCapacitorNative(): boolean {
  if (typeof window === "undefined") {
    return false;
  }
  return Capacitor.isNativePlatform();
}

export function getCapacitorPlatform(): string {
  if (typeof window === "undefined") {
    return "web";
  }
  return Capacitor.getPlatform();
}

const ROOT_EXIT_ROUTES = new Set(["/", "/login", "/register", "/dashboard"]);

/**
 * Determines whether the Android hardware back button should exit the app
 * instead of navigating back in WebView history.
 */
export function shouldExitAppOnBack(pathname: string, canGoBack: boolean): boolean {
  if (!canGoBack) {
    return true;
  }

  const normalized = pathname.replace(/^\/(en|bn)(?=\/|$)/, "") || "/";
  return ROOT_EXIT_ROUTES.has(normalized);
}

export async function openExternalUrl(url: string): Promise<void> {
  if (isCapacitorNative()) {
    const { Browser } = await import("@capacitor/browser");
    await Browser.open({ url });
    return;
  }

  if (typeof window !== "undefined") {
    window.open(url, "_blank", "noopener,noreferrer");
  }
}
