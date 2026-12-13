"use client";

import Link from "next/link";

export interface ImpressumViewProps {
  readonly onBack?: (() => void) | undefined;
}

export function ImpressumView(props: ImpressumViewProps) {
  const { onBack } = props;

  return (
    <div className="space-y-2 sm:space-y-4">
      <section className="flex flex-wrap items-center justify-between gap-3 rounded-none border-x-0 border-y border-[#dadce0] bg-white p-3.5 sm:rounded-2xl sm:border sm:p-5 sm:shadow-xs dark:border-[#3c4043] dark:bg-[#1e1f24]">
        <div className="flex flex-wrap items-center gap-3">
          {onBack ? (
            <button
              type="button"
              onClick={onBack}
              className="min-h-10 touch-manipulation rounded-full border border-[#dadce0] bg-white px-4 py-1.5 text-xs font-medium text-[#3c4043] transition hover:bg-[#f1f3f4] dark:border-[#3c4043] dark:bg-[#1e1f24] dark:text-[#e8eaed] dark:hover:bg-[#2a2b30]"
            >
              ← Zurück zum Training
            </button>
          ) : (
            <Link
              href="/"
              className="inline-flex min-h-10 touch-manipulation items-center rounded-full border border-[#dadce0] bg-white px-4 py-1.5 text-xs font-medium text-[#3c4043] transition hover:bg-[#f1f3f4] dark:border-[#3c4043] dark:bg-[#1e1f24] dark:text-[#e8eaed] dark:hover:bg-[#2a2b30]"
            >
              ← Zurück zur App
            </Link>
          )}
          <div>
            <h2 className="text-lg font-medium text-[#202124] dark:text-[#e8eaed]">
              Impressum &amp; Rechtliche Hinweise
            </h2>
            <p className="text-xs text-[#5f6368] dark:text-[#9aa0a6]">
              Pflichtangaben gemäß § 5 DDG, Open-Source-Lizenz (AGPLv3) &amp; CLA
            </p>
          </div>
        </div>

        <span className="rounded-full border border-[#fed7aa] bg-[#fff4ed] px-3 py-1 font-mono text-xs font-medium text-[#c2410c] dark:border-[#7c2d12] dark:bg-[#431407]/50 dark:text-[#fdba74]">
          AGPL-3.0-or-later + CLA
        </span>
      </section>

      <div className="grid gap-2 sm:gap-4 md:grid-cols-2">
        <section className="rounded-none border-x-0 border-y border-[#dadce0] bg-white p-3.5 sm:rounded-2xl sm:border sm:p-5 sm:shadow-xs dark:border-[#3c4043] dark:bg-[#1e1f24]">
          <h3 className="text-base font-medium text-[#202124] dark:text-[#e8eaed]">
            Angaben gemäß § 5 DDG
          </h3>
          <dl className="mt-3 space-y-2 text-sm text-[#3c4043] dark:text-[#e8eaed]">
            <div>
              <dt className="text-xs font-medium text-[#5f6368] dark:text-[#9aa0a6]">
                Verantwortlicher Anbieter
              </dt>
              <dd className="font-medium">Sebastian Lange</dd>
            </div>
            <div>
              <dt className="text-xs font-medium text-[#5f6368] dark:text-[#9aa0a6]">Anschrift</dt>
              <dd>Waldstr. 32, 46487 Wesel, Deutschland</dd>
            </div>
            <div>
              <dt className="text-xs font-medium text-[#5f6368] dark:text-[#9aa0a6]">
                Kontakt (E-Mail)
              </dt>
              <dd className="font-mono text-xs">sebastian@kontakt-lange.de</dd>
            </div>
            <div>
              <dt className="text-xs font-medium text-[#5f6368] dark:text-[#9aa0a6]">
                Verantwortlich für den Inhalt nach § 18 Abs. 2 MStV
              </dt>
              <dd>Sebastian Lange, Anschrift wie oben</dd>
            </div>
          </dl>
        </section>

        <section className="rounded-none border-x-0 border-y border-[#dadce0] bg-white p-3.5 sm:rounded-2xl sm:border sm:p-5 sm:shadow-xs dark:border-[#3c4043] dark:bg-[#1e1f24]">
          <h3 className="text-base font-medium text-[#202124] dark:text-[#e8eaed]">
            Lizenzierung (GNU AGPLv3 + CLA)
          </h3>
          <div className="mt-3 space-y-2.5 text-xs leading-relaxed text-[#5f6368] dark:text-[#9aa0a6]">
            <p>
              Diese Software (<strong className="text-[#141414] dark:text-[#f4f4f5]">OpenWebFTMS</strong>)
              wird als freie Open-Source-Software unter der{" "}
              <strong className="text-[#141414] dark:text-[#f4f4f5]">
                GNU Affero General Public License v3.0 (AGPL-3.0-or-later)
              </strong>{" "}
              bereitgestellt (siehe <code className="font-mono">LICENSE</code> im Repository). Auch bei
              Bereitstellung über ein Netzwerk haben Nutzer Anspruch auf den vollständigen
              Quellcode (§ 13 AGPLv3).
            </p>
            <p>
              Beiträge Dritter (Pull Requests / Patches) erfolgen auf Grundlage unseres{" "}
              <strong className="text-[#141414] dark:text-[#f4f4f5]">
                Contributor License Agreement (<code className="font-mono">CLA.md</code>)
              </strong>
              , das dem Projekt neben der Veröffentlichung unter AGPLv3 die langfristige
              Lizenz-Pflege ermöglicht.
            </p>
            <p className="font-mono text-[11px] text-[#5f6368] dark:text-[#9aa0a6]">
              Quellcode &amp; Lizenztexte:{" "}
              <a
                href="https://github.com/SebastianLange823/OpenWebFTMS"
                target="_blank"
                rel="noopener noreferrer"
                className="text-[#f26419] underline decoration-[#f26419]/50 underline-offset-2 transition hover:text-[#c2410c] dark:text-[#fb923c] dark:decoration-[#fb923c]/50 dark:hover:text-[#fdba74]"
              >
                https://github.com/SebastianLange823/OpenWebFTMS
              </a>
            </p>
          </div>
        </section>
      </div>

      <section className="rounded-none border-x-0 border-y border-[#dadce0] bg-white p-3.5 sm:rounded-2xl sm:border sm:p-5 sm:shadow-xs dark:border-[#3c4043] dark:bg-[#1e1f24]">
        <h3 className="text-base font-medium text-[#202124] dark:text-[#e8eaed]">
          Datenschutz (Local-First) &amp; Haftungsausschluss
        </h3>
        <div className="mt-2.5 space-y-2 text-xs leading-relaxed text-[#5f6368] dark:text-[#9aa0a6]">
          <p>
            <strong className="text-[#202124] dark:text-[#e8eaed]">Kein Tracking, keine Cloud:</strong>{" "}
            Sämtliche Trainingsdaten, Telemetriewerte, Profilangaben und importierte Workouts werden
            ausschließlich lokal im Browser (IndexedDB / localStorage) verarbeitet. Die Bluetooth-
            Kommunikation findet direkt zwischen Endgerät und Trainer statt; es erfolgt keine
            Übermittlung personenbezogener Trainingsdaten an Server.
          </p>
          <p>
            <strong className="text-[#202124] dark:text-[#e8eaed]">
              Trainings- &amp; Gewährleistungshinweis:
            </strong>{" "}
            Intensives Ausdauer- und Leistungstraining (insbesondere FTP-Tests) erfolgt auf eigene
            Verantwortung. Gemäß GNU AGPLv3 (§ 15/16) wird die Software ohne Mängelgewährleistung
            („AS IS“) zur Verfügung gestellt.
          </p>
        </div>
      </section>
    </div>
  );
}
