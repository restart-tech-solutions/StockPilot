import { Request, Response } from "express";
import mongoose from "mongoose";
import { AuthenticatedRequest } from "../../middleware/auth.middleware";
import Business, { IBusiness } from "../../models/Business";
import Membership from "../../models/Membership";
import User, { IUser, UserRole } from "../../models/User";
import Product from "../../models/Product";
import InventoryBalance from "../../models/InventoryBalance";
import InventoryMovement from "../../models/InventoryMovement";
import SalesOrder from "../../models/SalesOrder";
import Subscription, {
  BillingCycle,
  SubscriptionPlan,
  SubscriptionStatus,
} from "../../models/Subscription";
import SubscriptionHistory from "../../models/SubscriptionHistory";
import Payment from "../../models/Payment";
import PlatformAuditLog from "../../models/PlatformAuditLog";
import PlatformSettings from "../../models/PlatformSettings";
import { getConfiguredSubscriptionPlans } from "../subscriptions/subscription.plans";
import { SUPER_ADMIN_EMAIL } from "../../constants/superAdmin";
import { invalidatePlatformSettingsCache } from "../../services/platformSettingsCache";

const businessStatuses = ["ACTIVE", "INACTIVE", "SUSPENDED"] as const;
const subscriptionStatuses: SubscriptionStatus[] = [
  "TRIAL",
  "ACTIVE",
  "PAST_DUE",
  "CANCELLED",
  "EXPIRED",
];
const plans: SubscriptionPlan[] = ["FREE", "STARTER", "PRO", "ENTERPRISE"];
const cycles: BillingCycle[] = ["MONTHLY", "YEARLY"];

function queryString(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function pagination(req: Request) {
  const page = Number(req.query.page ?? 1);
  const limit = Number(req.query.limit ?? 20);
  if (
    !Number.isInteger(page) ||
    page < 1 ||
    !Number.isInteger(limit) ||
    limit < 1 ||
    limit > 100
  ) {
    return null;
  }
  return { page, limit, skip: (page - 1) * limit };
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function sendInvalidPagination(res: Response): void {
  res.status(400).json({
    success: false,
    message: "Invalid pagination parameters.",
  });
}

async function recordActivity(
  req: AuthenticatedRequest,
  action: string,
  resourceType: string,
  resourceId: string,
  summary: string
): Promise<void> {
  if (!req.user?.userId) {
    throw new Error("Authenticated Super Admin identity is required.");
  }
  await PlatformAuditLog.create({
    actorUserId: req.user.userId,
    action,
    resourceType,
    resourceId,
    summary,
  });
}

function monthStart(offset: number, now: Date): Date {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + offset, 1));
}

function monthLabel(date: Date): string {
  return date.toISOString().slice(0, 7);
}

export const getAdminOverview = async (
  _req: AuthenticatedRequest,
  res: Response
): Promise<void> => {
  try {
    const now = new Date();
    const start = monthStart(-11, now);
    const end = monthStart(1, now);

    const [
      totalBusinesses,
      activeBusinesses,
      inactiveBusinesses,
      suspendedBusinesses,
      totalUsers,
      totalProducts,
      totalOrders,
      activeSubscriptions,
      expiredSubscriptions,
      capturedRevenue,
      monthlyRegistrations,
      recentBusinesses,
      recentActivities,
    ] = await Promise.all([
      Business.countDocuments(),
      Business.countDocuments({
        $or: [{ status: "ACTIVE" }, { status: { $exists: false } }],
      }),
      Business.countDocuments({ status: "INACTIVE" }),
      Business.countDocuments({ status: "SUSPENDED" }),
      User.countDocuments({ role: { $ne: "SUPER_ADMIN" } }),
      Product.countDocuments(),
      SalesOrder.countDocuments(),
      Subscription.countDocuments({
        status: { $in: ["ACTIVE", "TRIAL"] },
        $or: [{ endDate: { $exists: false } }, { endDate: null }, { endDate: { $gt: now } }],
      }),
      Subscription.countDocuments({
        $or: [
          { status: "EXPIRED" },
          { endDate: { $lte: now }, status: { $in: ["ACTIVE", "TRIAL"] } },
        ],
      }),
      Payment.aggregate([
        { $match: { status: "CAPTURED" } },
        {
          $group: {
            _id: "$currency",
            amount: { $sum: "$amount" },
            payments: { $sum: 1 },
          },
        },
        { $sort: { _id: 1 } },
      ]),
      Business.aggregate([
        { $match: { createdAt: { $gte: start, $lt: end } } },
        {
          $group: {
            _id: { $dateToString: { format: "%Y-%m", date: "$createdAt", timezone: "UTC" } },
            count: { $sum: 1 },
          },
        },
        { $sort: { _id: 1 } },
      ]),
      Business.find()
        .sort({ createdAt: -1 })
        .limit(5)
        .select("businessName contactDetails status createdAt ownerId")
        .populate("ownerId", "name email")
        .lean(),
      PlatformAuditLog.find()
        .sort({ createdAt: -1 })
        .limit(8)
        .populate("actorUserId", "name email")
        .lean(),
    ]);

    const monthlyBusinessRegistrations = Array.from({ length: 12 }, (_, index) => {
      const month = monthLabel(monthStart(index - 11, now));
      const record = monthlyRegistrations.find((item) => item._id === month);
      return { month, registrations: record?.count ?? 0 };
    });

    res.status(200).json({
      success: true,
      overview: {
        totalBusinesses,
        activeBusinesses,
        inactiveBusinesses,
        suspendedBusinesses,
        totalUsers,
        totalProducts,
        totalOrders,
        activeSubscriptions,
        expiredSubscriptions,
        platformSubscriptionRevenue: capturedRevenue,
        monthlyBusinessRegistrations,
      },
      recentBusinesses,
      recentActivities,
      revenueDefinition:
        "Captured StockPilot subscription payments only; business sales are excluded. Totals are grouped by currency.",
    });
  } catch (error) {
    console.error("Admin Overview Error:", error);
    res.status(500).json({
      success: false,
      message: "Failed to load Super Admin dashboard.",
    });
  }
};

