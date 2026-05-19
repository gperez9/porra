import Link from "next/link";
import { SearchX } from "lucide-react";

export default function NotFound() {
  return (
    <main className="app-shell grid max-w-xl place-items-center">
      <section className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-5 text-center sm:p-6">
        <div className="mx-auto mb-4 inline-flex size-11 items-center justify-center rounded-md bg-[var(--surface-strong)] text-[var(--accent-strong)]">
          <SearchX aria-hidden="true" size={24} />
        </div>
        <h1 className="text-2xl font-bold">Pagina no encontrada</h1>
        <p className="mt-2 text-sm leading-6 text-[var(--muted)]">
          La ruta no existe o ya no esta disponible.
        </p>
        <Link
          className="mt-5 inline-flex min-h-11 w-full items-center justify-center rounded-md bg-[var(--accent)] px-4 text-sm font-semibold text-white hover:bg-[var(--accent-strong)] sm:w-auto"
          href="/dashboard"
        >
          Volver al dashboard
        </Link>
      </section>
    </main>
  );
}
