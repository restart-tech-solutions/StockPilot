import { apiRequest } from "../../services/api";

export interface AdminPagination {
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface AdminOverview {
  totalBusinesses: number;
  activeBusinesses: number;
  inactiveBusinesses: number;
  suspendedBusinesses: number;
  totalUsers: number;
  totalProducts: number;
  totalOrders: number;
  activeSubscriptions: number;
  expiredSubscriptions: number;
  platformSubscriptionRevenue: Array<{
    _id: string;
    amount: number;
    payments: number;
  }>;
  monthlyBusinessRegistrations: Array<{
    month: string;
    registrations: number;
  }>;
}

export interface AdminBusiness {
  _id: string;
  businessName: string;
  ownerId: { _id?: string; name: string; email: string; isActive?: boolean } | string;
  contactDetails?: { email?: string; phone?: string };
  category: string;
  location: string;
  currency: string;
  status: "ACTIVE" | "INACTIVE" | "SUSPENDED";
  createdAt: string;
  subscription?: {
    plan: string;
    status: string;
    billingCycle: string;
    amount: number;
    currency: string;
    endDate?: string;
  } | null;
}

export interface AdminUser {
  _id: string;
  name: string;
  email: string;
  role: string;
  isActive: boolean;
  createdAt: string;
  lastLoginAt?: string;
  memberships: Array<{
    role: string;
    businessId: { businessName: string; status: string } | string;
  }>;
}

export interface AdminPlan {
  id: "FREE" | "STARTER" | "PRO" | "ENTERPRISE";
  name: string;
  monthlyPrice: number;
  yearlyPrice: number;
}

export async function fetchAdminOverview() {
  return apiRequest<{
    success: boolean;
    overview: AdminOverview;
    recentBusinesses: AdminBusiness[];
    recentActivities: Array<{
      _id: string;
      action: string;
      summary: string;
      createdAt: string;
      actorUserId: { name: string; email: string } | string;
    }>;
    revenueDefinition: string;
  }>("/admin/overview");
}

export async function fetchAdminBusinesses(search: string, status: string) {
  const query = new URLSearchParams({ search, status, page: "1", limit: "50" });
  return apiRequest<{
    success: boolean;
    businesses: AdminBusiness[];
    pagination: AdminPagination;
  }>(`/admin/businesses?${query}`);
}

export async function fetchAdminUsers(
  search: string,
  status: string,
  role: string,
  businessId = ""
) {
  const query = new URLSearchParams({
    search,
    status,
    role,
    businessId,
    page: "1",
    limit: "50",
  });
  return apiRequest<{
    success: boolean;
    users: AdminUser[];
    pagination: AdminPagination;
  }>(`/admin/users?${query}`);
}

export async function fetchAdminSubscriptions(search: string, status: string, plan: string) {
  const query = new URLSearchParams({ search, status, plan, page: "1", limit: "50" });
  return apiRequest<{
    success: boolean;
    subscriptions: Array<{
      _id: string;
      businessId: { _id: string; businessName: string; status: string } | string;
      plan: string;
      status: string;
      effectiveStatus: string;
      billingCycle: string;
      amount: number;
      currency: string;
      endDate?: string;
    }>;
    plans: AdminPlan[];
    pagination: AdminPagination;
  }>(`/admin/subscriptions?${query}`);
}

export async function fetchAdminPayments(search: string, status: string) {
  const query = new URLSearchParams({ search, status, page: "1", limit: "50" });
  return apiRequest<{
    success: boolean;
    payments: Array<{
      _id: string;
      businessId: { businessName: string } | string;
      userId: { name: string; email: string } | string;
      plan: string;
      billingCycle: string;
      amount: number;
      currency: string;
      status: string;
      razorpayOrderId: string;
      razorpayPaymentId?: string;
      createdAt: string;
      paidAt?: string;
    }>;
    revenueByCurrency: Array<{ _id: string; amount: number; payments: number }>;
    revenueDefinition: string;
    pagination: AdminPagination;
  }>(`/admin/payments?${query}`);
}

export interface AdminSettings {
  platformName: string;
  platformEmail: string;
  defaultTrialDays: number;
  maintenanceMode: boolean;
  allowBusinessRegistration: boolean;
}
