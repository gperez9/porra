import { LoaderCircle } from "lucide-react";

export default function Loading() {
  return (
    <main className="app-shell grid max-w-5xl place-items-center">
      <div
        aria-live="polite"
        className="flex items-center gap-3 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-5 py-4 text-sm font-semibold text-[var(--muted)]"
      >
        <LoaderCircle
          aria-hidden="true"
          className="animate-spin text-[var(--accent-strong)]"
          size={20}
        />
        Cargando...
      </div>
    </main>
  );
}
