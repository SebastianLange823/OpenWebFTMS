# Spec 005: Clean Monochrome & Tangerine Design System & Light/Dark Mode

Orientiert am Design-Vorbild [Screenshot_20261211_081528.png](../../doc/Screenshot_20261211_081528.png) (reduzierte, luftige Bento-Card-Ästhetik mit leuchtendem Orange-Akzent und klaren Schwarz/Weiß-Kontrasten; ersetzt das frühere Design-Vorbild aus Spec 005) und erweitert **NFR-06** um vollständige Unterstützung für **Light Mode** und **Dark Mode**.

---

## 1. Visuelle Leitlinien (`Screenshot_20261211_081528.png`)

1. **Farbpalette & Oberflächen (Light & Dark Mode):**
   - **Light Mode:**
     - Hintergrund (`surface-canvas`): Soft Off-White Neutral `#f2f2f3` (`bg-[#f2f2f3]`)
     - Kartenoberfläche (`surface-card` & Bento-Kacheln): `#ffffff` / `#f7f7f8` (`bg-white` / `bg-[#f7f7f8]`) mit ultrafeinem Rahmen `#e5e5e7` (`border-[#e5e5e7]`) und dezenter Elevation (`shadow-xs`).
     - Primär-Akzent (**Vivid Tangerine Orange**): `#f26419` (Live-Leistungskurve, aktive Fortschrittsringe, Insight-Banner, Status-Akzente) sowie sanfter Orange-Tonal-Chip `#fff4ed` / `#c2410c`.
     - Monochrom-Kontrast (**Ink Black**): `#141414` (aktive Navigations-Pille, aktive Segmented Buttons, Primär-Aktionen) und dezentes Muted Gray `#737373` für Einheiten und Untertitel.
   - **Dark Mode:**
     - Hintergrund (`surface-canvas`): Deep Obsidian `#0e0f12` (`dark:bg-[#0e0f12]`)
     - Kartenoberfläche (`surface-card` & Bento-Kacheln): `#17181d` / `#1f2128` (`dark:bg-[#17181d]` / `dark:bg-[#1f2128]`) mit Rahmen `#2a2c35` (`dark:border-[#2a2c35]`).
     - Primär-Akzent (**Tangerine / Amber-Orange**): `#fb923c` / `#f26419` (Linien, aktive Indikatoren, Insight-Card `#ea580c`) sowie Tonal-Chip `#431407`/50 / `#fdba74`.
     - Monochrom-Kontrast: `#f4f4f5` (invertierte aktive Navigations-/Button-Pille mit Text `#141414`), Text `#f4f4f5` (primär) und `#9ca3af` (sekundär).