export const listAdminBusinesses = async (
  req: Request,
  res: Response
): Promise<void> => {
  const paging = pagination(req);
  if (!paging) return sendInvalidPagination(res);

  const status = queryString(req.query.status).toUpperCase();
  if (status && status !== "ALL" && !businessStatuses.includes(status as typeof businessStatuses[number])) {
    res.status(400).json({ success: false, message: "Invalid business status filter." });
    return;
  }

  try {
    const search = queryString(req.query.search);
    const filter: mongoose.QueryFilter<IBusiness> = {};

    if (status && status !== "ALL") {
      if (status === "ACTIVE") {
        filter.$or = [{ status: "ACTIVE" }, { status: { $exists: false } }];
      } else {
        filter.status = status as typeof businessStatuses[number];
      }
    }

    if (search) {
      const regex = new RegExp(escapeRegex(search), "i");
      const matchingOwners = await User.find({
        $or: [{ name: regex }, { email: regex }],
      }).select("_id");
      const ownerIds = matchingOwners.map((owner) => owner._id);
      filter.$and = [
        ...(filter.$and ?? []),
        {
          $or: [
            { businessName: regex },
            { "contactDetails.email": regex },
            { ownerId: { $in: ownerIds } },
          ],
        },
      ];
    }

    const [total, businesses] = await Promise.all([
      Business.countDocuments(filter),
      Business.find(filter)
        .select("businessName ownerId contactDetails category location currency status createdAt")
        .populate("ownerId", "name email isActive")
        .sort({ createdAt: -1, _id: -1 })
        .skip(paging.skip)
        .limit(paging.limit)
        .lean(),
    ]);

    const businessIds = businesses.map((business) => business._id);
    const subscriptions = await Subscription.find({ businessId: { $in: businessIds } })
      .select("businessId plan status billingCycle amount currency endDate")
      .lean();
    const subscriptionsByBusiness = new Map(
      subscriptions.map((subscription) => [subscription.businessId.toString(), subscription])
    );

    res.status(200).json({
      success: true,
      businesses: businesses.map((business) => ({
        ...business,
        status: business.status ?? "ACTIVE",
        subscription: subscriptionsByBusiness.get(business._id.toString()) ?? null,
      })),
      pagination: { total, page: paging.page, limit: paging.limit, totalPages: Math.ceil(total / paging.limit) },
    });
  } catch (error) {
    console.error("Admin Business List Error:", error);
    res.status(500).json({ success: false, message: "Failed to list businesses." });
  }
};

