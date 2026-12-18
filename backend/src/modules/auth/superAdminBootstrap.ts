import bcrypt from "bcryptjs";
import User from "../../models/User";
import { SUPER_ADMIN_EMAIL } from "../../constants/superAdmin";

export async function bootstrapSuperAdmin(): Promise<void> {
  const existingAdmins = await User.find({ role: "SUPER_ADMIN" })
    .select("_id email")
    .lean();

  if (
    existingAdmins.length > 1 ||
    existingAdmins.some(
      (user) => user.email.trim().toLowerCase() !== SUPER_ADMIN_EMAIL
    )
  ) {
    throw new Error("Database contains an invalid Super Admin account configuration.");
  }

  const existingAccount = await User.findOne({ email: SUPER_ADMIN_EMAIL })
    .select("_id role")
    .lean();

  if (existingAccount) {
    if (existingAccount.role !== "SUPER_ADMIN") {
      throw new Error(
        "The reserved Super Admin email is already assigned to a non-admin account."
      );
    }

    return;
  }

  const password = process.env.SUPER_ADMIN_BOOTSTRAP_PASSWORD;
  if (!password) {
    if (process.env.NODE_ENV === "production") {
      throw new Error(
        "SUPER_ADMIN_BOOTSTRAP_PASSWORD is required until the Super Admin account is seeded."
      );
    }

    console.warn(
      "Super Admin bootstrap skipped: SUPER_ADMIN_BOOTSTRAP_PASSWORD is not configured."
    );
    return;
  }

  if (password.length < 8) {
    throw new Error("SUPER_ADMIN_BOOTSTRAP_PASSWORD must be at least 8 characters.");
  }

  await User.create({
    name: "Super Admin",
    email: SUPER_ADMIN_EMAIL,
    password: await bcrypt.hash(password, 12),
    role: "SUPER_ADMIN",
    isActive: true,
    mustChangePassword: true,
  });

  console.info("The Super Admin bootstrap account was created.");
}