2. **Kern-UI-Muster aus dem Referenz-Screenshot:**
   - **Schlanke Top App Bar & Kapsel-Navigation:** Ruhiger Header mit Titel sowie einer gekapselten Segment-/Pill-Navigation (`Training | Workouts | Historie | Profil`), deren aktives Element als kontraststarke Monochrom-Pille (`#141414` im Light Mode, `#f4f4f5` im Dark Mode) hervorgehoben wird.
   - **Gleichmäßige Bento-KPI-Kacheln & Typografie:** Große, leichtgewichtige Tabular-Zahlen (`font-light tabular-nums`) mit dezent angestellter Einheit (`W`, `RPM`, `km/h`, `km`, `bpm`) auf sechs **gleich großen Bento-Flächen** (`2×3` auf Mobile, `3×2` auf Tablet, `6×1` auf Desktop) statt unterschiedlich großer Kacheln; Status- und Zonenhinweise als kompakte Chips bzw. Orange-Insight-Banner (`#f26419`) sowie platzsparende **Symbol-Buttons** für Pause, Fortsetzen, Parken („Später fortsetzen“) und „Beenden & Speichern“.
   - **Zirkulärer Aufnahme-/Timer-Indikator:** Im Cockpit ein runder Timer-Ring mit Orange-Fortschrittskranz während aktiver Aufzeichnungen (`recording`).
   - **Minimalistischer Leistungsgraph:** Feine vertikale Rasterlinien, orange Hauptkurve (`#f26419` / `#fb923c`) mit sanfter Flächentönung und leuchtendem Punkt-Indikator sowie orangefarbenem Insight-Streifen unterhalb des Graphen.
   - **Footer:** Schlichter Monochrom-/Orange-Footer mit `AGPLv3 + CLA`-Badge und direktem Impressum-Zugang.
   - **Touch-Optimierung, Edge-to-Edge Mobile Layout & Zoom-Sperre (`NFR-06`):**
     - Große Klick-/Touch-Flächen (`min-h-11` / `min-h-12` / `min-h-14`, `touch-manipulation`) und eindeutige Fokus-Ringe in beiden Farbmodi.
     - **Zoom-Sperre auf Mobilgeräten:** Viewport-Konfiguration (`width: "device-width"`, `initialScale: 1`, `maximumScale: 1`, `userScalable: false`, `viewportFit: "cover"`), globales CSS (`touch-action: pan-x pan-y`, `-webkit-text-size-adjust: 100%`) sowie mobile Eingabefeld-Schriftgröße `>= 16px` (`text-base sm:text-sm`) verhindern versehentliches Pinch-/Double-Tap- und Fokus-Zoomen während des Trainings.
     - Auf mobilen Viewports (`< 640px` / unterhalb von `sm`) nutzt die UI den **gesamten Bildschirm ohne Außenrand und ohne seitliche Kartenrahmen** (`px-0 py-0`, `rounded-none border-x-0`), sodass Cockpit-Kacheln, Live-Leistungsgraph, Navigation und Panels die volle Bildschirmbreite ausschöpfen. Ab `sm` (`>= 640px`, Tablet/Desktop) bleiben die gerahmten Bento-Cards (`sm:rounded-3xl sm:border sm:px-6 sm:py-5`) erhalten.

---

## 2. Theme-Verwaltung (`light` / `dark` / `system`)

- **Domain/UI-Typ:** `ThemeMode = "system" | "light" | "dark"`
- **Tailwind CSS v4 Integration:** Class-basierte Dark-Variante (`@custom-variant dark (&:where(.dark, .dark *));`) in `src/app/globals.css`.
- **Persistenz:** Speicherung der gewählten Präferenz im Browser (`localStorage` unter `web-ftms:theme-mode`), Standardwert `"system"` (folgt `prefers-color-scheme`, jederzeit per Segmented Control umschaltbar auf `Hell` oder `Dunkel`).
- **PWA-Integration:** Synchronisation von `<html class="dark">` und `<meta name="theme-color">` je nach aktivem Modus.

---

## 3. Akzeptanzkriterien

- **AC-01:** Die gesamte Oberfläche lässt sich nahtlos zwischen **Hell (Light Mode)**, **Dunkel (Dark Mode)** und **System** umschalten; alle Karten, Texte, Buttons, Badges und SVG-Charts besitzen in beiden Modi hohen Kontrast.
- **AC-02:** Das Layout der Hauptansicht bildet die Clean-Monochrome-&-Tangerine-Bento-Struktur aus [Screenshot_20261211_081528.png](../../doc/Screenshot_20261211_081528.png) nach: Kapsel-Navigation mit schwarzem/invertiertem Aktiv-Indikator, luftige Bento-KPI-Kacheln mit großformatiger Leicht-Typografie, kreisförmiger Timer-/Aufnahme-Indikator und oranger Kurven- sowie Insight-Hervorhebung.
- **AC-03:** Ausschließlich **Tailwind CSS v4** Utility-Klassen (ohne CSS-Module oder Inline-Style-Objekte); `npm run verify` läuft fehlerfrei durch.
- **AC-04:** Auf mobilen Endgeräten (`< 640px`) füllen Header-Navigation, Cockpit-HUD, Leistungsgraph und alle Unteransichten die volle Bildschirmbreite ohne äußere Seitenränder (`px-0 py-0`) und ohne seitliche Kartenränder (`rounded-none border-x-0`); Zoomen per Pinch, Double-Tap oder Input-Fokus ist deaktiviert.
