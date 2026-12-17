import { useCallback, useEffect, useState } from "react";
import { AppShell } from "../../components/layout/AppShell";
import { apiRequest } from "../../services/api";

interface Owner {
  name?: string;
  email?: string;
}

interface UsageMetric {
  used: number;
  limit: number | null;
  unlimited: boolean;
  percentage: number;
  exceeded: boolean;
}

interface BusinessUsage {
  _id: string;
  businessName: string;
  owner?: Owner | string | null;
  plan: string;
  usage: {
    products: UsageMetric;
    employees: UsageMetric;
    warehouses: UsageMetric;
  };
}

interface UsageResponse {
  success: boolean;
  usage: BusinessUsage[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

const inputClass =
  "h-10 rounded-xl border border-stock-border bg-stock-white px-3 text-sm text-stock-deep-navy outline-none focus:border-blue-500";

function getOwner(owner?: BusinessUsage["owner"]) {
  if (!owner || typeof owner === "string") {
    return { name: "—", email: "—" };
  }

  return {
    name: owner.name || "—",
    email: owner.email || "—",
  };
}

function UsageBar({
  label,
  metric,
}: {
  label: string;
  metric: UsageMetric;
}) {
  const percentage = Math.min(metric.percentage, 100);

  const barColor = metric.exceeded
    ? "bg-red-500"
    : metric.percentage >= 80
      ? "bg-amber-500"
      : "bg-emerald-500";

  return (
    <div className="min-w-40 space-y-2">
      <div className="flex items-center justify-between gap-2 text-xs">
        <span className="font-medium text-stock-deep-navy">{label}</span>
        <span className="text-stock-secondary-text">
          {metric.used} / {metric.unlimited ? "Unlimited" : metric.limit}
        </span>
      </div>

      {metric.unlimited ? (
        <div className="h-2 overflow-hidden rounded-full bg-gray-100">
          <div className="h-full w-full rounded-full bg-blue-500" />
        </div>
      ) : (
        <div className="h-2 overflow-hidden rounded-full bg-gray-100">
          <div
            className={`h-full rounded-full transition-all ${barColor}`}
            style={{ width: `${percentage}%` }}
          />
        </div>
      )}

      <div className="flex items-center justify-between gap-2">
        <span className="text-xs text-stock-secondary-text">
          {metric.unlimited ? "No usage limit" : `${metric.percentage}% used`}
        </span>

        {metric.exceeded && (
          <span className="text-xs font-semibold text-red-600">
            Limit exceeded
          </span>
        )}
      </div>
    </div>
  );
}

function PlanBadge({ plan }: { plan: string }) {
  const colors: Record<string, string> = {
    FREE: "bg-gray-100 text-gray-700",
    STARTER: "bg-blue-50 text-blue-700",
    PRO: "bg-violet-50 text-violet-700",
    ENTERPRISE: "bg-emerald-50 text-emerald-700",
  };

  return (
    <span
      className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${
        colors[plan] || "bg-gray-100 text-gray-600"
      }`}
    >
      {plan}
    </span>
  );
}

export function PlatformUsagePage() {
  const [businesses, setBusinesses] = useState<BusinessUsage[]>([]);

  const [pagination, setPagination] = useState<
    UsageResponse["pagination"]
  >({
    page: 1,
    limit: 10,
    total: 0,
    totalPages: 0,
  });

  const [search, setSearch] = useState("");
  const [plan, setPlan] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadUsage = useCallback(async () => {
    try {
      setLoading(true);
      setError("");

      const params = new URLSearchParams({
        page: String(pagination.page),
        limit: "10",
      });

      if (search.trim()) {
        params.set("search", search.trim());
      }

      if (plan) {
        params.set("plan", plan);
      }

      const response = await apiRequest<UsageResponse>(
        `/platform/usage?${params.toString()}`
      );

      setBusinesses(response.usage || []);
      setPagination(response.pagination);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to load platform usage."
      );
    } finally {
      setLoading(false);
    }
  }, [pagination.page, search, plan]);

  useEffect(() => {
    void loadUsage();
  }, [loadUsage]);

  function updateSearch(value: string) {
    setSearch(value);
    setPagination((current) => ({ ...current, page: 1 }));
  }

  function updatePlan(value: string) {
    setPlan(value);
    setPagination((current) => ({ ...current, page: 1 }));
  }

  const totalExceeded = businesses.filter((business) =>
    Object.values(business.usage).some((metric) => metric.exceeded)
  ).length;

  const totalProducts = businesses.reduce(
    (sum, business) => sum + business.usage.products.used,
    0
  );

  const totalEmployees = businesses.reduce(
    (sum, business) => sum + business.usage.employees.used,
    0
  );

  const totalWarehouses = businesses.reduce(
    (sum, business) => sum + business.usage.warehouses.used,
    0
  );

  return (
    <AppShell
      mode="platform"
      title="Platform Usage"
      description="Monitor product, employee and warehouse consumption across business accounts."
    >
      <div className="space-y-6">
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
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
              Products on This Page
            </p>
            <p className="mt-2 text-2xl font-bold text-stock-deep-navy">
              {totalProducts.toLocaleString("en-IN")}
            </p>
          </div>

          <div className="rounded-2xl border border-stock-border bg-stock-white p-5">
            <p className="text-sm text-stock-secondary-text">
              Employees on This Page
            </p>
            <p className="mt-2 text-2xl font-bold text-stock-deep-navy">
              {totalEmployees.toLocaleString("en-IN")}
            </p>
          </div>

          <div className="rounded-2xl border border-stock-border bg-stock-white p-5">
            <p className="text-sm text-stock-secondary-text">
              Businesses Exceeding Limits
            </p>
            <p className="mt-2 text-2xl font-bold text-red-600">
              {totalExceeded}
            </p>
          </div>
        </div>

        <div className="rounded-2xl border border-stock-border bg-stock-white p-5">
          <div className="flex flex-col gap-3 lg:flex-row">
            <input
              className={`${inputClass} flex-1`}
              placeholder="Search business name, owner or email..."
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

            <button
              type="button"
              onClick={() => void loadUsage()}
              disabled={loading}
              className="h-10 rounded-xl bg-[#174A91] px-5 text-sm font-semibold text-white hover:bg-[#123B75] disabled:opacity-50"
            >
              Refresh
            </button>
          </div>
        </div>

        {error && (
          <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
            {error}
          </div>
        )}

        <div className="overflow-hidden rounded-2xl border border-stock-border bg-stock-white">
          <div className="flex flex-col gap-2 border-b border-stock-border p-5 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="font-semibold text-stock-deep-navy">
                Business Resource Consumption
              </h2>
              <p className="mt-1 text-sm text-stock-secondary-text">
                Compare actual usage against each subscription plan's limits.
              </p>
            </div>

            <span className="text-sm text-stock-secondary-text">
              {pagination.total} businesses
            </span>
          </div>

          {loading ? (
            <div className="p-10 text-center text-sm text-stock-secondary-text">
              Loading platform usage...
            </div>
          ) : businesses.length === 0 ? (
            <div className="p-10 text-center text-sm text-stock-secondary-text">
              No business usage records found.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[1050px] text-left">
                <thead className="bg-gray-50">
                  <tr className="text-xs uppercase tracking-wide text-stock-secondary-text">
                    <th className="px-5 py-4 font-semibold">Business</th>
                    <th className="px-5 py-4 font-semibold">Plan</th>
                    <th className="px-5 py-4 font-semibold">Products</th>
                    <th className="px-5 py-4 font-semibold">Employees</th>
                    <th className="px-5 py-4 font-semibold">Warehouses</th>
                  </tr>
                </thead>

                <tbody className="divide-y divide-stock-border">
                  {businesses.map((business) => {
                    const owner = getOwner(business.owner);

                    return (
                      <tr key={business._id} className="align-top">
                        <td className="px-5 py-5">
                          <p className="font-semibold text-stock-deep-navy">
                            {business.businessName}
                          </p>
                          <p className="mt-1 text-xs text-stock-secondary-text">
                            {owner.name}
                          </p>
                          <p className="text-xs text-stock-secondary-text">
                            {owner.email}
                          </p>
                        </td>

                        <td className="px-5 py-5">
                          <PlanBadge plan={business.plan} />
                        </td>

                        <td className="px-5 py-5">
                          <UsageBar
                            label="Products"
                            metric={business.usage.products}
                          />
                        </td>

                        <td className="px-5 py-5">
                          <UsageBar
                            label="Employees"
                            metric={business.usage.employees}
                          />
                        </td>

                        <td className="px-5 py-5">
                          <UsageBar
                            label="Warehouses"
                            metric={business.usage.warehouses}
                          />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          <div className="flex flex-col gap-3 border-t border-stock-border p-5 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-sm text-stock-secondary-text">
              Showing {businesses.length} of {pagination.total} businesses
              {" · "}
              {totalWarehouses.toLocaleString("en-IN")} warehouses on this page
            </p>

            <div className="flex items-center gap-3">
              <button
                type="button"
                disabled={loading || pagination.page <= 1}
                onClick={() =>
                  setPagination((current) => ({
                    ...current,
                    page: current.page - 1,
                  }))
                }
                className="rounded-lg border border-stock-border px-4 py-2 text-sm font-medium text-stock-deep-navy disabled:cursor-not-allowed disabled:opacity-40"
              >
                Previous
              </button>

              <span className="text-sm text-stock-secondary-text">
                Page {pagination.page} of {pagination.totalPages || 1}
              </span>

              <button
                type="button"
                disabled={
                  loading ||
                  pagination.page >= pagination.totalPages
                }
                onClick={() =>
                  setPagination((current) => ({
                    ...current,
                    page: current.page + 1,
                  }))
                }
                className="rounded-lg border border-stock-border px-4 py-2 text-sm font-medium text-stock-deep-navy disabled:cursor-not-allowed disabled:opacity-40"
              >
                Next
              </button>
            </div>
          </div>
        </div>
      </div>
    </AppShell>
  );
}
