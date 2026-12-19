import { useCallback, useEffect, useState, type FormEvent } from "react";
import { AdminError, AdminLoading, AdminPageFrame } from "../AdminPageFrame";
import {
  fetchAdminBusinesses,
  fetchAdminPayments,
  fetchAdminSubscriptions,
  type AdminBusiness,
  type AdminPlan,
} from "../adminApi";
import { apiRequest, StockPilotApiError } from "../../../services/api";

interface SubscriptionRow {
  _id: string;
  businessId: { _id: string; businessName: string; status: string } | string;
  plan: string;
  status: string;
  effectiveStatus: string;
  billingCycle: string;
  amount: number;
  currency: string;
  endDate?: string;
}

interface SubscriptionHistoryEntry {
  _id: string;
  plan: string;
  status: string;
  amount: number;
  currency: string;
  billingCycle: string;
  source: string;
  createdAt: string;
  changedBy: { name: string } | string;
}

function getBusinessId(value: SubscriptionRow["businessId"]): string {
  return typeof value === "string" ? value : value?._id ?? "";
}

function getBusinessName(value: SubscriptionRow["businessId"]): string {
  return typeof value === "string" ? value : value?.businessName ?? "Deleted business";
}

export function SubscriptionManagementPage() {
  const [subscriptions, setSubscriptions] = useState<SubscriptionRow[]>([]);
  const [plans, setPlans] = useState<AdminPlan[]>([]);
  const [businesses, setBusinesses] = useState<AdminBusiness[]>([]);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [planFilter, setPlanFilter] = useState("ALL");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [selectedBusinessId, setSelectedBusinessId] = useState("");
  const [plan, setPlan] = useState("FREE");
  const [billingCycle, setBillingCycle] = useState("MONTHLY");
  const [subscriptionStatus, setSubscriptionStatus] = useState("ACTIVE");
  const [trialDays, setTrialDays] = useState(14);
  const [saving, setSaving] = useState(false);
  const [history, setHistory] = useState<SubscriptionHistoryEntry[] | null>(null);
  const [formOpen, setFormOpen] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [subscriptionResponse, businessResponse] = await Promise.all([
        fetchAdminSubscriptions(search, statusFilter, planFilter),
        fetchAdminBusinesses("", "ALL"),
      ]);
      setSubscriptions(subscriptionResponse.subscriptions);
      setPlans(subscriptionResponse.plans);
      setBusinesses(businessResponse.businesses);
    } catch (requestError) {
      setError(
        requestError instanceof StockPilotApiError
          ? requestError.message
          : "Unable to load subscription data."
      );
    } finally {
      setLoading(false);
    }
  }, [search, statusFilter, planFilter]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const openForm = (subscription?: SubscriptionRow) => {
    setFormOpen(true);
    setSelectedBusinessId(subscription ? getBusinessId(subscription.businessId) : "");
    setPlan(subscription?.plan ?? "FREE");
    setBillingCycle(subscription?.billingCycle ?? "MONTHLY");
    setSubscriptionStatus(subscription?.effectiveStatus ?? "ACTIVE");
    setTrialDays(14);
  };

  const saveSubscription = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!selectedBusinessId) {
      setError("Choose a business before assigning a plan.");
      return;
    }
    if (!window.confirm("Save this subscription assignment or plan change?")) return;
    setSaving(true);
    setError("");
    try {
      await apiRequest(`/admin/subscriptions/${selectedBusinessId}`, {
        method: "PATCH",
        body: JSON.stringify({
          plan,
          billingCycle,
          status: subscriptionStatus,
          ...(subscriptionStatus === "TRIAL" ? { trialDays } : {}),
        }),
      });
      setFormOpen(false);
      setSelectedBusinessId("");
      await loadData();
    } catch (requestError) {
      setError(
        requestError instanceof StockPilotApiError
          ? requestError.message
          : "Unable to save subscription."
      );
    } finally {
      setSaving(false);
    }
  };

  const showHistory = async (businessId: string) => {
    setError("");
    try {
      const response = await apiRequest<{ success: boolean; history: SubscriptionHistoryEntry[] }>(
        `/admin/subscriptions/${businessId}/history`
      );
      setHistory(response.history);
    } catch (requestError) {
      setError(
        requestError instanceof StockPilotApiError
          ? requestError.message
          : "Unable to load subscription history."
      );
    }
  };

  return (
    <AdminPageFrame
      title="Subscription management"
      description="Review plans, billing cycles, trial periods, renewal dates, and subscription history."
    >
      <div className="space-y-5">
        <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 md:flex-row">
          <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search business name or contact email" className="h-11 min-w-0 flex-1 rounded-xl border border-slate-200 px-3 text-sm" />
          <select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)} className="h-11 rounded-xl border border-slate-200 bg-white px-3 text-sm">
            <option value="ALL">All statuses</option>
            {["TRIAL", "ACTIVE", "PAST_DUE", "CANCELLED", "EXPIRED"].map((item) => <option key={item}>{item}</option>)}
          </select>
          <select value={planFilter} onChange={(event) => setPlanFilter(event.target.value)} className="h-11 rounded-xl border border-slate-200 bg-white px-3 text-sm">
            <option value="ALL">All plans</option>
            {["FREE", "STARTER", "PRO", "ENTERPRISE"].map((item) => <option key={item}>{item}</option>)}
          </select>
          <button type="button" onClick={() => openForm()} className="h-11 shrink-0 rounded-xl bg-[#174A91] px-4 text-sm font-semibold text-white">
            Assign plan
          </button>
        </div>
        {error && <AdminError message={error} />}
        {loading && <AdminLoading />}
        {!loading && !error && subscriptions.length === 0 && (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-500">
            No subscriptions found. Assign a plan to a business to get started.
          </div>
        )}
        {!loading && subscriptions.length > 0 && (
          <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm">
            <table className="w-full min-w-[850px] text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-5 py-4">Business</th>
                  <th className="px-5 py-4">Plan</th>
                  <th className="px-5 py-4">Billing</th>
                  <th className="px-5 py-4">Status</th>
                  <th className="px-5 py-4">Renewal / expiry</th>
                  <th className="px-5 py-4">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {subscriptions.map((subscription) => {
                  const businessId = getBusinessId(subscription.businessId);
                  return (
                    <tr key={subscription._id}>
                      <td className="px-5 py-4 font-medium text-slate-800">{getBusinessName(subscription.businessId)}</td>
                      <td className="px-5 py-4">{subscription.plan} · {subscription.amount} {subscription.currency}</td>
                      <td className="px-5 py-4">{subscription.billingCycle}</td>
                      <td className="px-5 py-4">{subscription.effectiveStatus}</td>
                      <td className="px-5 py-4 text-slate-500">{subscription.endDate ? new Date(subscription.endDate).toLocaleDateString() : "No expiry"}</td>
                      <td className="px-5 py-4">
                        <div className="flex gap-2">
                          <button type="button" onClick={() => openForm(subscription)} className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold">Change</button>
                          <button type="button" onClick={() => void showHistory(businessId)} className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold">History</button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {formOpen && (
          <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/50 p-4">
            <form onSubmit={(event) => void saveSubscription(event)} className="w-full max-w-lg space-y-4 rounded-2xl bg-white p-6 shadow-2xl">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 className="text-lg font-semibold text-[#10213D]">Assign or change plan</h2>
                  <p className="mt-1 text-xs text-slate-500">Manual changes are recorded in the subscription history.</p>
                </div>
                <button type="button" onClick={() => setFormOpen(false)} className="rounded-lg border px-3 py-2 text-sm">Close</button>
              </div>
              <label className="block text-sm font-medium text-slate-700">
                Business
                <select required value={selectedBusinessId} onChange={(event) => setSelectedBusinessId(event.target.value)} className="mt-1 h-11 w-full rounded-lg border border-slate-200 bg-white px-3">
                  <option value="">Select a business</option>
                  {businesses.map((business) => <option key={business._id} value={business._id}>{business.businessName}</option>)}
                </select>
              </label>
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="text-sm font-medium text-slate-700">
                  Plan
                  <select value={plan} onChange={(event) => setPlan(event.target.value)} className="mt-1 h-11 w-full rounded-lg border border-slate-200 bg-white px-3">
                    {plans.map((item) => <option key={item.id} value={item.id}>{item.name} · ₹{item.monthlyPrice}/mo · ₹{item.yearlyPrice}/yr</option>)}
                  </select>
                </label>
                <label className="text-sm font-medium text-slate-700">
                  Billing cycle
                  <select value={billingCycle} onChange={(event) => setBillingCycle(event.target.value)} className="mt-1 h-11 w-full rounded-lg border border-slate-200 bg-white px-3">
                    <option value="MONTHLY">Monthly</option>
                    <option value="YEARLY">Yearly</option>
                  </select>
                </label>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="text-sm font-medium text-slate-700">
                  Status
                  <select value={subscriptionStatus} onChange={(event) => setSubscriptionStatus(event.target.value)} className="mt-1 h-11 w-full rounded-lg border border-slate-200 bg-white px-3">
                    {["TRIAL", "ACTIVE", "PAST_DUE", "CANCELLED", "EXPIRED"].map((item) => <option key={item}>{item}</option>)}
                  </select>
                </label>
                {subscriptionStatus === "TRIAL" && (
                  <label className="text-sm font-medium text-slate-700">
                    Trial duration (days)
                    <input type="number" min={0} max={90} value={trialDays} onChange={(event) => setTrialDays(Number(event.target.value))} className="mt-1 h-11 w-full rounded-lg border border-slate-200 px-3" />
                  </label>
                )}
              </div>
              <div className="flex justify-end gap-2 border-t border-slate-100 pt-4">
                <button type="button" onClick={() => setFormOpen(false)} className="rounded-lg border border-slate-200 px-4 py-2 text-sm">Cancel</button>
                <button type="submit" disabled={saving} className="rounded-lg bg-[#174A91] px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">{saving ? "Saving..." : "Save subscription"}</button>
              </div>
            </form>
          </div>
        )}

        {history && (
          <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/50 p-4">
            <section role="dialog" aria-modal="true" className="max-h-[80vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl">
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-semibold text-[#10213D]">Subscription history</h2>
                <button type="button" onClick={() => setHistory(null)} className="rounded-lg border px-3 py-2 text-sm">Close</button>
              </div>
              <div className="mt-4 divide-y divide-slate-100">
                {history.map((entry) => (
                  <div key={entry._id} className="py-3 text-sm">
                    <p className="font-medium text-slate-800">{entry.plan} · {entry.status} · {entry.billingCycle} · {entry.amount} {entry.currency}</p>
                    <p className="mt-1 text-xs text-slate-500">{entry.source} · {new Date(entry.createdAt).toLocaleString()}</p>
                  </div>
                ))}
                {history.length === 0 && <p className="py-5 text-sm text-slate-500">No subscription changes recorded.</p>}
              </div>
            </section>
          </div>
        )}
      </div>
    </AdminPageFrame>
  );
}

export function PaymentManagementPage() {
  const [payments, setPayments] = useState<Awaited<ReturnType<typeof fetchAdminPayments>>["payments"]>([]);
  const [revenue, setRevenue] = useState<Array<{ _id: string; amount: number; payments: number }>>([]);
  const [definition, setDefinition] = useState("");
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("ALL");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadPayments = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const response = await fetchAdminPayments(search, status);
      setPayments(response.payments);
      setRevenue(response.revenueByCurrency);
      setDefinition(response.revenueDefinition);
    } catch (requestError) {
      setError(
        requestError instanceof StockPilotApiError
          ? requestError.message
          : "Unable to load platform payments."
      );
    } finally {
      setLoading(false);
    }
  }, [search, status]);

  useEffect(() => {
    void loadPayments();
  }, [loadPayments]);

  return (
    <AdminPageFrame
      title="Platform payments"
      description="Subscription payment records and captured platform revenue. Business sales are reported separately."
    >
      <div className="space-y-5">
        <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {revenue.map((item) => (
            <article key={item._id} className="rounded-2xl border border-slate-200 bg-white p-5">
              <p className="text-xs text-slate-500">Captured subscription revenue · {item._id}</p>
              <p className="mt-2 text-2xl font-semibold text-[#10213D]">{item.amount.toLocaleString()} {item._id}</p>
              <p className="mt-1 text-xs text-slate-500">{item.payments} captured payments</p>
            </article>
          ))}
          {revenue.length === 0 && !loading && (
            <div className="rounded-xl border border-slate-200 bg-white p-5 text-sm text-slate-500">No captured payments yet.</div>
          )}
        </section>
        <p className="text-xs leading-5 text-slate-500">{definition}</p>
        <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 sm:flex-row">
          <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search business, user, or transaction ID" className="h-11 min-w-0 flex-1 rounded-xl border border-slate-200 px-3 text-sm" />
          <select value={status} onChange={(event) => setStatus(event.target.value)} className="h-11 rounded-xl border border-slate-200 bg-white px-3 text-sm">
            <option value="ALL">All statuses</option>
            {["PENDING", "CAPTURED", "FAILED"].map((item) => <option key={item}>{item}</option>)}
          </select>
        </div>
        {error && <AdminError message={error} />}
        {loading && <AdminLoading />}
        {!loading && !error && payments.length === 0 && (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-500">No payment records match these filters.</div>
        )}
        {!loading && payments.length > 0 && (
          <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm">
            <table className="w-full min-w-[900px] text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-5 py-4">Transaction</th>
                  <th className="px-5 py-4">Business / user</th>
                  <th className="px-5 py-4">Plan</th>
                  <th className="px-5 py-4">Amount</th>
                  <th className="px-5 py-4">Status</th>
                  <th className="px-5 py-4">Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {payments.map((payment) => (
                  <tr key={payment._id}>
                    <td className="px-5 py-4">
                      <p className="font-medium text-slate-800">{payment.razorpayPaymentId || "Pending capture"}</p>
                      <p className="mt-1 text-xs text-slate-500">Order {payment.razorpayOrderId}</p>
                    </td>
                    <td className="px-5 py-4">
                      <p>{typeof payment.businessId === "string" ? payment.businessId : payment.businessId?.businessName ?? "Deleted business"}</p>
                      <p className="mt-1 text-xs text-slate-500">{typeof payment.userId === "string" ? payment.userId : payment.userId?.email ?? "Deleted user"}</p>
                    </td>
                    <td className="px-5 py-4">{payment.plan} · {payment.billingCycle}</td>
                    <td className="px-5 py-4">{payment.amount} {payment.currency}</td>
                    <td className="px-5 py-4">{payment.status}</td>
                    <td className="px-5 py-4 text-slate-500">{new Date(payment.paidAt ?? payment.createdAt).toLocaleString()}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </AdminPageFrame>
  );
}
