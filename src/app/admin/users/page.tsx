import Link from "next/link";
import { Home, KeyRound, ShieldCheck, UserCog } from "lucide-react";
import { requireAdmin } from "@/auth/guards";
import { findUsersForAdminManagement } from "@/data/repositories/admin-users.repo";
import { getPredictionStatusLabelFromResultCount } from "@/domain/predictions/dashboardSummary";
import { AdminPasswordForm } from "./password-form";

export default async function AdminUsersPage() {
  const admin = await requireAdmin();
  const users = await findUsersForAdminManagement();

  return (
    <main className="app-shell flex max-w-6xl flex-col">
      <header className="page-header">
        <div>
          <Link
            className="text-sm font-semibold text-[var(--accent-strong)]"
            href="/dashboard"
          >
            Dashboard
          </Link>
          <h1 className="mt-2 text-3xl font-bold">Gestión de usuarios</h1>
          <p className="mt-2 text-sm leading-6 text-[var(--muted)]">
            Admin: {admin.username}. Cambia contraseñas y revisa las
            predicciones guardadas por cada usuario.
          </p>
        </div>
        <div className="page-actions">
          <Link
            className="action-secondary min-h-10 w-full px-3 sm:w-auto"
            href="/dashboard"
          >
            <Home aria-hidden="true" size={17} />
            Pantalla principal
          </Link>
          <div className="icon-tile size-11">
            <UserCog aria-hidden="true" size={24} />
          </div>
        </div>
      </header>

      <section className="grid gap-5 py-6">
        {users.map((user) => (
          <article className="panel rounded-lg p-5" key={user.id}>
            <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-xl font-bold">@{user.username}</h2>
                  <span className="status-pill">
                    <ShieldCheck aria-hidden="true" size={13} />
                    {user.role}
                  </span>
                </div>
                <p className="mt-2 text-sm leading-6 text-[var(--muted)]">
                  Predicciones:{" "}
                  <span className="font-semibold">
                    {user.predictions.length}
                  </span>
                </p>
              </div>
              <div className="icon-tile size-10">
                <KeyRound aria-hidden="true" size={20} />
              </div>
            </div>

            <div className="mt-5 grid gap-5 lg:grid-cols-[22rem_1fr]">
              <div className="rounded-lg border border-[var(--border)] bg-white/55 p-4">
                <h3 className="font-bold">Cambiar contraseña</h3>
                <p className="mt-2 text-sm leading-6 text-[var(--muted)]">
                  La nueva contraseña deberá tener al menos 8 caracteres.
                </p>
                <AdminPasswordForm userId={user.id} username={user.username} />
              </div>

              <div className="rounded-lg border border-[var(--border)] bg-white/55 p-4">
                <h3 className="font-bold">Predicciones</h3>
                {user.predictions.length > 0 ? (
                  <ul className="mt-4 grid gap-3">
                    {user.predictions.map((prediction) => (
                      <li
                        className="rounded-md bg-[var(--surface)] p-3 shadow-sm"
                        key={prediction.id}
                      >
                        <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
                          <div>
                            <p className="font-semibold">{prediction.name}</p>
                            <p className="mt-1 text-sm text-[var(--muted)]">
                              Estado:{" "}
                              {getPredictionStatusLabelFromResultCount(
                                prediction._count.predictedResults
                              )}
                            </p>
                          </div>
                          <span className="status-pill">
                            {prediction._count.predictedResults} resultados
                          </span>
                        </div>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="mt-3 text-sm leading-6 text-[var(--muted)]">
                    Este usuario todavía no tiene predicciones.
                  </p>
                )}
              </div>
            </div>
          </article>
        ))}
      </section>
    </main>
  );
}
