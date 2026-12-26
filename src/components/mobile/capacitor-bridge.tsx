"use client";

import { useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { WifiOff, RefreshCw } from "lucide-react";
import {
  isCapacitorNative,
  shouldExitAppOnBack,
} from "@/lib/mobile/capacitor";

export function CapacitorBridge() {
  const t = useTranslations("mobile");
  const pathname = usePathname();
  const router = useRouter();
  const [isOffline, setIsOffline] = useState(false);

  useEffect(() => {
    const handleOnline = () => setIsOffline(false);
    const handleOffline = () => setIsOffline(true);

    if (typeof navigator !== "undefined" && !navigator.onLine) {
      queueMicrotask(() => setIsOffline(true));
    }

    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);

    let cleanupNetwork: (() => void) | undefined;

    if (isCapacitorNative()) {
      void (async () => {
        try {
          const [{ StatusBar, Style }, { SplashScreen }, { Network }] =
            await Promise.all([
              import("@capacitor/status-bar"),
              import("@capacitor/splash-screen"),
              import("@capacitor/network"),
            ]);

          await StatusBar.setOverlaysWebView({ overlay: false }).catch(
            () => undefined
          );
          await StatusBar.setBackgroundColor({ color: "#0f172a" }).catch(
            () => undefined
          );
          await StatusBar.setStyle({ style: Style.Light }).catch(
            () => undefined
          );
          await SplashScreen.hide().catch(() => undefined);

          const status = await Network.getStatus();
          setIsOffline(!status.connected);

          const handle = await Network.addListener(
            "networkStatusChange",
            (nextStatus) => {
              setIsOffline(!nextStatus.connected);
            }
          );
          cleanupNetwork = () => {
            void handle.remove();
          };
        } catch {
          // Ignore plugin initialization errors outside native runtime
        }
      })();
    }

    return () => {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
      cleanupNetwork?.();
    };
  }, []);

  useEffect(() => {
    if (!isCapacitorNative()) {
      return;
    }

    let cleanupBackButton: (() => void) | undefined;

    void (async () => {
      try {
        const { App } = await import("@capacitor/app");
        const handle = await App.addListener("backButton", ({ canGoBack }) => {
          if (shouldExitAppOnBack(pathname, canGoBack)) {
            void App.exitApp();
            return;
          }
          router.back();
        });
        cleanupBackButton = () => {
          void handle.remove();
        };
      } catch {
        // Ignore outside native runtime
      }
    })();

    return () => {
      cleanupBackButton?.();
    };
  }, [pathname, router]);

  if (!isOffline) {
    return null;
  }

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed inset-x-0 bottom-0 z-50 border-t border-amber-300 bg-amber-50 px-4 py-3 text-amber-950 shadow-lg"
    >
      <div className="mx-auto flex max-w-4xl items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 text-sm">
          <WifiOff className="h-4 w-4 shrink-0 text-amber-700" />
          <div>
            <p className="font-semibold leading-tight">
              {t("offlineBannerTitle")}
            </p>
            <p className="text-xs text-amber-800">
              {t("offlineBannerMessage")}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => window.location.reload()}
          className="inline-flex shrink-0 items-center gap-1.5 rounded-md bg-amber-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-amber-800"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          {t("retry")}
        </button>
      </div>
    </div>
  );
}
