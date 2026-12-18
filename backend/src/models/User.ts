
import mongoose, { Document, Schema } from "mongoose";
import { SUPER_ADMIN_EMAIL } from "../constants/superAdmin";

export type UserRole =
  | "SUPER_ADMIN"
  | "BUSINESS_OWNER"
  | "INVENTORY_MANAGER"
  | "SALES_EMPLOYEE"
  | "ACCOUNTANT";

export interface IUser extends Document {
  name: string;
  email: string;
  password: string;
  firebaseUid?: string;
  role: UserRole;
  isActive: boolean;
  mustChangePassword: boolean;
  lastLoginAt?: Date;
}

const userSchema = new Schema<IUser>(
  {
    name: {
      type: String,
      required: true,
      trim: true,
    },

    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },

    password: {
      type: String,
      required: true,
      select: false,
    },

    firebaseUid: {
      type: String,
      sparse: true,
      unique: true,
    },

    role: {
      type: String,
      enum: [
        "SUPER_ADMIN",
        "BUSINESS_OWNER",
        "INVENTORY_MANAGER",
        "SALES_EMPLOYEE",
        "ACCOUNTANT",
      ],
      required: true,
    },

    isActive: {
      type: Boolean,
      default: true,
    },
    mustChangePassword: {
      type: Boolean,
      default: false,
    },
    lastLoginAt: Date,
  },
  {
    timestamps: true,
  }
);

userSchema.pre("validate", function () {
  if (
    this.role === "SUPER_ADMIN" &&
    this.email?.trim().toLowerCase() !== SUPER_ADMIN_EMAIL
  ) {
    this.invalidate("email", "Only the configured Super Admin email may use this role.");
  }
});

userSchema.index(
  { role: 1 },
  {
    unique: true,
    partialFilterExpression: { role: "SUPER_ADMIN" },
  }
);

const User = mongoose.model<IUser>("User", userSchema);

export default User;
