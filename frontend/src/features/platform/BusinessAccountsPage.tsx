
import { useCallback, useEffect, useState } from "react";
import { AppShell } from "../../components/layout/AppShell";
import { apiRequest } from "../../services/api";

interface BusinessAccount {
  _id: string;
  businessName: string;
  category?: string;
  location?: string;
  currency?: string;
  createdAt?: string;
  ownerId?: {
    name?: string;
    email?: string;
  } | string | null;
  contactDetails?: {
    email?: string;
    phone?: string;
  };
  subscription?: {
    plan: string;
    status: string;
    billingCycle?: string;
    amount?: number;
    currency?: string;
    startDate?: string;
    endDate?: string;
  } | null;
}

interface BusinessResponse {
  success: boolean;
  businesses: BusinessAccount[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

const inputClass =
  "h-10 rounded-xl border border-stock-border bg-stock-white px-3 text-sm text-stock-deep-navy outline-none focus:border-blue-500";

function formatDate(value?: string) {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? "—"
    : date.toLocaleDateString("en-IN", {
        day: "2-digit",
        month: "short",
        year: "numeric",
      });
}

function getOwner(owner?: BusinessAccount["ownerId"]) {
  if (!owner || typeof owner === "string") {
    return { name: "—", email: "—" };
  }

  return {
    name: owner.name || "—",
    email: owner.email || "—",
  };
}

function StatusBadge({ status }: { status: string }) {
  const colors: Record<string, string> = {
    ACTIVE: "bg-emerald-50 text-emerald-700",
    TRIAL: "bg-blue-50 text-blue-700",
    PAST_DUE: "bg-amber-50 text-amber-700",
    CANCELLED: "bg-gray-100 text-gray-600",
    EXPIRED: "bg-red-50 text-red-700",
  };

  return (
    <span
      className={`rounded-full px-2.5 py-1 text-xs font-semibold ${
        colors[status] || "bg-gray-100 text-gray-600"
      }`}
    >
      {status.replace("_", " ")}
    </span>
  );
}

export function BusinessAccountsPage() {
  const [businesses, setBusinesses] = useState<BusinessAccount[]>([]);
  const [pagination, setPagination] =
    useState<BusinessResponse["pagination"]>({
      page: 1,
      limit: 10,
      total: 0,
      totalPages: 0,
    });

  const [search, setSearch] = useState("");
  const [plan, setPlan] = useState("");
  const [status, setStatus] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadBusinesses = useCallback(async () => {
    try {
      setLoading(true);
      setError("");

      const params = new URLSearchParams({
        page: String(pagination.page),
        limit: "10",
      });

      if (search.trim()) params.set("search", search.trim());
      if (plan) params.set("plan", plan);
      if (status) params.set("status", status);

      const response = await apiRequest<BusinessResponse>(
        `/platform/businesses?${params.toString()}`
      );

      setBusinesses(response.businesses);
      setPagination(response.pagination);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to load business accounts."
      );
    } finally {
      setLoading(false);
    }
  }, [pagination.page, search, plan, status]);

  useEffect(() => {
    void loadBusinesses();
  }, [loadBusinesses]);

  function updateSearch(value: string) {
    setSearch(value);
    setPagination((current) => ({ ...current, page: 1 }));
  }

  function updatePlan(value: string) {
    setPlan(value);
    setPagination((current) => ({ ...current, page: 1 }));
  }

  function updateStatus(value: string) {
    setStatus(value);
    setPagination((current) => ({ ...current, page: 1 }));
  }

  return (
    <AppShell
      mode="platform"
      title="Business Accounts"
      description="Manage registered businesses and their subscription details."
    >
      <div className="space-y-6">
        <div className="grid gap-4 sm:grid-cols-3">
          <div className="rounded-2xl border border-stock-border bg-stock-white p-5">
            <p className="text-sm text-stock-secondary-text">
              Total Businesses
            </p>
            <p className="mt-2 text-2xl font-bold text-stock-deep-navy">
              {pagination.total}
            </p>
          </div>

          <div className="rounded-2xl border border-stock-border bg-stock-white p-5">
            <p className="text-sm text-stock-secondary-text">
              Current Page
            </p>
            <p className="mt-2 text-2xl font-bold text-stock-deep-navy">
              {pagination.page} / {pagination.totalPages || 1}
            </p>
          </div>

          <div className="rounded-2xl border border-stock-border bg-stock-white p-5">
            <p className="text-sm text-stock-secondary-text">
              Records Per Page
            </p>
            <p className="mt-2 text-2xl font-bold text-stock-deep-navy">
              10
            </p>
          </div>
        </div>

        <div className="rounded-2xl border border-stock-border bg-stock-white p-5">
          <div className="flex flex-col gap-3 lg:flex-row">
            <input
              className={`${inputClass} flex-1`}
              placeholder="Search business, owner name or email..."
              value={search}
              onChange={(event) => updateSearch(event.target.value)}
            />

            <select
              className={inputClass}
              value={plan}
              onChange={(event) => updatePlan(event.target.value)}
            >
              <option value="">All Plans</option>
              <option value="FREE">Free</option>
              <option value="STARTER">Starter</option>
              <option value="PRO">Pro</option>
              <option value="ENTERPRISE">Enterprise</option>
            </select>

            <select
              className={inputClass}
              value={status}
              onChange={(event) => updateStatus(event.target.value)}
            >
              <option value="">All Statuses</option>
              <option value="TRIAL">Trial</option>
              <option value="ACTIVE">Active</option>
              <option value="PAST_DUE">Past Due</option>
              <option value="CANCELLED">Cancelled</option>
              <option value="EXPIRED">Expired</option>
            </select>
          </div>
        </div>

        <div className="overflow-hidden rounded-2xl border border-stock-border bg-stock-white">
          {loading ? (
            <div className="p-10 text-center text-sm text-stock-secondary-text">
              Loading business accounts...
            </div>
          ) : error ? (
            <div className="p-8 text-center">
              <p className="text-sm text-red-600">{error}</p>
              <button
                onClick={() => void loadBusinesses()}
                className="mt-3 rounded-lg bg-stock-deep-navy px-4 py-2 text-sm text-white"
              >
                Retry
              </button>
            </div>
          ) : businesses.length === 0 ? (
            <div className="p-10 text-center text-sm text-stock-secondary-text">
              No business accounts found.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[1050px] text-left text-sm">
                <thead className="bg-gray-50 text-xs uppercase text-stock-secondary-text">
                  <tr>
                    <th className="px-5 py-4">Business</th>
                    <th className="px-5 py-4">Owner</th>
                    <th className="px-5 py-4">Location</th>
                    <th className="px-5 py-4">Plan</th>
                    <th className="px-5 py-4">Subscription</th>
                    <th className="px-5 py-4">Registered</th>
                  </tr>
                </thead>

                <tbody className="divide-y divide-stock-border">
                  {businesses.map((business) => {
                    const owner = getOwner(business.ownerId);

                    return (
                      <tr key={business._id} className="hover:bg-gray-50">
                        <td className="px-5 py-4">
                          <p className="font-semibold text-stock-deep-navy">
                            {business.businessName}
                          </p>
                          <p className="mt-1 text-xs text-stock-secondary-text">
                            {business.category || "—"}
                          </p>
                        </td>

                        <td className="px-5 py-4">
                          <p className="font-medium">{owner.name}</p>
                          <p className="mt-1 text-xs text-stock-secondary-text">
                            {owner.email}
                          </p>
                        </td>

                        <td className="px-5 py-4 text-stock-secondary-text">
                          {business.location || "—"}
                        </td>

                        <td className="px-5 py-4 font-semibold">
                          {business.subscription?.plan || "NO PLAN"}
                        </td>

                        <td className="px-5 py-4">
                          {business.subscription ? (
                            <StatusBadge
                              status={business.subscription.status}
                            />
                          ) : (
                            <span className="text-xs text-stock-secondary-text">
                              No subscription
                            </span>
                          )}
                        </td>

                        <td className="px-5 py-4 text-stock-secondary-text">
                          {formatDate(business.createdAt)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="flex flex-col items-center justify-between gap-3 sm:flex-row">
          <p className="text-sm text-stock-secondary-text">
            Showing {businesses.length} of {pagination.total} businesses
          </p>

          <div className="flex gap-2">
            <button
              disabled={pagination.page <= 1 || loading}
              onClick={() =>
                setPagination((current) => ({
                  ...current,
                  page: current.page - 1,
                }))
              }
              className="rounded-xl border border-stock-border px-4 py-2 text-sm disabled:opacity-40"
            >
              Previous
            </button>

            <button
              disabled={
                pagination.page >= pagination.totalPages || loading
              }
              onClick={() =>
                setPagination((current) => ({
                  ...current,
                  page: current.page + 1,
                }))
              }
              className="rounded-xl border border-stock-border px-4 py-2 text-sm disabled:opacity-40"
            >
              Next
            </button>
          </div>
        </div>
      </div>
    </AppShell>
  );
}
