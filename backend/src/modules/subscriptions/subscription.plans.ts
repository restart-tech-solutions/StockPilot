import { SubscriptionPlan } from "../../models/Subscription";
import PlatformSettings from "../../models/PlatformSettings";

export interface PlanConfiguration {
  name: string;
  monthlyPrice: number;
  yearlyPrice: number;
  limits: {
    products: number;
    employees: number;
    warehouses: number;
  };
  features: string[];
}

export const SUBSCRIPTION_PLANS: Record<
  SubscriptionPlan,
  PlanConfiguration
> = {
  FREE: {
    name: "Free",
    monthlyPrice: 0,
    yearlyPrice: 0,
    limits: {
      products: 50,
      employees: 1,
      warehouses: 1,
    },
    features: ["Basic inventory", "Sales management"],
  },

  STARTER: {
    name: "Starter",
    monthlyPrice: 499,
    yearlyPrice: 4990,
    limits: {
      products: 500,
      employees: 5,
      warehouses: 2,
    },
    features: [
      "Inventory management",
      "Sales and purchases",
      "Basic reports",
    ],
  },

  PRO: {
    name: "Pro",
    monthlyPrice: 999,
    yearlyPrice: 9990,
    limits: {
      products: 5000,
      employees: 20,
      warehouses: 10,
    },
    features: [
      "Advanced inventory",
      "AI demand forecasting",
      "Advanced analytics",
      "Priority support",
    ],
  },

  ENTERPRISE: {
    name: "Enterprise",
    monthlyPrice: 0,
    yearlyPrice: 0,
    limits: {
      products: -1,
      employees: -1,
      warehouses: -1,
    },
    features: [
      "Unlimited inventory",
      "Unlimited employees",
      "Advanced analytics",
      "Custom integrations",
      "Dedicated support",
    ],
  },
};

export async function getConfiguredSubscriptionPlans(): Promise<
  typeof SUBSCRIPTION_PLANS
> {
  const settings = await PlatformSettings.findOne({ key: "platform" })
    .select("subscriptionPricing")
    .lean();
  const pricing = settings?.subscriptionPricing;

  return Object.fromEntries(
    Object.entries(SUBSCRIPTION_PLANS).map(([id, plan]) => {
      const configured = pricing?.[id];
      return [
        id,
        {
          ...plan,
          monthlyPrice: configured?.monthlyPrice ?? plan.monthlyPrice,
          yearlyPrice: configured?.yearlyPrice ?? plan.yearlyPrice,
        },
      ];
    })
  ) as typeof SUBSCRIPTION_PLANS;
}
