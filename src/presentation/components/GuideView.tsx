"use client";

import Link from "next/link";

export interface GuideViewProps {
  readonly onBack?: (() => void) | undefined;
}

interface PlatformGuide {
  readonly id: string;
  readonly name: string;
  readonly badge: string;
  readonly badgeTone: "recommended" | "attention" | "neutral";
  readonly requirements: readonly string[];
  readonly setupSteps: readonly string[];
  readonly pwaSteps: readonly string[];
}

const BADGE_CLASSES: Record<PlatformGuide["badgeTone"], string> = {
  recommended:
    "border-[#bbf7d0] bg-[#f0fdf4] text-[#15803d] dark:border-[#14532d] dark:bg-[#052e16]/60 dark:text-[#86efac]",
  attention:
    "border-[#fed7aa] bg-[#fff4ed] text-[#c2410c] dark:border-[#7c2d12] dark:bg-[#431407]/50 dark:text-[#fdba74]",
  neutral:
    "border-[#e5e5e7] bg-[#f7f7f8] text-[#52525b] dark:border-[#2a2c35] dark:bg-[#1f2128] dark:text-[#d4d4d8]",
};

const PLATFORM_GUIDES: readonly PlatformGuide[] = [
  {
    id: "windows",
    name: "Windows (10 / 11)",
    badge: "Web Bluetooth direkt",
    badgeTone: "recommended",
    requirements: [
      "Windows 10 oder Windows 11 mit integriertem oder USB Bluetooth-4.0+-/BLE-Adapter.",
      "Aktueller Chromium-Browser: Google Chrome, Microsoft Edge oder Brave (Firefox unterstützt kein Web Bluetooth).",
      "In den Windows-Einstellungen unter Datenschutz → Bluetooth muss der Gerätezugriff für Apps aktiviert sein.",
      "Aufruf über https:// oder lokal über http://localhost.",
    ],
    setupSteps: [
      "Smart Trainer einschalten und sicherstellen, dass keine andere Trainings-App (z. B. Hersteller-App) aktiv per BLE gekoppelt ist.",
      "In OpenWebFTMS oben das Panel „Verbundene Geräte“ öffnen und „Trainer verbinden“ anklicken.",
      "Im Bluetooth-Auswahlfenster des Browsers den FTMS-Trainer (0x1826) auswählen und „Koppeln“ bestätigen.",
      "Optional über „Pulsgurt verbinden“ einen separaten BLE-Brustgurt (HRS 0x180D) zusätzlich koppeln.",
    ],
    pwaSteps: [
      "Rechts in der Browser-Adressleiste auf das Installieren-Symbol („OpenWebFTMS installieren“) klicken oder im Menü → Apps → „Diese Website als App installieren“ wählen.",
      "Danach startet OpenWebFTMS als eigenständiges Desktop-Fenster und funktioniert auch vollständig offline.",
    ],
  },
  {
    id: "android",
    name: "Android (Smartphone & Tablet)",
    badge: "Web Bluetooth + Vollbild-PWA",
    badgeTone: "recommended",
    requirements: [
      "Android 8.0 oder neuer mit aktiviertem Bluetooth.",
      "Chromium-Browser: Google Chrome, Samsung Internet oder Brave.",
      "Für den Browser müssen je nach Android-Version die Berechtigungen „Geräte in der Nähe“ (Android 12+) bzw. „Standort“ (Android 8–11) erlaubt sein, damit BLE-Scans Geräte finden.",
      "Aufruf zwingend über https:// (bei lokalem Heimserver muss das verwendete HTTPS-Zertifikat auf dem Gerät vertrauenswürdig sein).",
    ],
    setupSteps: [
      "Bluetooth am Android-Gerät aktivieren und Trainer in Reichweite einschalten.",
      "OpenWebFTMS öffnen, „Verbundene Geräte“ aufklappen und „Trainer verbinden“ antippen.",
      "Trainer (und optional Pulsgurt) im System-Dialog auswählen. Während der Aufzeichnung verhindert Wake Lock automatisch die Displaysperre; ein unhörbarer Hintergrundschutz hält die Session beim App-Wechsel aktiv.",
    ],
    pwaSteps: [
      "Im Browser-Menü (⋮) auf „App installieren“ oder „Zum Startbildschirm hinzufügen“ tippen.",
      "OpenWebFTMS startet anschließend vom Home-Bildschirm im Edge-to-Edge-Vollbildmodus ohne Adressleiste, ohne Zoom-Störungen und offline-fähig.",
    ],
  },
  {
    id: "linux",
    name: "Linux (Desktop)",
    badge: "Chrome / Chromium + BlueZ",
    badgeTone: "neutral",
    requirements: [
      "Aktuelles Linux-System mit laufendem BlueZ-Bluetooth-Stack (Service `bluetoothd` aktiv, z. B. prüfen über `systemctl status bluetooth`).",
      "Google Chrome, Chromium oder Brave (Hinweis: Bei Snap-/Flatpak-Paketen müssen die Bluetooth-/D-Bus-Berechtigungen für das Paket freigegeben sein; ggf. `chrome://flags/#enable-experimental-web-platform-features` aktivieren, falls Web Bluetooth deaktiviert ist).",
      "Firefox unterstützt nativ kein Web Bluetooth.",
    ],
    setupSteps: [
      "Sicherstellen, dass der Bluetooth-Adapter eingeschaltet und nicht soft-blocked (`rfkill list`) ist.",
      "OpenWebFTMS über https:// oder http://localhost öffnen und in „Verbundene Geräte“ auf „Trainer verbinden“ klicken.",
      "Das FTMS-Gerät im Browser-Popup auswählen und koppeln (optional zusätzlich Pulsgurt verbinden).",
    ],
    pwaSteps: [
      "In Chrome/Chromium über das App-Symbol rechts in der Adressleiste oder Menü → „Speichern und teilen“ → „OpenWebFTMS installieren“ wählen.",
      "Die App wird als eigenständiger Desktop-Starter inklusive Service-Worker-Offline-Cache eingerichtet.",
    ],
  },
  {
    id: "ios",
    name: "iOS & iPadOS (iPhone & iPad)",
    badge: "Bluefy für BLE · Safari für PWA",
    badgeTone: "attention",
    requirements: [
      "Wichtig: Apple Safari sowie alle Standard-WebKit-Browser auf iOS unterstützen technisch kein Web Bluetooth.",
      "Für echte FTMS-Trainer (0x1826) und Pulsgurte (0x180D) wird ein spezialisierter Web-BLE-Browser aus dem App Store benötigt – empfohlen wird „Bluefy – Web BLE Browser“.",
      "In den iOS-Einstellungen → Datenschutz & Sicherheit → Bluetooth muss Bluetooth-Zugriff für Bluefy aktiviert sein; Aufruf der App über https://.",
    ],
    setupSteps: [
      "Bluefy auf iPhone oder iPad öffnen und die HTTPS-Adresse von OpenWebFTMS aufrufen.",
      "Bluetooth-Berechtigungsabfrage bestätigen und im Panel „Verbundene Geräte“ auf „Trainer verbinden“ tippen.",
      "Hinweis: Im regulären Safari-Browser steht weiterhin der eingebaute Hardware-Simulator (Mock), Workout-Import sowie Auswertung der Historie zur Verfügung.",
    ],
    pwaSteps: [
      "In Safari über das Teilen-Symbol (□↑) → „Zum Home-Bildschirm“ lässt sich OpenWebFTMS als vollwertige Offline-PWA installieren (inkl. Workouts, Verlauf, Export und Simulator).",
      "Für Live-Fahrten mit echtem Bluetooth-Trainer auf iOS die App weiterhin direkt in Bluefy öffnen und dort als Lesezeichen/Favorit speichern.",
    ],
  },
  {
    id: "macos",
    name: "macOS (MacBook / iMac / Mac mini)",
    badge: "Chrome / Edge / Brave",
    badgeTone: "recommended",
    requirements: [
      "macOS mit aktivem Bluetooth (Safari unterstützt unter macOS ebenfalls kein Web Bluetooth).",
      "Benötigter Browser: Google Chrome, Microsoft Edge oder Brave.",
      "In den macOS Systemeinstellungen → Datenschutz & Sicherheit → Bluetooth muss der jeweilige Browser für Bluetooth-Zugriffe zugelassen sein.",
      "Sicherer Kontext über https:// oder lokal über http://localhost.",
    ],
    setupSteps: [
      "Chrome, Edge oder Brave starten und OpenWebFTMS aufrufen.",
      "Beim ersten Verbindungsversuch über „Verbundene Geräte“ → „Trainer verbinden“ den macOS-Bluetooth-Dialog für den Browser bestätigen.",
      "FTMS-Trainer (0x1826) und optional Herzfrequenzgurt (0x180D) auswählen und koppeln.",
    ],
    pwaSteps: [
      "In Chrome/Edge/Brave rechts in der Adressleiste auf „Installieren“ klicken (alternativ Menü → „OpenWebFTMS installieren“).",
      "OpenWebFTMS erscheint im Programme-/Chrome-Apps-Ordner, lässt sich im Dock ablegen und läuft im eigenen Fenster vollständig offline.",
    ],
  },
];

