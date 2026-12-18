import { useEffect, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { AdminError, AdminLoading, AdminPageFrame } from "../AdminPageFrame";
import { apiRequest, StockPilotApiError } from "../../../services/api";

interface AnalyticsResponse {
  dailyRegistrations: Array<{
    date: string;
    businesses: number;
    users: number;
  }>;
  series: Array<{
    month: string;
    businessRegistrations: number;
    userRegistrations: number;
    subscriptionStarts: number;
    capturedSubscriptionRevenue: Array<{ currency: string; amount: number }>;
  }>;
  businessStatus: Array<{ status: string; count: number }>;
  revenueDefinition: string;
}

export function AdminAnalyticsPage() {
  const [data, setData] = useState<AnalyticsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    apiRequest<{ success: boolean } & AnalyticsResponse>("/admin/analytics")
      .then((response) => {
        if (active) setData(response);
      })
      .catch((requestError: unknown) => {
        if (active) {
          setError(
            requestError instanceof StockPilotApiError
              ? requestError.message
              : "Unable to load platform analytics."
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
      title="Platform analytics"
      description="Business, user, subscription, and platform payment trends over the past 12 months."
    >
      {loading && <AdminLoading />}
      {!loading && error && <AdminError message={error} />}
      {data && (
        <div className="space-y-6">
          <section className="grid gap-6 xl:grid-cols-2">
            <article className="rounded-2xl border border-slate-200 bg-white p-5 xl:col-span-2">
              <h2 className="font-semibold text-[#10213D]">Daily registrations · last 30 days</h2>
              <div className="mt-4 h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={data.dailyRegistrations}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} />
                    <XAxis dataKey="date" tick={{ fontSize: 10 }} interval={4} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Legend />
                    <Line type="monotone" dataKey="businesses" name="Businesses" stroke="#2563eb" />
                    <Line type="monotone" dataKey="users" name="Users" stroke="#10b981" />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </article>
            <article className="rounded-2xl border border-slate-200 bg-white p-5">
              <h2 className="font-semibold text-[#10213D]">Business and user growth</h2>
              <div className="mt-4 h-80">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={data.series}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} />
                    <XAxis dataKey="month" tick={{ fontSize: 11 }} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Legend />
                    <Line type="monotone" dataKey="businessRegistrations" name="Businesses" stroke="#2563eb" />
                    <Line type="monotone" dataKey="userRegistrations" name="Users" stroke="#10b981" />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </article>
            <article className="rounded-2xl border border-slate-200 bg-white p-5">
              <h2 className="font-semibold text-[#10213D]">Subscription growth</h2>
              <div className="mt-4 h-80">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.series}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} />
                    <XAxis dataKey="month" tick={{ fontSize: 11 }} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Bar dataKey="subscriptionStarts" name="Subscription starts" fill="#7c3aed" radius={[5, 5, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </article>
          </section>
          <section className="grid gap-6 xl:grid-cols-[minmax(0,1.3fr)_minmax(300px,1fr)]">
            <article className="rounded-2xl border border-slate-200 bg-white p-5">
              <h2 className="font-semibold text-[#10213D]">Business status</h2>
              <div className="mt-4 space-y-3">
                {data.businessStatus.map((entry) => (
                  <div key={entry.status} className="flex items-center justify-between rounded-xl bg-slate-50 px-4 py-3">
                    <span className="text-sm text-slate-600">{entry.status}</span>
                    <span className="font-semibold text-slate-800">{entry.count.toLocaleString()}</span>
                  </div>
                ))}
              </div>
            </article>
            <article className="rounded-2xl border border-slate-200 bg-white p-5">
              <h2 className="font-semibold text-[#10213D]">Captured subscription revenue</h2>
              <p className="mt-1 text-xs leading-5 text-slate-500">{data.revenueDefinition}</p>
              <div className="mt-4 space-y-2">
                {data.series.map((month) => (
                  <div key={month.month} className="flex items-center justify-between border-b border-slate-100 py-2 text-sm">
                    <span className="text-slate-600">{month.month}</span>
                    <span className="text-right text-slate-700">
                      {month.capturedSubscriptionRevenue.length
                        ? month.capturedSubscriptionRevenue.map((item) => `${item.amount.toLocaleString()} ${item.currency}`).join(" · ")
                        : "—"}
                    </span>
                  </div>
                ))}
              </div>
            </article>
          </section>
        </div>
      )}
    </AdminPageFrame>
  );
}
