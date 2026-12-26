import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { shouldExitAppOnBack } from "@/lib/mobile/capacitor";

describe("Capacitor Android Configuration & Navigation", () => {
  it("exits on hardware back at root routes or when no history exists", () => {
    expect(shouldExitAppOnBack("/en/dashboard", true)).toBe(true);
    expect(shouldExitAppOnBack("/bn/login", true)).toBe(true);
    expect(shouldExitAppOnBack("/en/register", true)).toBe(true);
    expect(shouldExitAppOnBack("/en", true)).toBe(true);
    expect(shouldExitAppOnBack("/en/accounting/accounts", false)).toBe(true);
  });

  it("navigates back on nested routes when WebView history exists", () => {
    expect(shouldExitAppOnBack("/en/accounting/accounts", true)).toBe(false);
    expect(shouldExitAppOnBack("/bn/contacts/customers", true)).toBe(false);
    expect(shouldExitAppOnBack("/en/accounting/reports/balance-sheet", true)).toBe(
      false
    );
  });

  it("configures permanent reverse-domain appId, HTTPS scheme, and offline fallback", () => {
    const configPath = path.resolve(process.cwd(), "capacitor.config.ts");
    const content = fs.readFileSync(configPath, "utf8");
    expect(content).toContain('appId: "com.hisab.accounting"');
    expect(content).toContain('appName: "HISAB"');
    expect(content).toContain('androidScheme: "https"');
    expect(content).toContain('errorPath: "offline.html"');
  });

  it("enforces HTTPS-only cleartext policy and required Android permissions", () => {
    const manifestPath = path.resolve(
      process.cwd(),
      "android/app/src/main/AndroidManifest.xml"
    );
    const manifest = fs.readFileSync(manifestPath, "utf8");
    expect(manifest).toContain('android:usesCleartextTraffic="false"');
    expect(manifest).toContain("android.permission.INTERNET");
    expect(manifest).toContain("android.permission.ACCESS_NETWORK_STATE");
    expect(manifest).toContain("android.permission.CAMERA");
    expect(manifest).toContain("android.permission.POST_NOTIFICATIONS");
  });
});