export const getAdminBusiness = async (
  req: Request,
  res: Response
): Promise<void> => {
  const businessId = queryString(req.params.businessId);
  if (!mongoose.Types.ObjectId.isValid(businessId)) {
    res.status(400).json({ success: false, message: "Invalid business ID." });
    return;
  }

  try {
    const business = await Business.findById(businessId)
      .select("businessName ownerId contactDetails category location currency status createdAt")
      .populate("ownerId", "name email isActive createdAt lastLoginAt")
      .lean();
    if (!business) {
      res.status(404).json({ success: false, message: "Business not found." });
      return;
    }

    const [
      subscription,
      users,
      totalProducts,
      totalInventoryBalances,
      totalInventoryMovements,
      totalOrders,
      sales,
      recentOrders,
      products,
      inventoryBalances,
      recentInventoryMovements,
    ] = await Promise.all([
      Subscription.findOne({ businessId }).lean(),
      Membership.find({ businessId })
        .populate("userId", "name email role isActive lastLoginAt createdAt")
        .sort({ createdAt: -1 })
        .limit(100)
        .lean(),
      Product.countDocuments({ businessId }),
      InventoryBalance.countDocuments({ businessId }),
      InventoryMovement.countDocuments({ businessId }),
      SalesOrder.countDocuments({ businessId }),
      SalesOrder.aggregate([
        { $match: { businessId: new mongoose.Types.ObjectId(businessId), status: "COMPLETED" } },
        { $group: { _id: null, total: { $sum: "$totalAmount" }, count: { $sum: 1 } } },
      ]),
      SalesOrder.find({ businessId })
        .select("salesOrderNumber customerName totalAmount status createdAt completedAt")
        .sort({ createdAt: -1 })
        .limit(10)
        .lean(),
      Product.find({ businessId })
        .select("productName sku barcode brand currentStock minimumStockThreshold sellingPrice")
        .populate("category", "categoryName")
        .sort({ createdAt: -1 })
        .limit(50)
        .lean(),
      InventoryBalance.find({ businessId })
        .select("productId warehouseId availableQuantity reservedQuantity updatedAt")
        .populate("productId", "productName sku")
        .populate("warehouseId", "warehouseName")
        .sort({ updatedAt: -1 })
        .limit(50)
        .lean(),
      InventoryMovement.find({ businessId })
        .select("productId warehouseId movementType quantity previousStock newStock referenceType createdAt")
        .populate("productId", "productName sku")
        .populate("warehouseId", "warehouseName")
        .sort({ createdAt: -1 })
        .limit(20)
        .lean(),
    ]);

    res.status(200).json({
      success: true,
      business: { ...business, status: business.status ?? "ACTIVE" },
      subscription,
      users,
      metrics: {
        totalUsers: await Membership.countDocuments({ businessId }),
        totalProducts,
        totalInventoryBalances,
        totalInventoryMovements,
        totalOrders,
        completedSalesRevenue: sales[0]?.total ?? 0,
        completedSalesOrders: sales[0]?.count ?? 0,
      },
      recentOrders,
      products,
      inventoryBalances,
      recentInventoryMovements,
      salesRevenueDefinition:
        "Completed business SalesOrders only; this is not StockPilot subscription revenue.",
    });
  } catch (error) {
    console.error("Admin Business Detail Error:", error);
    res.status(500).json({ success: false, message: "Failed to load business details." });
  }
};

export const updateAdminBusinessStatus = async (
  req: AuthenticatedRequest,
  res: Response
): Promise<void> => {
  const businessId = queryString(req.params.businessId);
  const status = queryString(req.body?.status).toUpperCase();
  if (!mongoose.Types.ObjectId.isValid(businessId)) {
    res.status(400).json({ success: false, message: "Invalid business ID." });
    return;
  }
  if (!businessStatuses.includes(status as typeof businessStatuses[number])) {
    res.status(400).json({ success: false, message: "Status must be ACTIVE, INACTIVE or SUSPENDED." });
    return;
  }

  try {
    const business = await Business.findByIdAndUpdate(
      businessId,
      { $set: { status } },
      { new: true, runValidators: true }
    ).select("businessName status");

    if (!business) {
      res.status(404).json({ success: false, message: "Business not found." });
      return;
    }

    await recordActivity(
      req,
      `BUSINESS_${status}`,
      "BUSINESS",
      businessId,
      `${business.businessName} was set to ${status.toLowerCase()}.`
    );
    res.status(200).json({ success: true, business });
  } catch (error) {
    console.error("Admin Business Status Error:", error);
    res.status(500).json({ success: false, message: "Failed to update business status." });
  }
};