export function GuideView(props: GuideViewProps) {
  const { onBack } = props;

  return (
    <div className="space-y-2 sm:space-y-4">
      {/* Header Card */}
      <section className="flex flex-wrap items-center justify-between gap-3 rounded-none border-x-0 border-y border-[#e5e5e7] bg-white p-3.5 sm:rounded-3xl sm:border sm:p-5 sm:shadow-xs dark:border-[#2a2c35] dark:bg-[#17181d]">
        <div className="flex flex-wrap items-center gap-3">
          {onBack ? (
            <button
              type="button"
              onClick={onBack}
              className="min-h-10 touch-manipulation rounded-full border border-[#e5e5e7] bg-[#f7f7f8] px-4 py-1.5 text-xs font-medium text-[#141414] transition hover:border-[#f26419] hover:text-[#f26419] dark:border-[#2a2c35] dark:bg-[#1f2128] dark:text-[#f4f4f5] dark:hover:border-[#fb923c]"
            >
              ← Zurück zum Training
            </button>
          ) : (
            <Link
              href="/"
              className="inline-flex min-h-10 touch-manipulation items-center rounded-full border border-[#e5e5e7] bg-[#f7f7f8] px-4 py-1.5 text-xs font-medium text-[#141414] transition hover:border-[#f26419] hover:text-[#f26419] dark:border-[#2a2c35] dark:bg-[#1f2128] dark:text-[#f4f4f5] dark:hover:border-[#fb923c]"
            >
              ← Zurück zur App
            </Link>
          )}
          <div>
            <h2 className="text-lg font-medium text-[#141414] dark:text-[#f4f4f5]">
              Anleitung · Einrichtung &amp; PWA-Installation
            </h2>
            <p className="text-xs text-[#737373] dark:text-[#9ca3af]">
              Systemvoraussetzungen, Bluetooth-Kopplung (FTMS/HRS) und Offline-Installation für alle
              Plattformen
            </p>
          </div>
        </div>

        <span className="rounded-full border border-[#fed7aa] bg-[#fff4ed] px-3 py-1 font-mono text-xs font-medium text-[#c2410c] dark:border-[#7c2d12] dark:bg-[#431407]/50 dark:text-[#fdba74]">
          FTMS 0x1826 · HRS 0x180D
        </span>
      </section>

      {/* General Checklist Card */}
      <section className="rounded-none border-x-0 border-y border-[#e5e5e7] bg-white p-3.5 sm:rounded-3xl sm:border sm:p-5 sm:shadow-xs dark:border-[#2a2c35] dark:bg-[#17181d]">
        <h3 className="text-base font-medium text-[#141414] dark:text-[#f4f4f5]">
          Allgemeine Hinweise vor dem Start
        </h3>
        <div className="mt-3 grid gap-2.5 sm:grid-cols-3 sm:gap-3">
          <div className="rounded-2xl border border-[#e5e5e7] bg-[#f7f7f8] p-3.5 dark:border-[#2a2c35] dark:bg-[#1f2128]">
            <p className="text-xs font-semibold text-[#141414] dark:text-[#f4f4f5]">
              1. Exklusive BLE-Verbindung
            </p>
            <p className="mt-1 text-xs leading-relaxed text-[#737373] dark:text-[#9ca3af]">
              Smart Trainer und Brustgurt dürfen während der Kopplung nicht gleichzeitig in einer
              anderen App (z. B. Zwift, Wahoo oder Hersteller-App) verbunden sein.
            </p>
          </div>
          <div className="rounded-2xl border border-[#e5e5e7] bg-[#f7f7f8] p-3.5 dark:border-[#2a2c35] dark:bg-[#1f2128]">
            <p className="text-xs font-semibold text-[#141414] dark:text-[#f4f4f5]">
              2. HTTPS erforderlich
            </p>
            <p className="mt-1 text-xs leading-relaxed text-[#737373] dark:text-[#9ca3af]">
              Web Bluetooth und PWA-Service-Worker funktionieren nur über <code className="font-mono">https://</code>{" "}
              (oder direkt unter <code className="font-mono">http://localhost</code>).
            </p>
          </div>
          <div className="rounded-2xl border border-[#e5e5e7] bg-[#f7f7f8] p-3.5 dark:border-[#2a2c35] dark:bg-[#1f2128]">
            <p className="text-xs font-semibold text-[#141414] dark:text-[#f4f4f5]">
              3. Hardware-Simulator
            </p>
            <p className="mt-1 text-xs leading-relaxed text-[#737373] dark:text-[#9ca3af]">
              Zum Ausprobieren ohne Trainer oder in nicht unterstützten Browsern steht in
              „Verbundene Geräte“ jederzeit der virtuelle Simulator bereit.
            </p>
          </div>
        </div>
      </section>

      {/* Per-Platform Cards */}
      <div className="grid gap-2 sm:gap-4 lg:grid-cols-2">
        {PLATFORM_GUIDES.map((guide) => (
          <section
            key={guide.id}
            className="flex flex-col justify-between rounded-none border-x-0 border-y border-[#e5e5e7] bg-white p-3.5 sm:rounded-3xl sm:border sm:p-5 sm:shadow-xs dark:border-[#2a2c35] dark:bg-[#17181d]"
          >
            <div>
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#e5e5e7] pb-3 dark:border-[#2a2c35]">
                <h3 className="text-base font-medium text-[#141414] dark:text-[#f4f4f5]">
                  {guide.name}
                </h3>
                <span
                  className={`rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${BADGE_CLASSES[guide.badgeTone]}`}
                >
                  {guide.badge}
                </span>
              </div>

              <div className="mt-3 space-y-3 text-xs leading-relaxed text-[#52525b] dark:text-[#9ca3af]">
                <div>
                  <h4 className="font-semibold text-[#141414] dark:text-[#f4f4f5]">
                    Voraussetzungen
                  </h4>
                  <ul className="mt-1 list-disc space-y-1 pl-4">
                    {guide.requirements.map((item) => (
                      <li key={item}>{item}</li>
                    ))}
                  </ul>
                </div>

                <div>
                  <h4 className="font-semibold text-[#141414] dark:text-[#f4f4f5]">
                    Inbetriebnahme der App
                  </h4>
                  <ol className="mt-1 list-decimal space-y-1 pl-4">
                    {guide.setupSteps.map((step) => (
                      <li key={step}>{step}</li>
                    ))}
                  </ol>
                </div>

                <div>
                  <h4 className="font-semibold text-[#f26419] dark:text-[#fb923c]">
                    PWA-Installation (Offline-App)
                  </h4>
                  <ol className="mt-1 list-decimal space-y-1 pl-4">
                    {guide.pwaSteps.map((step) => (
                      <li key={step}>{step}</li>
                    ))}
                  </ol>
                </div>
              </div>
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}
