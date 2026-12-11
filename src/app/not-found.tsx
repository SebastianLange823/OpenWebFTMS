import Link from "next/link";

export default function NotFoundPage() {
  return (
    <main className="mx-auto flex min-h-screen max-w-xl flex-col items-center justify-center gap-4 px-6 text-center">
      <h1 className="text-3xl font-normal text-[#202124] dark:text-[#e8eaed]">
        Seite nicht gefunden
      </h1>
      <p className="text-sm text-[#5f6368] dark:text-[#9aa0a6]">
        Die angeforderte Ansicht existiert in dieser PWA nicht.
      </p>
      <Link
        href="/"
        className="min-h-11 inline-flex items-center rounded-full bg-[#1a73e8] px-6 py-2.5 text-sm font-medium text-white transition hover:bg-[#1557b0] dark:bg-[#8ab4f8] dark:text-[#041e49]"
      >
        Zurück zum Cockpit
      </Link>
    </main>
  );
}