export const listAdminUsers = async (
  req: Request,
  res: Response
): Promise<void> => {
  const paging = pagination(req);
  if (!paging) return sendInvalidPagination(res);

  const status = queryString(req.query.status).toUpperCase();
  const role = queryString(req.query.role).toUpperCase();
  const businessId = queryString(req.query.businessId);
  if (status && status !== "ALL" && !["ACTIVE", "INACTIVE"].includes(status)) {
    res.status(400).json({ success: false, message: "Invalid user status filter." });
    return;
  }
  if (role && role !== "ALL" && !["BUSINESS_OWNER", "INVENTORY_MANAGER", "SALES_EMPLOYEE", "ACCOUNTANT"].includes(role)) {
    res.status(400).json({ success: false, message: "Invalid user role filter." });
    return;
  }
  if (businessId && !mongoose.Types.ObjectId.isValid(businessId)) {
    res.status(400).json({ success: false, message: "Invalid business ID." });
    return;
  }

  try {
    const filter: mongoose.QueryFilter<IUser> = { role: { $ne: "SUPER_ADMIN" } };
    if (status && status !== "ALL") filter.isActive = status === "ACTIVE";
    if ((role && role !== "ALL") || businessId) {
      const membershipFilter: Record<string, unknown> = {};
      if (businessId) membershipFilter.businessId = businessId;
      if (role && role !== "ALL") membershipFilter.role = role;
      const memberships = await Membership.find(membershipFilter).select("userId");
      filter._id = { $in: memberships.map((membership) => membership.userId) };
    }
    const search = queryString(req.query.search);
    if (search) {
      const regex = new RegExp(escapeRegex(search), "i");
      filter.$or = [{ name: regex }, { email: regex }];
    }

    const [total, users] = await Promise.all([
      User.countDocuments(filter),
      User.find(filter)
        .select("name email role isActive createdAt updatedAt lastLoginAt")
        .sort({ createdAt: -1, _id: -1 })
        .skip(paging.skip)
        .limit(paging.limit)
        .lean(),
    ]);

    const userIds = users.map((user) => user._id);
    const memberships = await Membership.find({ userId: { $in: userIds } })
      .populate("businessId", "businessName status")
      .select("userId businessId role status isActive")
      .lean();
    const membershipByUser = new Map<string, typeof memberships>();
    for (const membership of memberships) {
      const userId = membership.userId.toString();
      const current = membershipByUser.get(userId) ?? [];
      current.push(membership);
      membershipByUser.set(userId, current);
    }

    res.status(200).json({
      success: true,
      users: users.map((user) => ({
        ...user,
        memberships: membershipByUser.get(user._id.toString()) ?? [],
      })),
      pagination: { total, page: paging.page, limit: paging.limit, totalPages: Math.ceil(total / paging.limit) },
    });
  } catch (error) {
    console.error("Admin User List Error:", error);
    res.status(500).json({ success: false, message: "Failed to list users." });
  }
};

export const updateAdminUserStatus = async (
  req: AuthenticatedRequest,
  res: Response
): Promise<void> => {
  const userId = queryString(req.params.userId);
  const isActive = req.body?.isActive;
  if (!mongoose.Types.ObjectId.isValid(userId)) {
    res.status(400).json({ success: false, message: "Invalid user ID." });
    return;
  }
  if (typeof isActive !== "boolean") {
    res.status(400).json({ success: false, message: "isActive must be a boolean." });
    return;
  }
  if (userId === req.user?.userId) {
    res.status(400).json({ success: false, message: "You cannot deactivate your own account." });
    return;
  }

  try {
    const user = await User.findOneAndUpdate(
      { _id: userId, role: { $ne: "SUPER_ADMIN" } },
      { $set: { isActive } },
      { new: true, runValidators: true }
    ).select("name email role isActive lastLoginAt createdAt");
    if (!user) {
      res.status(404).json({ success: false, message: "User not found." });
      return;
    }

    await recordActivity(
      req,
      isActive ? "USER_ACTIVATED" : "USER_DEACTIVATED",
      "USER",
      userId,
      `${user.email} was ${isActive ? "activated" : "deactivated"}.`
    );
    res.status(200).json({ success: true, user });
  } catch (error) {
    console.error("Admin User Status Error:", error);
    res.status(500).json({ success: false, message: "Failed to update user status." });
  }
};

export const listAdminSubscriptions = async (
  req: Request,
  res: Response
): Promise<void> => {
  const paging = pagination(req);
  if (!paging) return sendInvalidPagination(res);
  const status = queryString(req.query.status).toUpperCase();
  const plan = queryString(req.query.plan).toUpperCase();
  if (status && status !== "ALL" && !subscriptionStatuses.includes(status as SubscriptionStatus)) {
    res.status(400).json({ success: false, message: "Invalid subscription status filter." });
    return;
  }
  if (plan && plan !== "ALL" && !plans.includes(plan as SubscriptionPlan)) {
    res.status(400).json({ success: false, message: "Invalid subscription plan filter." });
    return;
  }

  try {
    const filter: Record<string, unknown> = {};
    if (status && status !== "ALL") {
      if (status === "EXPIRED") {
        filter.$or = [
          { status: "EXPIRED" },
          {
            status: { $in: ["ACTIVE", "TRIAL"] },
            endDate: { $lte: new Date() },
          },
        ];
      } else {
        filter.status = status;
      }
    }
    if (plan && plan !== "ALL") filter.plan = plan;
    const search = queryString(req.query.search);
    if (search) {
      const regex = new RegExp(escapeRegex(search), "i");
      const businesses = await Business.find({
        $or: [{ businessName: regex }, { "contactDetails.email": regex }],
      }).select("_id");
      filter.businessId = { $in: businesses.map((business) => business._id) };
    }

    const [total, subscriptions, configuredPlans] = await Promise.all([
      Subscription.countDocuments(filter),
      Subscription.find(filter)
        .populate({
          path: "businessId",
          select: "businessName status ownerId createdAt",
          populate: { path: "ownerId", select: "name email" },
        })
        .sort({ updatedAt: -1, _id: -1 })
        .skip(paging.skip)
        .limit(paging.limit)
        .lean(),
      getConfiguredSubscriptionPlans(),
    ]);
    res.status(200).json({
      success: true,
      subscriptions: subscriptions.map((subscription) => ({
        ...subscription,
        effectiveStatus:
          subscription.endDate &&
          subscription.endDate <= new Date() &&
          ["ACTIVE", "TRIAL"].includes(subscription.status)
            ? "EXPIRED"
            : subscription.status,
      })),
      plans: Object.entries(configuredPlans).map(([id, config]) => ({ id, ...config })),
      pagination: { total, page: paging.page, limit: paging.limit, totalPages: Math.ceil(total / paging.limit) },
    });
  } catch (error) {
    console.error("Admin Subscription List Error:", error);
    res.status(500).json({ success: false, message: "Failed to list subscriptions." });
  }
};

