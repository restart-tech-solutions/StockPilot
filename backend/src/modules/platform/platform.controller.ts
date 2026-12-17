import { Response } from "express";

import { AuthenticatedRequest } from "../../middleware/auth.middleware";

import Business from "../../models/Business";

import Subscription from "../../models/Subscription";

import Payment from "../../models/Payment";

import User from "../../models/User";

import Product from "../../models/Product";

import Warehouse from "../../models/Warehouse";

import Membership from "../../models/Membership";

import { SUBSCRIPTION_PLANS } from "../subscriptions/subscription.plans";

export const getPlatformOverview = async (

  _req: AuthenticatedRequest,

  res: Response

): Promise<void> => {

  try {

    const now = new Date();

    const [

      totalBusinesses,

      totalSubscriptions,

      activePaidSubscriptions,

      expiredSubscriptions,

      revenueResult,

      recentBusinesses,

    ] = await Promise.all([

      Business.countDocuments(),

      Subscription.countDocuments(),

      Subscription.countDocuments({

        plan: { $in: ["STARTER", "PRO", "ENTERPRISE"] },

        status: "ACTIVE",

        $or: [

          { endDate: { $exists: false } },

          { endDate: null },

          { endDate: { $gt: now } },

        ],

      }),

      Subscription.countDocuments({

        $or: [

          { status: "EXPIRED" },

          {

            status: "ACTIVE",

            plan: { $in: ["STARTER", "PRO", "ENTERPRISE"] },

            endDate: { $lte: now },

          },

        ],

      }),

      Payment.aggregate([

        { $match: { status: "CAPTURED" } },

        {

          $group: {

            _id: "$currency",

            totalRevenue: { $sum: "$amount" },

            totalPayments: { $sum: 1 },

          },

        },

      ]),

      Business.find()

        .sort({ createdAt: -1 })

        .limit(5)

        .select(

          "businessName category location ownerId contactDetails createdAt"

        )

        .populate("ownerId", "name email")

        .lean(),

    ]);

    res.status(200).json({

      success: true,

      overview: {

        totalBusinesses,

        totalSubscriptions,

        activePaidSubscriptions,

        expiredSubscriptions,

        revenue: revenueResult,

      },

      recentBusinesses,

    });

  } catch (error) {

    console.error("Platform Overview Error:", error);

    res.status(500).json({

      success: false,

      message: "Failed to load platform overview.",

    });

  }

};

export const getPlatformBusinesses = async (

  req: AuthenticatedRequest,

  res: Response

): Promise<void> => {

  try {

    const page = Math.max(1, Number(req.query.page) || 1);

    const limit = Math.min(50, Math.max(1, Number(req.query.limit) || 10));

    const skip = (page - 1) * limit;

    const search =

      typeof req.query.search === "string"

        ? req.query.search.trim()

        : "";

    const plan =

      typeof req.query.plan === "string"

        ? req.query.plan.toUpperCase()

        : "";

    const status =

      typeof req.query.status === "string"

        ? req.query.status.toUpperCase()

        : "";

    const validPlans = ["FREE", "STARTER", "PRO", "ENTERPRISE"];

    const validStatuses = [

      "TRIAL",

      "ACTIVE",

      "PAST_DUE",

      "CANCELLED",

      "EXPIRED",

    ];

    if (plan && !validPlans.includes(plan)) {

      res.status(400).json({

        success: false,

        message: "Invalid subscription plan.",

      });

      return;

    }

    if (status && !validStatuses.includes(status)) {

      res.status(400).json({

        success: false,

        message: "Invalid subscription status.",

      });

      return;

    }

    const businessFilter: Record<string, unknown> = {};

    if (search) {

      const safeSearch = search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

      const regex = new RegExp(safeSearch, "i");

      const matchingOwners = await User.find({

        $or: [{ name: regex }, { email: regex }],

      }).select("_id");

      businessFilter.$or = [

        { businessName: regex },

        { "contactDetails.email": regex },

        { ownerId: { $in: matchingOwners.map((owner) => owner._id) } },

      ];

    }

    const subscriptionFilter: Record<string, unknown> = {};

    if (plan) subscriptionFilter.plan = plan;

    if (status) subscriptionFilter.status = status;

    if (plan || status) {

      const matchingSubscriptions = await Subscription.find(

        subscriptionFilter

      ).select("businessId");

      businessFilter._id = {

        $in: matchingSubscriptions.map((item) => item.businessId),

      };

    }

    const [total, businesses] = await Promise.all([

      Business.countDocuments(businessFilter),

      Business.find(businessFilter)

        .sort({ createdAt: -1 })

        .skip(skip)

        .limit(limit)

        .select(

          "businessName ownerId contactDetails category location currency createdAt"

        )

        .populate("ownerId", "name email role isActive")

        .lean(),

    ]);

    const businessIds = businesses.map((business) => business._id);

    const subscriptions = await Subscription.find({

      businessId: { $in: businessIds },

    })

      .select(

        "businessId plan status billingCycle amount currency startDate endDate nextBillingDate"

      )

      .lean();

    const subscriptionMap = new Map(

      subscriptions.map((subscription) => [

        String(subscription.businessId),

        subscription,

      ])

    );

    const results = businesses.map((business) => ({

      ...business,

      subscription: subscriptionMap.get(String(business._id)) || null,

    }));

    res.status(200).json({

      success: true,

      businesses: results,

      pagination: {

        page,

        limit,

        total,

        totalPages: Math.ceil(total / limit),

      },

    });

  } catch (error) {

    console.error("Platform Businesses Error:", error);

    res.status(500).json({

      success: false,

      message: "Failed to load business accounts.",

    });

  }

};

