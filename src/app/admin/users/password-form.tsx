"use client";

import { useActionState } from "react";
import {
  changeUserPasswordAction,
  type ChangeUserPasswordState
} from "./actions";

type AdminPasswordFormProps = {
  userId: string;
  username: string;
};

const initialState: ChangeUserPasswordState = {
  error: null,
  success: null
};

export function AdminPasswordForm({
  userId,
  username
}: AdminPasswordFormProps) {
  const [state, formAction, isPending] = useActionState(
    changeUserPasswordAction,
    initialState
  );
  const feedbackId = `password-feedback-${userId}`;

  return (
    <form action={formAction} className="mt-4 grid gap-3">
      <input name="userId" type="hidden" value={userId} />
      <label className="grid gap-2 text-sm font-medium">
        Nueva contraseña para {username}
        <input
          aria-describedby={
            state.error || state.success ? feedbackId : undefined
          }
          aria-invalid={state.error ? "true" : undefined}
          autoComplete="new-password"
          className="field-input"
          maxLength={128}
          minLength={8}
          name="password"
          required
          type="password"
        />
      </label>

      {state.error ? (
        <p
          aria-live="polite"
          className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700"
          id={feedbackId}
        >
          {state.error}
        </p>
      ) : null}

      {state.success ? (
        <p
          aria-live="polite"
          className="rounded-md border border-green-200 bg-green-50 px-3 py-2 text-sm text-green-700"
          id={feedbackId}
        >
          {state.success}
        </p>
      ) : null}

      <button
        className="action-primary w-full disabled:cursor-wait disabled:opacity-70 sm:w-auto sm:justify-self-start"
        disabled={isPending}
        type="submit"
      >
        {isPending ? "Guardando..." : "Cambiar contraseña"}
      </button>
    </form>
  );
}