export const getAdminSubscriptionHistory = async (
  req: Request,
  res: Response
): Promise<void> => {
  const businessId = queryString(req.params.businessId);
  if (!mongoose.Types.ObjectId.isValid(businessId)) {
    res.status(400).json({ success: false, message: "Invalid business ID." });
    return;
  }
  try {
    const history = await SubscriptionHistory.find({ businessId })
      .populate("changedBy", "name email")
      .sort({ createdAt: -1 })
      .limit(100)
      .lean();
    res.status(200).json({ success: true, history });
  } catch (error) {
    console.error("Admin Subscription History Error:", error);
    res.status(500).json({ success: false, message: "Failed to load subscription history." });
  }
};

export const updateAdminSubscription = async (
  req: AuthenticatedRequest,
  res: Response
): Promise<void> => {
  const businessId = queryString(req.params.businessId);
  if (!mongoose.Types.ObjectId.isValid(businessId)) {
    res.status(400).json({ success: false, message: "Invalid business ID." });
    return;
  }

  const body = req.body ?? {};
  const allowedFields = ["plan", "billingCycle", "status", "amount", "trialDays"];
  if (Object.keys(body).some((field) => !allowedFields.includes(field))) {
    res.status(400).json({ success: false, message: "Unsupported subscription fields." });
    return;
  }
  if (body.plan !== undefined && !plans.includes(body.plan)) {
    res.status(400).json({ success: false, message: "Invalid subscription plan." });
    return;
  }
  if (body.billingCycle !== undefined && !cycles.includes(body.billingCycle)) {
    res.status(400).json({ success: false, message: "Billing cycle must be MONTHLY or YEARLY." });
    return;
  }
  if (body.status !== undefined && !subscriptionStatuses.includes(body.status)) {
    res.status(400).json({ success: false, message: "Invalid subscription status." });
    return;
  }
  if (
    body.amount !== undefined &&
    (typeof body.amount !== "number" || !Number.isFinite(body.amount) || body.amount < 0)
  ) {
    res.status(400).json({ success: false, message: "Amount must be a non-negative number." });
    return;
  }
  if (
    body.trialDays !== undefined &&
    (!Number.isInteger(body.trialDays) || body.trialDays < 0 || body.trialDays > 90)
  ) {
    res.status(400).json({ success: false, message: "Trial days must be between 0 and 90." });
    return;
  }

  try {
    const business = await Business.findById(businessId).select("_id businessName");
    if (!business) {
      res.status(404).json({ success: false, message: "Business not found." });
      return;
    }

    const current = await Subscription.findOne({ businessId });
    const plan = (body.plan ?? current?.plan ?? "FREE") as SubscriptionPlan;
    const billingCycle = (body.billingCycle ?? current?.billingCycle ?? "MONTHLY") as BillingCycle;
    const status = (body.status ?? current?.status ?? "ACTIVE") as SubscriptionStatus;
    const planConfiguration = (await getConfiguredSubscriptionPlans())[plan];
    const configuredAmount = billingCycle === "YEARLY"
      ? planConfiguration.yearlyPrice
      : planConfiguration.monthlyPrice;
    const amount = body.amount ?? configuredAmount;
    const startDate = new Date();
    let endDate: Date | undefined;

    if (status === "TRIAL") {
      const settings = await PlatformSettings.findOne({ key: "platform" }).lean();
      const trialDays = body.trialDays ?? settings?.defaultTrialDays ?? 14;
      endDate = new Date(startDate.getTime() + trialDays * 24 * 60 * 60 * 1000);
    } else if (status === "ACTIVE" && plan !== "FREE" && plan !== "ENTERPRISE") {
      endDate = new Date(startDate);
      if (billingCycle === "YEARLY") endDate.setUTCFullYear(endDate.getUTCFullYear() + 1);
      else endDate.setUTCMonth(endDate.getUTCMonth() + 1);
    }

    const subscription = await Subscription.findOneAndUpdate(
      { businessId },
      {
        $set: {
          plan,
          billingCycle,
          status,
          amount,
          currency: current?.currency ?? "INR",
          startDate,
          endDate,
          nextBillingDate: endDate,
          cancelledAt: status === "CANCELLED" ? new Date() : undefined,
        },
        $setOnInsert: { businessId },
      },
      { new: true, upsert: true, runValidators: true }
    );

    await SubscriptionHistory.create({
      businessId,
      changedBy: req.user!.userId,
      plan,
      billingCycle,
      status,
      amount,
      currency: subscription.currency,
      startDate,
      endDate,
      source: "ADMIN",
    });
    await recordActivity(
      req,
      "SUBSCRIPTION_UPDATED",
      "SUBSCRIPTION",
      businessId,
      `${business.businessName} subscription updated to ${plan} (${status}).`
    );

    res.status(200).json({ success: true, subscription });
  } catch (error) {
    console.error("Admin Subscription Update Error:", error);
    res.status(500).json({ success: false, message: "Failed to update subscription." });
  }
};

