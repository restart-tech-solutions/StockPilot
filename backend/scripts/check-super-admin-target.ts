import dotenv from "dotenv";
dotenv.config();

import mongoose from "mongoose";
import User from "../src/models/User";

const checkAccount = async (): Promise<void> => {
  try {
    const mongoUri = process.env.MONGODB_URI;

    if (!mongoUri) {
      throw new Error("MONGODB_URI is missing.");
    }

    await mongoose.connect(mongoUri);

    console.log("Database:", mongoose.connection.name);

    const user = await User.findOne({
      email: "pjpawan007@gmail.com",
    }).select("name email role isActive");

    if (!user) {
      console.log("Account not found. No changes made.");
      return;
    }

    console.log("Account verification:");
    console.log({
      name: user.name,
      email: user.email,
      currentRole: user.role,
      isActive: user.isActive,
    });

    console.log("Read-only check completed. No changes made.");
  } catch (error) {
    console.error("Verification failed:", error);
    process.exitCode = 1;
  } finally {
    await mongoose.disconnect();
  }
};

checkAccount();
