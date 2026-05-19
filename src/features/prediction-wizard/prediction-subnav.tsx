import Link from "next/link";

type PredictionSection = "summary" | "groups" | "knockout";

type PredictionSubnavProps = {
  predictionId: string;
  activeSection: PredictionSection;
};

const sections: Array<{
  id: PredictionSection;
  label: string;
  getHref: (predictionId: string) => string;
}> = [
  {
    id: "summary",
    label: "Resumen",
    getHref: (predictionId) => `/predictions/${predictionId}`
  },
  {
    id: "groups",
    label: "Grupos",
    getHref: (predictionId) => `/predictions/${predictionId}/groups`
  },
  {
    id: "knockout",
    label: "Eliminatorias",
    getHref: (predictionId) => `/predictions/${predictionId}/knockout`
  }
];

export function PredictionSubnav({
  predictionId,
  activeSection
}: PredictionSubnavProps) {
  return (
    <nav
      aria-label="Secciones de la prediccion"
      className="border-b border-[var(--border)] py-4"
    >
      <div className="grid grid-cols-3 gap-2 rounded-lg bg-white/60 p-1 shadow-sm">
        {sections.map((section) => {
          const isActive = section.id === activeSection;

          return (
            <Link
              aria-current={isActive ? "page" : undefined}
              className={[
                "inline-flex min-h-10 items-center justify-center rounded-md px-2 text-center text-xs font-semibold transition sm:text-sm",
                isActive
                  ? "bg-[var(--accent)] text-white shadow-sm"
                  : "text-[var(--muted)] hover:bg-[var(--surface-strong)] hover:text-[var(--foreground)]"
              ].join(" ")}
              href={section.getHref(predictionId)}
              key={section.id}
            >
              {section.label}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
