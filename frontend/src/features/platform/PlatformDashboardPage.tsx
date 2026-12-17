import { useCallback, useEffect, useState } from "react";
import { AppShell } from "../../components/layout/AppShell";
import { apiRequest } from "../../services/api";

interface RevenueItem {
  _id: string;
  totalRevenue: number;
  totalPayments: number;
}

interface PlatformBusiness {
  _id: string;
  businessName: string;
  category?: string;
  location?: string;
  createdAt?: string;
  ownerId?: {
    name?: string;
    email?: string;
  } | string | null;
  contactDetails?: {
    email?: string;
  };
}

interface PlatformOverview {
  totalBusinesses: number;
  totalSubscriptions: number;
  activePaidSubscriptions: number;
  expiredSubscriptions: number;
  revenue: RevenueItem[];
}

interface PlatformOverviewResponse {
  success: boolean;
  overview: PlatformOverview;
  recentBusinesses: PlatformBusiness[];
}

function formatCurrency(amount: number, currency: string): string {
  try {
    return new Intl.NumberFormat("en-IN", {
      style: "currency",
      currency,
      maximumFractionDigits: 2,
    }).format(amount);
  } catch {
    return `${currency} ${amount.toLocaleString("en-IN")}`;
  }
}

function formatDate(date?: string): string {
  if (!date) return "—";

  const parsedDate = new Date(date);

  if (Number.isNaN(parsedDate.getTime())) return "—";

  return parsedDate.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

function StatCard({
  title,
  value,
  description,
}: {
  title: string;
  value: string | number;
  description: string;
}) {
  return (
    <div className="rounded-2xl border border-stock-border bg-stock-white p-5 shadow-sm">
      <p className="text-sm font-medium text-stock-secondary-text">
        {title}
      </p>

      <p className="mt-3 text-3xl font-bold text-stock-deep-navy">
        {value}
      </p>

      <p className="mt-2 text-xs text-stock-secondary-text">
        {description}
      </p>
    </div>
  );
}

export function PlatformDashboardPage() {
  const [data, setData] = useState<PlatformOverviewResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);

  const loadOverview = useCallback(async () => {
    try {
      setLoading(true);
      setError("");

      const response = await apiRequest<PlatformOverviewResponse>(
        "/platform/overview",
        { method: "GET" }
      );

      if (!response.success || !response.overview) {
        throw new Error("Invalid platform overview response.");
      }

      setData(response);
      setLastUpdated(new Date());
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to load platform dashboard."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  const overview = data?.overview;

  return (
    <AppShell
      mode="platform"
      title="Platform Dashboard"
      description="Monitor StockPilot businesses, subscriptions and revenue."
      action={
        <button
          type="button"
          onClick={() => void loadOverview()}
          disabled={loading}
          className="rounded-xl bg-[#174A91] px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-[#123C77] disabled:cursor-not-allowed disabled:opacity-60"
        >
          {loading ? "Refreshing..." : "Refresh Data"}
        </button>
      }
    >
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-lg font-semibold text-stock-deep-navy">
              Platform Overview
            </h2>
            <p className="mt-1 text-sm text-stock-secondary-text">
              Live statistics from your StockPilot database.
            </p>
          </div>

          {lastUpdated && (
            <p className="text-xs text-stock-secondary-text">
              Updated: {lastUpdated.toLocaleTimeString("en-IN")}
            </p>
          )}
        </div>

        {error && (
          <div
            role="alert"
            className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700"
          >
            <p className="font-semibold">Dashboard could not be loaded</p>
            <p className="mt-1">{error}</p>
            <button
              type="button"
              onClick={() => void loadOverview()}
              className="mt-3 font-semibold underline"
            >
              Try again
            </button>
          </div>
        )}

        {loading && !data ? (
          <div className="rounded-2xl border border-stock-border bg-stock-white p-10 text-center text-sm text-stock-secondary-text">
            Loading platform statistics...
          </div>
        ) : data ? (
          <>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <StatCard
                title="Total Businesses"
                value={overview?.totalBusinesses ?? 0}
                description="Registered business accounts"
              />

              <StatCard
                title="Subscription Records"
                value={overview?.totalSubscriptions ?? 0}
                description="All recorded subscriptions"
              />

              <StatCard
                title="Active Paid Subscriptions"
                value={overview?.activePaidSubscriptions ?? 0}
                description="Currently active paid plans"
              />

              <StatCard
                title="Expired Subscriptions"
                value={overview?.expiredSubscriptions ?? 0}
                description="Expired or past-end-date paid plans"
              />
            </div>

            <section className="rounded-2xl border border-stock-border bg-stock-white p-5">
              <div>
                <h2 className="text-lg font-semibold text-stock-deep-navy">
                  Revenue Overview
                </h2>
                <p className="mt-1 text-sm text-stock-secondary-text">
                  Captured payments grouped by currency.
                </p>
              </div>

              {overview?.revenue?.length ? (
                <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {overview.revenue.map((item) => (
                    <div
                      key={item._id}
                      className="rounded-xl bg-stock-light-grey p-4"
                    >
                      <p className="text-sm text-stock-secondary-text">
                        {item._id} Revenue
                      </p>

                      <p className="mt-2 text-2xl font-bold text-stock-deep-navy">
                        {formatCurrency(item.totalRevenue, item._id)}
                      </p>

                      <p className="mt-2 text-xs text-stock-secondary-text">
                        {item.totalPayments} captured payments
                      </p>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="mt-5 rounded-xl bg-stock-light-grey p-5 text-sm text-stock-secondary-text">
                  No captured payments available yet.
                </p>
              )}
            </section>

            <section className="overflow-hidden rounded-2xl border border-stock-border bg-stock-white">
              <div className="border-b border-stock-border p-5">
                <h2 className="text-lg font-semibold text-stock-deep-navy">
                  Recent Business Registrations
                </h2>
                <p className="mt-1 text-sm text-stock-secondary-text">
                  Latest five businesses registered on StockPilot.
                </p>
              </div>

              {data.recentBusinesses?.length ? (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[650px] text-left text-sm">
                    <thead className="bg-stock-light-grey text-stock-secondary-text">
                      <tr>
                        <th className="px-5 py-3 font-semibold">Business</th>
                        <th className="px-5 py-3 font-semibold">Owner</th>
                        <th className="px-5 py-3 font-semibold">Category</th>
                        <th className="px-5 py-3 font-semibold">Location</th>
                        <th className="px-5 py-3 font-semibold">Registered</th>
                      </tr>
                    </thead>

                    <tbody>
                      {data.recentBusinesses.map((business) => {
                        const owner =
                          typeof business.ownerId === "object" &&
                          business.ownerId !== null
                            ? business.ownerId
                            : null;

                        return (
                          <tr
                            key={business._id}
                            className="border-t border-stock-border"
                          >
                            <td className="px-5 py-4 font-semibold text-stock-deep-navy">
                              {business.businessName}
                            </td>

                            <td className="px-5 py-4 text-stock-secondary-text">
                              <div>{owner?.name || "—"}</div>
                              <div className="text-xs">
                                {owner?.email ||
                                  business.contactDetails?.email ||
                                  "—"}
                              </div>
                            </td>

                            <td className="px-5 py-4 text-stock-secondary-text">
                              {business.category || "—"}
                            </td>

                            <td className="px-5 py-4 text-stock-secondary-text">
                              {business.location || "—"}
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
              ) : (
                <p className="p-6 text-sm text-stock-secondary-text">
                  No business registrations found.
                </p>
              )}
            </section>
          </>
        ) : (
          !error && (
            <div className="rounded-xl border border-stock-border bg-stock-white p-6 text-sm text-stock-secondary-text">
              No dashboard data available.
            </div>
          )
        )}
      </div>
    </AppShell>
  );
}
