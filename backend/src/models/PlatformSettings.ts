import mongoose, { Document, Schema } from "mongoose";

export interface IPlatformSettings extends Document {
  key: "platform";
  platformName: string;
  platformEmail: string;
  defaultTrialDays: number;
  maintenanceMode: boolean;
  allowBusinessRegistration: boolean;
  subscriptionPricing?: Record<
    string,
    { monthlyPrice: number; yearlyPrice: number }
  >;
  updatedAt: Date;
}

const priceSchema = new Schema(
  {
    monthlyPrice: { type: Number, min: 0 },
    yearlyPrice: { type: Number, min: 0 },
  },
  { _id: false }
);

const subscriptionPricingSchema = new Schema(
  {
    FREE: priceSchema,
    STARTER: priceSchema,
    PRO: priceSchema,
    ENTERPRISE: priceSchema,
  },
  { _id: false }
);

const platformSettingsSchema = new Schema<IPlatformSettings>(
  {
    key: { type: String, enum: ["platform"], default: "platform", unique: true },
    platformName: { type: String, required: true, trim: true, maxlength: 100 },
    platformEmail: { type: String, trim: true, lowercase: true, default: "" },
    defaultTrialDays: { type: Number, required: true, min: 0, max: 90, default: 14 },
    maintenanceMode: { type: Boolean, default: false },
    allowBusinessRegistration: { type: Boolean, default: true },
    subscriptionPricing: { type: subscriptionPricingSchema },
  },
  { timestamps: true }
);

const PlatformSettings = mongoose.model<IPlatformSettings>(
  "PlatformSettings",
  platformSettingsSchema
);

export default PlatformSettings;
