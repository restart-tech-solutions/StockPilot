import { useEffect, useState } from "react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { AdminError, AdminLoading, AdminPageFrame } from "../AdminPageFrame";
import { fetchAdminOverview, type AdminOverview } from "../adminApi";
import { StockPilotApiError } from "../../../services/api";

interface DashboardResponse {
  overview: AdminOverview;
  recentBusinesses: Array<{
    _id: string;
    businessName: string;
    status: string;
    createdAt: string;
    ownerId: { name: string; email: string } | string;
  }>;
  recentActivities: Array<{
    _id: string;
    action: string;
    summary: string;
    createdAt: string;
    actorUserId: { name: string } | string;
  }>;
  revenueDefinition: string;
}

function formatCurrency(amount: number, currency: string) {
  return new Intl.NumberFormat(undefined, {
    style: "currency",
    currency,
    maximumFractionDigits: 0,
  }).format(amount);
}

export function AdminDashboardPage() {
  const [data, setData] = useState<DashboardResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    fetchAdminOverview()
      .then((response) => {
        if (active) setData(response);
      })
      .catch((requestError: unknown) => {
        if (active) {
          setError(
            requestError instanceof StockPilotApiError
              ? requestError.message
              : "Unable to load platform dashboard."
          );
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  return (
    <AdminPageFrame
      title="Super Admin Dashboard"
      description="Live operational overview across StockPilot businesses and subscriptions."
    >
      {loading && <AdminLoading />}
      {!loading && error && <AdminError message={error} />}
      {data && (
        <div className="space-y-6">
          <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {[
              ["Registered businesses", data.overview.totalBusinesses, "All platform tenants"],
              ["Active businesses", data.overview.activeBusinesses, "Currently enabled"],
              ["Suspended businesses", data.overview.suspendedBusinesses, "Access restricted"],
              ["Registered users", data.overview.totalUsers, "Excludes Super Admin"],
              ["Products", data.overview.totalProducts, "Across all businesses"],
              ["Orders", data.overview.totalOrders, "All recorded sales orders"],
              ["Active subscriptions", data.overview.activeSubscriptions, "Active and in-trial"],
              ["Expired subscriptions", data.overview.expiredSubscriptions, "Expired or past end date"],
            ].map(([label, value, note]) => (
              <article key={label} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                <p className="text-sm font-medium text-slate-500">{label}</p>
                <p className="mt-3 text-3xl font-semibold tracking-tight text-[#10213D]">
                  {Number(value).toLocaleString()}
                </p>
                <p className="mt-2 text-xs text-slate-400">{note}</p>
              </article>
            ))}
          </section>

          <section className="grid gap-6 xl:grid-cols-[minmax(0,1.5fr)_minmax(320px,1fr)]">
            <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <div className="mb-5">
                <h2 className="font-semibold text-[#10213D]">Business registrations</h2>
                <p className="mt-1 text-xs text-slate-500">Monthly registrations, last 12 months</p>
              </div>
              <div className="h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={data.overview.monthlyBusinessRegistrations}>
                    <defs>
                      <linearGradient id="businessRegistrations" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#2563eb" stopOpacity={0.25} />
                        <stop offset="95%" stopColor="#2563eb" stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} />
                    <XAxis dataKey="month" tick={{ fontSize: 11 }} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Area
                      type="monotone"
                      dataKey="registrations"
                      stroke="#2563eb"
                      fill="url(#businessRegistrations)"
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </article>

            <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <h2 className="font-semibold text-[#10213D]">Platform subscription revenue</h2>
              <p className="mt-1 text-xs leading-5 text-slate-500">{data.revenueDefinition}</p>
              <div className="mt-5 space-y-3">
                {data.overview.platformSubscriptionRevenue.length === 0 && (
                  <p className="rounded-xl bg-slate-50 p-4 text-sm text-slate-500">
                    No captured subscription payments yet.
                  </p>
                )}
                {data.overview.platformSubscriptionRevenue.map((item) => (
                  <div key={item._id} className="flex items-center justify-between rounded-xl bg-slate-50 px-4 py-3">
                    <div>
                      <p className="text-xs text-slate-500">Captured in {item._id}</p>
                      <p className="mt-1 font-semibold text-[#10213D]">
                        {formatCurrency(item.amount, item._id)}
                      </p>
                    </div>
                    <span className="text-xs text-slate-500">{item.payments} payments</span>
                  </div>
                ))}
              </div>
            </article>
          </section>

          <section className="grid gap-6 xl:grid-cols-2">
            <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <h2 className="font-semibold text-[#10213D]">Recent businesses</h2>
              <div className="mt-4 divide-y divide-slate-100">
                {data.recentBusinesses.map((business) => (
                  <div key={business._id} className="flex items-center justify-between gap-4 py-3">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-slate-800">{business.businessName}</p>
                      <p className="mt-1 text-xs text-slate-500">
                        {typeof business.ownerId === "string" ? business.ownerId : business.ownerId?.email ?? "Owner account deleted"}
                      </p>
                    </div>
                    <span className="shrink-0 rounded-full bg-slate-100 px-2.5 py-1 text-xs text-slate-600">
                      {business.status ?? "ACTIVE"}
                    </span>
                  </div>
                ))}
                {data.recentBusinesses.length === 0 && (
                  <p className="py-5 text-sm text-slate-500">No businesses registered yet.</p>
                )}
              </div>
            </article>

            <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <h2 className="font-semibold text-[#10213D]">Recent platform activities</h2>
              <div className="mt-4 space-y-3">
                {data.recentActivities.map((activity) => (
                  <div key={activity._id} className="rounded-xl bg-slate-50 px-4 py-3">
                    <p className="text-sm font-medium text-slate-800">{activity.summary}</p>
                    <p className="mt-1 text-xs text-slate-500">
                      {activity.action} · {new Date(activity.createdAt).toLocaleString()}
                    </p>
                  </div>
                ))}
                {data.recentActivities.length === 0 && (
                  <p className="py-5 text-sm text-slate-500">No platform admin activity recorded yet.</p>
                )}
              </div>
            </article>
          </section>
        </div>
      )}
    </AdminPageFrame>
  );
}