export const listAdminPayments = async (
  req: Request,
  res: Response
): Promise<void> => {
  const paging = pagination(req);
  if (!paging) return sendInvalidPagination(res);
  const status = queryString(req.query.status).toUpperCase();
  if (status && status !== "ALL" && !["PENDING", "CAPTURED", "FAILED"].includes(status)) {
    res.status(400).json({ success: false, message: "Invalid payment status filter." });
    return;
  }
  try {
    const filter: Record<string, unknown> = {};
    if (status && status !== "ALL") filter.status = status;
    const search = queryString(req.query.search);
    if (search) {
      const regex = new RegExp(escapeRegex(search), "i");
      const businesses = await Business.find({
        $or: [{ businessName: regex }, { "contactDetails.email": regex }],
      }).select("_id");
      const users = await User.find({ $or: [{ name: regex }, { email: regex }] }).select("_id");
      filter.$or = [
        { businessId: { $in: businesses.map((business) => business._id) } },
        { userId: { $in: users.map((user) => user._id) } },
        { razorpayOrderId: regex },
        { razorpayPaymentId: regex },
      ];
    }
    const [total, payments, revenueByCurrency] = await Promise.all([
      Payment.countDocuments(filter),
      Payment.find(filter)
        .populate("businessId", "businessName")
        .populate("userId", "name email")
        .sort({ createdAt: -1, _id: -1 })
        .skip(paging.skip)
        .limit(paging.limit)
        .lean(),
      Payment.aggregate([
        { $match: { status: "CAPTURED" } },
        { $group: { _id: "$currency", amount: { $sum: "$amount" }, payments: { $sum: 1 } } },
        { $sort: { _id: 1 } },
      ]),
    ]);
    res.status(200).json({
      success: true,
      payments,
      revenueByCurrency,
      revenueDefinition: "Captured platform subscription payments; business sales are not included.",
      pagination: { total, page: paging.page, limit: paging.limit, totalPages: Math.ceil(total / paging.limit) },
    });
  } catch (error) {
    console.error("Admin Payment List Error:", error);
    res.status(500).json({ success: false, message: "Failed to list platform payments." });
  }
};