export const getPlatformSubscriptions = async (

  req: AuthenticatedRequest,

  res: Response

): Promise<void> => {

  try {

    const page = Math.max(1, Number(req.query.page) || 1);

    const limit = Math.min(50, Math.max(1, Number(req.query.limit) || 10));

    const skip = (page - 1) * limit;

    const search =

      typeof req.query.search === "string"

        ? req.query.search.trim()

        : "";

    const plan =

      typeof req.query.plan === "string"

        ? req.query.plan.toUpperCase()

        : "";

    const status =

      typeof req.query.status === "string"

        ? req.query.status.toUpperCase()

        : "";

    const validPlans = ["FREE", "STARTER", "PRO", "ENTERPRISE"];

    const validStatuses = [

      "TRIAL",

      "ACTIVE",

      "PAST_DUE",

      "CANCELLED",

      "EXPIRED",

    ];

    if (plan && !validPlans.includes(plan)) {

      res.status(400).json({

        success: false,

        message: "Invalid subscription plan.",

      });

      return;

    }

    if (status && !validStatuses.includes(status)) {

      res.status(400).json({

        success: false,

        message: "Invalid subscription status.",

      });

      return;

    }

    const subscriptionFilter: Record<string, unknown> = {};

    if (plan) subscriptionFilter.plan = plan;

    if (status) subscriptionFilter.status = status;

    if (search) {

      const safeSearch = search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

      const regex = new RegExp(safeSearch, "i");

      const matchingOwners = await User.find({

        $or: [{ name: regex }, { email: regex }],

      }).select("_id");

      const matchingBusinesses = await Business.find({

        $or: [

          { businessName: regex },

          { "contactDetails.email": regex },

          { ownerId: { $in: matchingOwners.map((owner) => owner._id) } },

        ],

      }).select("_id");

      subscriptionFilter.businessId = {

        $in: matchingBusinesses.map((business) => business._id),

      };

    }

    const [total, subscriptions] = await Promise.all([

      Subscription.countDocuments(subscriptionFilter),

      Subscription.find(subscriptionFilter)

        .sort({ createdAt: -1 })

        .skip(skip)

        .limit(limit)

        .lean(),

    ]);

    const businessIds = subscriptions.map(

      (subscription) => subscription.businessId

    );

    const [businesses, payments] = await Promise.all([

      Business.find({ _id: { $in: businessIds } })

        .select(

          "businessName ownerId contactDetails category location currency"

        )

        .populate("ownerId", "name email role isActive")

        .lean(),

      Payment.find({ businessId: { $in: businessIds } })

        .sort({ createdAt: -1 })

        .select(

          "businessId plan billingCycle amount currency status razorpayOrderId razorpayPaymentId paidAt createdAt"

        )

        .lean(),

    ]);

    const businessMap = new Map(

      businesses.map((business) => [

        String(business._id),

        business,

      ])

    );

    const latestPaymentMap = new Map();

    for (const payment of payments) {

      const businessId = String(payment.businessId);

      if (!latestPaymentMap.has(businessId)) {

        latestPaymentMap.set(businessId, payment);

      }

    }

    const results = subscriptions.map((subscription) => ({

      ...subscription,

      business: businessMap.get(String(subscription.businessId)) || null,

      latestPayment:

        latestPaymentMap.get(String(subscription.businessId)) || null,

    }));

    res.status(200).json({

      success: true,

      subscriptions: results,

      pagination: {

        page,

        limit,

        total,

        totalPages: Math.ceil(total / limit),

      },

    });

  } catch (error) {

    console.error("Platform Subscriptions Error:", error);

    res.status(500).json({

      success: false,

      message: "Failed to load platform subscriptions.",

    });

  }

};

