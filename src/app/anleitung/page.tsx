import { AppFooter } from "../../presentation/components/AppFooter";
import { GuideView } from "../../presentation/components/GuideView";

export default function AnleitungPage() {
  return (
    <div className="flex min-h-screen flex-col">
      <header className="sticky top-0 z-10 border-b border-[#e5e5e7] bg-white/90 backdrop-blur-md dark:border-[#2a2c35] dark:bg-[#17181d]/90">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-3 py-3 sm:px-6">
          <div>
            <h1 className="text-xl font-medium tracking-tight text-[#141414] dark:text-[#f4f4f5]">
              OpenWebFTMS
            </h1>
            <p className="text-xs text-[#737373] dark:text-[#9ca3af]">
              Anleitung · Systemvoraussetzungen &amp; PWA-Installation
            </p>
          </div>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-2 px-0 py-0 sm:gap-4 sm:px-6 sm:py-5">
        <GuideView />
      </main>

      <AppFooter isGuideActive />
    </div>
  );
}
