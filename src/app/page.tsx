import { redirect } from "next/navigation";
import { getCurrentUser } from "@/auth/session";

export default async function HomePage() {
  const user = await getCurrentUser();

  redirect(user ? "/dashboard" : "/login");
}