export const getAdminAnalytics = async (
  _req: Request,
  res: Response
): Promise<void> => {
  try {
    const now = new Date();
    const start = monthStart(-11, now);
    const dailyStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - 29));
    const [
      businesses,
      users,
      subscriptions,
      revenue,
      businessStates,
      dailyBusinesses,
      dailyUsers,
    ] = await Promise.all([
      Business.aggregate([
        { $match: { createdAt: { $gte: start } } },
        { $group: { _id: { $dateToString: { format: "%Y-%m", date: "$createdAt", timezone: "UTC" } }, count: { $sum: 1 } } },
      ]),
      User.aggregate([
        { $match: { role: { $ne: "SUPER_ADMIN" }, createdAt: { $gte: start } } },
        { $group: { _id: { $dateToString: { format: "%Y-%m", date: "$createdAt", timezone: "UTC" } }, count: { $sum: 1 } } },
      ]),
      Subscription.aggregate([
        { $match: { createdAt: { $gte: start } } },
        { $group: { _id: { $dateToString: { format: "%Y-%m", date: "$createdAt", timezone: "UTC" } }, count: { $sum: 1 } } },
      ]),
      Payment.aggregate([
        { $match: { status: "CAPTURED", paidAt: { $gte: start } } },
        { $group: { _id: { month: { $dateToString: { format: "%Y-%m", date: "$paidAt", timezone: "UTC" } }, currency: "$currency" }, amount: { $sum: "$amount" } } },
      ]),
      Business.aggregate([
        { $group: { _id: { $ifNull: ["$status", "ACTIVE"] }, count: { $sum: 1 } } },
      ]),
      Business.aggregate([
        { $match: { createdAt: { $gte: dailyStart } } },
        { $group: { _id: { $dateToString: { format: "%Y-%m-%d", date: "$createdAt", timezone: "UTC" } }, count: { $sum: 1 } } },
      ]),
      User.aggregate([
        { $match: { role: { $ne: "SUPER_ADMIN" }, createdAt: { $gte: dailyStart } } },
        { $group: { _id: { $dateToString: { format: "%Y-%m-%d", date: "$createdAt", timezone: "UTC" } }, count: { $sum: 1 } } },
      ]),
    ]);

    const dailyRegistrations = Array.from({ length: 30 }, (_, index) => {
      const date = new Date(dailyStart.getTime() + index * 24 * 60 * 60 * 1000)
        .toISOString()
        .slice(0, 10);
      return {
        date,
        businesses: dailyBusinesses.find((entry) => entry._id === date)?.count ?? 0,
        users: dailyUsers.find((entry) => entry._id === date)?.count ?? 0,
      };
    });

    const series = Array.from({ length: 12 }, (_, index) => {
      const month = monthLabel(monthStart(index - 11, now));
      return {
        month,
        businessRegistrations: businesses.find((entry) => entry._id === month)?.count ?? 0,
        userRegistrations: users.find((entry) => entry._id === month)?.count ?? 0,
        subscriptionStarts: subscriptions.find((entry) => entry._id === month)?.count ?? 0,
        capturedSubscriptionRevenue: revenue
          .filter((entry) => entry._id.month === month)
          .map((entry) => ({ currency: entry._id.currency, amount: entry.amount })),
      };
    });

    res.status(200).json({
      success: true,
      series,
      dailyRegistrations,
      businessStatus: businessStates.map((entry) => ({
        status: entry._id,
        count: entry.count,
      })),
      revenueDefinition: "Captured platform subscription payments grouped by currency; excludes business sales.",
    });
  } catch (error) {
    console.error("Admin Analytics Error:", error);
    res.status(500).json({ success: false, message: "Failed to load platform analytics." });
  }
};

export const getAdminSettings = async (
  req: AuthenticatedRequest,
  res: Response
): Promise<void> => {
  try {
    const [settings, admin, configuredPlans] = await Promise.all([
      PlatformSettings.findOneAndUpdate(
        { key: "platform" },
        {
          $setOnInsert: {
            key: "platform",
            platformName: "StockPilot",
            platformEmail: "",
            defaultTrialDays: 14,
            maintenanceMode: false,
            allowBusinessRegistration: true,
          },
        },
        { new: true, upsert: true, runValidators: true }
      ).lean(),
      User.findById(req.user?.userId).select("name email").lean(),
      getConfiguredSubscriptionPlans(),
    ]);
    res.status(200).json({
      success: true,
      settings,
      adminProfile: admin,
      plans: Object.entries(configuredPlans).map(([id, config]) => ({ id, ...config })),
    });
  } catch (error) {
    console.error("Admin Settings Read Error:", error);
    res.status(500).json({ success: false, message: "Failed to load platform settings." });
  }
};