export const getPlatformUsage = async (

  req: AuthenticatedRequest,

  res: Response

): Promise<void> => {

  try {

    const page = Math.max(1, Number(req.query.page) || 1);

    const limit = Math.min(50, Math.max(1, Number(req.query.limit) || 10));

    const skip = (page - 1) * limit;

    const search =

      typeof req.query.search === "string"

        ? req.query.search.trim()

        : "";

    const plan =

      typeof req.query.plan === "string"

        ? req.query.plan.toUpperCase()

        : "";

    const validPlans = ["FREE", "STARTER", "PRO", "ENTERPRISE"];

    if (plan && !validPlans.includes(plan)) {

      res.status(400).json({

        success: false,

        message: "Invalid subscription plan.",

      });

      return;

    }

    const businessFilter: Record<string, unknown> = {};

    if (search) {

      const safeSearch = search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

      const regex = new RegExp(safeSearch, "i");

      const matchingOwners = await User.find({

        $or: [{ name: regex }, { email: regex }],

      }).select("_id");

      businessFilter.$or = [

        { businessName: regex },

        { "contactDetails.email": regex },

        { ownerId: { $in: matchingOwners.map((owner) => owner._id) } },

      ];

    }

    if (plan) {
    const matchingBusinessIds = await Subscription.distinct("businessId", {
      plan: plan as "FREE" | "STARTER" | "PRO" | "ENTERPRISE",
    });

    if (plan === "FREE") {
      const allSubscribedBusinessIds = await Subscription.distinct("businessId");

      businessFilter.$and = [
        ...(businessFilter.$or
          ? [{ $or: businessFilter.$or as object[] }]
          : []),
        {
          $or: [
            { _id: { $in: matchingBusinessIds } },
            { _id: { $nin: allSubscribedBusinessIds } },
          ],
        },
      ];

      delete businessFilter.$or;
    } else {
      businessFilter._id = { $in: matchingBusinessIds };
    }
  }

  const [total, businesses] = await Promise.all([

      Business.countDocuments(businessFilter),

      Business.find(businessFilter)

        .sort({ createdAt: -1 })

        .skip(skip)

        .limit(limit)

        .select("businessName ownerId contactDetails createdAt")

        .populate("ownerId", "name email")

        .lean(),

    ]);

    const businessIds = businesses.map((business) => business._id);

    const [subscriptions, productCounts, warehouseCounts, employeeCounts] =

      await Promise.all([

        Subscription.find({

          businessId: { $in: businessIds },

        }).lean(),

        Product.aggregate([

          { $match: { businessId: { $in: businessIds } } },

          { $group: { _id: "$businessId", count: { $sum: 1 } } },

        ]),

        Warehouse.aggregate([

          { $match: { businessId: { $in: businessIds } } },

          { $group: { _id: "$businessId", count: { $sum: 1 } } },

        ]),

        Membership.aggregate([

          {

            $match: {

              businessId: { $in: businessIds },

              role: {

                $in: [

                  "INVENTORY_MANAGER",

                  "SALES_EMPLOYEE",

                  "ACCOUNTANT",

                ],

              },

              status: "ACTIVE",

              isActive: true,

            },

          },

          { $group: { _id: "$businessId", count: { $sum: 1 } } },

        ]),

      ]);

    const subscriptionMap = new Map(

      subscriptions.map((subscription) => [

        String(subscription.businessId),

        subscription,

      ])

    );

    const toCountMap = (items: { _id: unknown; count: number }[]) =>

      new Map(items.map((item) => [String(item._id), item.count]));

    const productMap = toCountMap(productCounts);

    const warehouseMap = toCountMap(warehouseCounts);

    const employeeMap = toCountMap(employeeCounts);

    const results = businesses.map((business) => {

      const businessId = String(business._id);

      const subscription = subscriptionMap.get(businessId);

      const currentPlan = subscription?.plan || "FREE";

      const limits = SUBSCRIPTION_PLANS[currentPlan].limits;

      const usage = {

        products: productMap.get(businessId) || 0,

        employees: employeeMap.get(businessId) || 0,

        warehouses: warehouseMap.get(businessId) || 0,

      };

      const getUsageDetails = (used: number, limitValue: number) => ({

        used,

        limit: limitValue === -1 ? null : limitValue,

        unlimited: limitValue === -1,

        percentage:

          limitValue === -1 || limitValue === 0

            ? 0

            : Math.round((used / limitValue) * 100),

        exceeded: limitValue !== -1 && used > limitValue,

      });

      return {

        _id: business._id,

        businessName: business.businessName,

        owner: business.ownerId,

        subscription: subscription || null,

        plan: currentPlan,

        usage: {

          products: getUsageDetails(usage.products, limits.products),

          employees: getUsageDetails(usage.employees, limits.employees),

          warehouses: getUsageDetails(usage.warehouses, limits.warehouses),

        },

      };

    });

    res.status(200).json({

      success: true,

      usage: results,

      pagination: {

        page,

        limit,

        total,

        totalPages: Math.ceil(total / limit),

      },

    });

  } catch (error) {

    console.error("Platform Usage Error:", error);

    res.status(500).json({

      success: false,

      message: "Failed to load platform usage.",

    });

  }

};
