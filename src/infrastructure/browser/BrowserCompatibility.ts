export interface BrowserSupportReport {
  readonly webBluetoothSupported: boolean;
  readonly wakeLockSupported: boolean;
  readonly platformHint: "chromium" | "ios-safari" | "firefox" | "unsupported";
  readonly headline: string;
  readonly guidance: string;
}

export function detectBrowserSupport(): BrowserSupportReport {
  if (typeof navigator === "undefined") {
    return {
      webBluetoothSupported: true,
      wakeLockSupported: true,
      platformHint: "chromium",
      headline: "Browser Check Pending",
      guidance: "",
    };
  }

  const webBluetoothSupported = "bluetooth" in navigator && navigator.bluetooth !== undefined;
  const wakeLockSupported = "wakeLock" in navigator;
  const ua = navigator.userAgent.toLowerCase();

  if (webBluetoothSupported) {
    return {
      webBluetoothSupported: true,
      wakeLockSupported,
      platformHint: "chromium",
      headline: "Web Bluetooth bereit",
      guidance: "Chromium-Browser erkannt. Direkte FTMS-Kopplung über Bluetooth Low Energy ist verfügbar.",
    };
  }

  const isIos = /iphone|ipad|ipod/.test(ua);
  const isFirefox = ua.includes("firefox");

  if (isIos) {
    return {
      webBluetoothSupported: false,
      wakeLockSupported,
      platformHint: "ios-safari",
      headline: "Safari auf iOS unterstützt kein Web Bluetooth",
      guidance:
        "Apple blockiert Web Bluetooth in Safari. Nutze auf iOS/iPadOS den kostenlosen Browser „Bluefy – Web BLE Browser“ oder starte hier direkt den integrierten Virtual Simulator.",
    };
  }

  if (isFirefox) {
    return {
      webBluetoothSupported: false,
      wakeLockSupported,
      platformHint: "firefox",
      headline: "Firefox unterstützt kein Web Bluetooth",
      guidance:
        "Bitte verwende für echte Hometrainer einen Chromium-basierten Browser (Chrome, Edge, Brave, Samsung Internet) auf Desktop oder Android – oder teste sofort mit dem Virtual Simulator.",
    };
  }

  return {
    webBluetoothSupported: false,
    wakeLockSupported,
    platformHint: "unsupported",
    headline: "Web Bluetooth nicht verfügbar",
    guidance:
      "Dieser Browser oder Kontext (evtl. unsicheres HTTP statt HTTPS/localhost) bietet keine Web-Bluetooth-API. Nutze Chrome/Edge/Brave über HTTPS oder den Virtual Simulator.",
  };
}
