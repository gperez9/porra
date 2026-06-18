"use server";

import { Prisma } from "@prisma/client";
import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/auth/guards";
import { hashPassword } from "@/auth/password";
import { passwordSchema } from "@/auth/validation";
import { updateUserPasswordForAdmin } from "@/data/repositories/admin-users.repo";

export type ChangeUserPasswordState = {
  error: string | null;
  success: string | null;
};

const initialPasswordState: ChangeUserPasswordState = {
  error: null,
  success: null
};

export async function changeUserPasswordAction(
  previousState: ChangeUserPasswordState = initialPasswordState,
  formData: FormData
): Promise<ChangeUserPasswordState> {
  void previousState;
  await requireAdmin();

  const userId = String(formData.get("userId") ?? "");
  const parsedPassword = passwordSchema.safeParse(formData.get("password"));

  if (!userId) {
    return { error: "Usuario no valido.", success: null };
  }

  if (!parsedPassword.success) {
    return {
      error: parsedPassword.error.issues[0]?.message ?? "Contraseña no valida.",
      success: null
    };
  }

  try {
    await updateUserPasswordForAdmin(
      userId,
      await hashPassword(parsedPassword.data)
    );
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2025"
    ) {
      return { error: "Usuario no encontrado.", success: null };
    }

    throw error;
  }

  revalidatePath("/admin/users");
  return { error: null, success: "Contraseña actualizada." };
}