export const updateAdminSettings = async (
  req: AuthenticatedRequest,
  res: Response
): Promise<void> => {
  const body = req.body ?? {};
  const allowedFields = [
    "platformName",
    "platformEmail",
    "defaultTrialDays",
    "maintenanceMode",
    "allowBusinessRegistration",
    "adminName",
    "subscriptionPricing",
  ];
  if (Object.keys(body).some((field) => !allowedFields.includes(field))) {
    res.status(400).json({ success: false, message: "Unsupported platform setting." });
    return;
  }
  if (
    body.platformName !== undefined &&
    (typeof body.platformName !== "string" || !body.platformName.trim() || body.platformName.trim().length > 100)
  ) {
    res.status(400).json({ success: false, message: "Platform name must be 1 to 100 characters." });
    return;
  }
  if (
    body.platformEmail !== undefined &&
    (typeof body.platformEmail !== "string" ||
      (body.platformEmail.trim() !== "" && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(body.platformEmail.trim())))
  ) {
    res.status(400).json({ success: false, message: "Provide a valid platform email or leave it blank." });
    return;
  }
  if (
    body.defaultTrialDays !== undefined &&
    (!Number.isInteger(body.defaultTrialDays) || body.defaultTrialDays < 0 || body.defaultTrialDays > 90)
  ) {
    res.status(400).json({ success: false, message: "Default trial duration must be between 0 and 90 days." });
    return;
  }
  if (
    body.maintenanceMode !== undefined &&
    typeof body.maintenanceMode !== "boolean"
  ) {
    res.status(400).json({ success: false, message: "maintenanceMode must be a boolean." });
    return;
  }
  if (
    body.allowBusinessRegistration !== undefined &&
    typeof body.allowBusinessRegistration !== "boolean"
  ) {
    res.status(400).json({ success: false, message: "allowBusinessRegistration must be a boolean." });
    return;
  }
  if (
    body.adminName !== undefined &&
    (typeof body.adminName !== "string" || !body.adminName.trim() || body.adminName.trim().length > 100)
  ) {
    res.status(400).json({ success: false, message: "Admin name must be 1 to 100 characters." });
    return;
  }
  if (
    body.subscriptionPricing !== undefined &&
    (typeof body.subscriptionPricing !== "object" ||
      body.subscriptionPricing === null ||
      Array.isArray(body.subscriptionPricing) ||
      Object.keys(body.subscriptionPricing).some((plan) => !plans.includes(plan as SubscriptionPlan)))
  ) {
    res.status(400).json({ success: false, message: "Invalid subscription pricing settings." });
    return;
  }
  if (body.subscriptionPricing !== undefined) {
    for (const [plan, prices] of Object.entries(body.subscriptionPricing)) {
      if (
        typeof prices !== "object" ||
        prices === null ||
        Array.isArray(prices) ||
        Object.keys(prices).some((field) => !["monthlyPrice", "yearlyPrice"].includes(field))
      ) {
        res.status(400).json({ success: false, message: `Invalid pricing values for ${plan}.` });
        return;
      }
      const priceRecord = prices as Record<string, unknown>;
      if (
        Object.values(priceRecord).some(
          (value) => typeof value !== "number" || !Number.isFinite(value) || value < 0
        )
      ) {
        res.status(400).json({ success: false, message: `Prices for ${plan} must be non-negative numbers.` });
        return;
      }
    }
  }
  if (Object.keys(body).length === 0) {
    res.status(400).json({ success: false, message: "At least one setting is required." });
    return;
  }

  try {
    const updates: Record<string, unknown> = {};
    for (const field of ["platformName", "defaultTrialDays", "maintenanceMode", "allowBusinessRegistration"]) {
      if (body[field] !== undefined) updates[field] = body[field];
    }
    if (body.platformEmail !== undefined) {
      updates.platformEmail = body.platformEmail.trim().toLowerCase();
    }
    if (body.subscriptionPricing !== undefined) {
      const currentPlans = await getConfiguredSubscriptionPlans();
      const pricing: Record<string, { monthlyPrice: number; yearlyPrice: number }> = {};
      for (const plan of plans) {
        const configured = body.subscriptionPricing[plan] ?? {};
        pricing[plan] = {
          monthlyPrice:
            configured.monthlyPrice ?? currentPlans[plan].monthlyPrice,
          yearlyPrice:
            configured.yearlyPrice ?? currentPlans[plan].yearlyPrice,
        };
      }
      updates.subscriptionPricing = pricing;
    }

    const settingsDefaults: Record<string, unknown> = {
      key: "platform",
      platformName: "StockPilot",
      platformEmail: "",
      defaultTrialDays: 14,
      maintenanceMode: false,
      allowBusinessRegistration: true,
      subscriptionPricing: {},
    };
    const setOnInsert = Object.fromEntries(
      Object.entries(settingsDefaults).filter(([field]) => !(field in updates))
    );
    const settings = await PlatformSettings.findOneAndUpdate(
      { key: "platform" },
      {
        $set: updates,
        $setOnInsert: setOnInsert,
      },
      { new: true, upsert: true, runValidators: true }
    ).lean();
    invalidatePlatformSettingsCache();

    if (body.adminName !== undefined) {
      await User.findOneAndUpdate(
        { _id: req.user?.userId, email: SUPER_ADMIN_EMAIL, role: "SUPER_ADMIN" },
        { $set: { name: body.adminName.trim() } },
        { runValidators: true }
      );
    }

    await recordActivity(
      req,
      "PLATFORM_SETTINGS_UPDATED",
      "PLATFORM_SETTINGS",
      "platform",
      "Platform settings or Super Admin profile were updated."
    );
    const adminProfile = await User.findById(req.user?.userId).select("name email").lean();
    res.status(200).json({ success: true, settings, adminProfile });
  } catch (error) {
    console.error("Admin Settings Update Error:", error);
    res.status(500).json({ success: false, message: "Failed to update platform settings." });
  }
};

export const listAdminActivities = async (
  req: Request,
  res: Response
): Promise<void> => {
  const paging = pagination(req);
  if (!paging) return sendInvalidPagination(res);
  try {
    const [total, activities] = await Promise.all([
      PlatformAuditLog.countDocuments(),
      PlatformAuditLog.find()
        .populate("actorUserId", "name email")
        .sort({ createdAt: -1 })
        .skip(paging.skip)
        .limit(paging.limit)
        .lean(),
    ]);
    res.status(200).json({
      success: true,
      activities,
      pagination: { total, page: paging.page, limit: paging.limit, totalPages: Math.ceil(total / paging.limit) },
    });
  } catch (error) {
    console.error("Admin Activity List Error:", error);
    res.status(500).json({ success: false, message: "Failed to load platform activity." });
  }
};
