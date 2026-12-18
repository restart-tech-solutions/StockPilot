import mongoose, { Document, Schema } from "mongoose";
import {
  BillingCycle,
  SubscriptionPlan,
  SubscriptionStatus,
} from "./Subscription";

export interface ISubscriptionHistory extends Document {
  businessId: mongoose.Types.ObjectId;
  changedBy: mongoose.Types.ObjectId;
  plan: SubscriptionPlan;
  billingCycle: BillingCycle;
  status: SubscriptionStatus;
  amount: number;
  currency: string;
  startDate: Date;
  endDate?: Date;
  source: "ADMIN" | "PAYMENT";
  createdAt: Date;
}

const subscriptionHistorySchema = new Schema<ISubscriptionHistory>(
  {
    businessId: { type: Schema.Types.ObjectId, ref: "Business", required: true, index: true },
    changedBy: { type: Schema.Types.ObjectId, ref: "User", required: true },
    plan: { type: String, enum: ["FREE", "STARTER", "PRO", "ENTERPRISE"], required: true },
    billingCycle: { type: String, enum: ["MONTHLY", "YEARLY"], required: true },
    status: { type: String, enum: ["TRIAL", "ACTIVE", "PAST_DUE", "CANCELLED", "EXPIRED"], required: true },
    amount: { type: Number, required: true, min: 0 },
    currency: { type: String, required: true, uppercase: true },
    startDate: { type: Date, required: true },
    endDate: Date,
    source: { type: String, enum: ["ADMIN", "PAYMENT"], required: true },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

subscriptionHistorySchema.index({ businessId: 1, createdAt: -1 });

const SubscriptionHistory = mongoose.model<ISubscriptionHistory>(
  "SubscriptionHistory",
  subscriptionHistorySchema
);

export default SubscriptionHistory;
