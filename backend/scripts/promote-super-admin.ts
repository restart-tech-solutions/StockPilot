import dotenv from "dotenv";
dotenv.config();

import mongoose from "mongoose";
import User from "../src/models/User";

const promoteSuperAdmin = async (): Promise<void> => {
  try {
    const mongoUri = process.env.MONGODB_URI;

    if (!mongoUri) {
      throw new Error("MONGODB_URI is missing.");
    }

    await mongoose.connect(mongoUri);

    const databaseName = mongoose.connection.name;

    if (databaseName !== "test") {
      throw new Error(
        `Unexpected database: ${databaseName}. No changes made.`
      );
    }

    const result = await User.updateOne(
      {
        email: "pjpawan007@gmail.com",
        role: "BUSINESS_OWNER",
        isActive: true,
      },
      {
        $set: { role: "SUPER_ADMIN" },
      }
    );

    if (result.modifiedCount !== 1) {
      console.log("No account was modified.");
      console.log("Check the account's current role and status.");
      return;
    }

    const user = await User.findOne({
      email: "pjpawan007@gmail.com",
    }).select("name email role isActive");

    console.log("Super Admin account updated:");
    console.log({
      name: user?.name,
      email: user?.email,
      role: user?.role,
      isActive: user?.isActive,
    });
  } catch (error) {
    console.error("Super Admin promotion failed:", error);
    process.exitCode = 1;
  } finally {
    await mongoose.disconnect();
  }
};

promoteSuperAdmin();
