import mongoose, { Document, Schema } from "mongoose";

export interface IPlatformAuditLog extends Document {
  actorUserId: mongoose.Types.ObjectId;
  action: string;
  resourceType: string;
  resourceId?: string;
  summary: string;
  createdAt: Date;
}

const platformAuditLogSchema = new Schema<IPlatformAuditLog>(
  {
    actorUserId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      immutable: true,
    },
    action: { type: String, required: true, trim: true, maxlength: 100, immutable: true },
    resourceType: { type: String, required: true, trim: true, maxlength: 80, immutable: true },
    resourceId: { type: String, trim: true, maxlength: 120, immutable: true },
    summary: { type: String, required: true, trim: true, maxlength: 500, immutable: true },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

platformAuditLogSchema.index({ createdAt: -1 });

const PlatformAuditLog = mongoose.model<IPlatformAuditLog>(
  "PlatformAuditLog",
  platformAuditLogSchema
);

export default PlatformAuditLog;
