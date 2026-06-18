import { db } from "@/data/db";

export async function findUsersForAdminManagement() {
  return db.user.findMany({
    orderBy: [{ role: "desc" }, { username: "asc" }],
    select: {
      id: true,
      username: true,
      role: true,
      createdAt: true,
      updatedAt: true,
      predictions: {
        orderBy: [{ updatedAt: "desc" }, { createdAt: "desc" }],
        select: {
          id: true,
          name: true,
          status: true,
          updatedAt: true,
          createdAt: true,
          _count: {
            select: { predictedResults: true }
          }
        }
      }
    }
  });
}

export async function updateUserPasswordForAdmin(
  userId: string,
  passwordHash: string
) {
  return db.user.update({
    where: { id: userId },
    data: { passwordHash },
    select: { id: true }
  });
}
