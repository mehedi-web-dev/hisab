import type { CapacitorConfig } from "@capacitor/cli";

const serverUrl = process.env.CAPACITOR_SERVER_URL?.trim();
const allowCleartext = process.env.CAPACITOR_ALLOW_CLEARTEXT === "true";

const config: CapacitorConfig = {
  appId: "com.hisab.accounting",
  appName: "HISAB",
  webDir: "capacitor-shell",
  backgroundColor: "#0f172a",
  server: {
    androidScheme: "https",
    errorPath: "offline.html",
    ...(serverUrl
      ? {
          url: serverUrl,
          cleartext: allowCleartext,
        }
      : {}),
  },
  android: {
    allowMixedContent: false,
    captureInput: true,
    webContentsDebuggingEnabled: process.env.NODE_ENV !== "production",
  },
  plugins: {
    SplashScreen: {
      launchShowDuration: 1500,
      launchAutoHide: false,
      backgroundColor: "#0f172a",
      androidScaleType: "CENTER_CROP",
      showSpinner: false,
    },
    StatusBar: {
      overlaysWebView: false,
      style: "LIGHT",
      backgroundColor: "#0f172a",
    },
  },
};

export default config;
