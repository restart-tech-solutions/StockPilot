import bcrypt from "bcryptjs";
import User from "../../models/User";
import { SUPER_ADMIN_EMAIL } from "../../constants/superAdmin";

function getBootstrapPassword(): string {
  const password = process.env.SUPER_ADMIN_BOOTSTRAP_PASSWORD;
  if (!password) {
    throw new Error("SUPER_ADMIN_BOOTSTRAP_PASSWORD is required.");
  }
  if (password.length < 8) {
    throw new Error("SUPER_ADMIN_BOOTSTRAP_PASSWORD must be at least 8 characters.");
  }
  return password;
}

export async function bootstrapSuperAdmin(): Promise<void> {
  const forcePasswordReset = process.env.SUPER_ADMIN_FORCE_PASSWORD_RESET;
  if (
    forcePasswordReset !== undefined &&
    forcePasswordReset !== "true" &&
    forcePasswordReset !== "false"
  ) {
    throw new Error("SUPER_ADMIN_FORCE_PASSWORD_RESET must be true or false.");
  }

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

    if (forcePasswordReset === "true") {
      const password = getBootstrapPassword();
      const result = await User.updateOne(
        { _id: existingAccount._id, email: SUPER_ADMIN_EMAIL, role: "SUPER_ADMIN" },
        {
          $set: {
            password: await bcrypt.hash(password, 12),
            isActive: true,
            mustChangePassword: true,
          },
        }
      );
      if (result.matchedCount !== 1) {
        throw new Error("The Super Admin account changed during password reset.");
      }
      console.info("The Super Admin bootstrap password was reset.");
    }

    return;
  }

  const password = process.env.SUPER_ADMIN_BOOTSTRAP_PASSWORD;
  if (!password) {
    if (
      process.env.NODE_ENV !== "development" &&
      process.env.NODE_ENV !== "test"
    ) {
      throw new Error("SUPER_ADMIN_BOOTSTRAP_PASSWORD is required until the Super Admin account is seeded.");
    }

    console.warn(
      "Super Admin bootstrap skipped: SUPER_ADMIN_BOOTSTRAP_PASSWORD is not configured."
    );
    return;
  }

  const bootstrapPassword = getBootstrapPassword();

  await User.create({
    name: "Super Admin",
    email: SUPER_ADMIN_EMAIL,
    password: await bcrypt.hash(bootstrapPassword, 12),
    role: "SUPER_ADMIN",
    isActive: true,
    mustChangePassword: true,
  });

  console.info("The Super Admin bootstrap account was created.");
}
