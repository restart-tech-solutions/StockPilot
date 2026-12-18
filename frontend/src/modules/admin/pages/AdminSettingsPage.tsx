import { useEffect, useState, type FormEvent } from "react";
import { AdminError, AdminLoading, AdminPageFrame } from "../AdminPageFrame";
import { AdminPlan, AdminSettings } from "../adminApi";
import { apiRequest, StockPilotApiError } from "../../../services/api";
import { useAuth } from "../../../features/auth/authContext";

interface SettingsResponse {
  settings: AdminSettings;
  adminProfile: { name: string; email: string };
  plans: AdminPlan[];
}

export function AdminSettingsPage() {
  const { user, setUser } = useAuth();
  const [data, setData] = useState<SettingsResponse | null>(null);
  const [platformName, setPlatformName] = useState("");
  const [platformEmail, setPlatformEmail] = useState("");
  const [defaultTrialDays, setDefaultTrialDays] = useState(14);
  const [maintenanceMode, setMaintenanceMode] = useState(false);
  const [allowBusinessRegistration, setAllowBusinessRegistration] = useState(true);
  const [adminName, setAdminName] = useState("");
  const [plans, setPlans] = useState<AdminPlan[]>([]);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const loadSettings = async () => {
    setError("");
    try {
      const response = await apiRequest<{ success: boolean } & SettingsResponse>("/admin/settings");
      setData(response);
      setPlatformName(response.settings.platformName);
      setPlatformEmail(response.settings.platformEmail);
      setDefaultTrialDays(response.settings.defaultTrialDays);
      setMaintenanceMode(response.settings.maintenanceMode);
      setAllowBusinessRegistration(response.settings.allowBusinessRegistration);
      setAdminName(response.adminProfile.name);
      setPlans(response.plans);
    } catch (requestError) {
      setError(
        requestError instanceof StockPilotApiError
          ? requestError.message
          : "Unable to load platform settings."
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadSettings();
  }, []);

  const saveSettings = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSaving(true);
    setError("");
    setMessage("");
    try {
      const response = await apiRequest<{ success: boolean; settings: AdminSettings; adminProfile: { name: string; email: string } }>("/admin/settings", {
        method: "PATCH",
        body: JSON.stringify({
          platformName,
          platformEmail,
          defaultTrialDays,
          maintenanceMode,
          allowBusinessRegistration,
          adminName,
          subscriptionPricing: Object.fromEntries(
            plans.map((plan) => [
              plan.id,
              {
                monthlyPrice: plan.monthlyPrice,
                yearlyPrice: plan.yearlyPrice,
              },
            ])
          ),
        }),
      });
      if (user) setUser({ ...user, name: response.adminProfile.name });
      setMessage("Platform settings saved.");
      await loadSettings();
    } catch (requestError) {
      setError(
        requestError instanceof StockPilotApiError
          ? requestError.message
          : "Unable to save platform settings."
      );
    } finally {
      setSaving(false);
    }
  };

  const changePassword = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError("");
    setMessage("");
    if (newPassword.length < 8 || newPassword !== confirmPassword) {
      setError(newPassword.length < 8 ? "New password must be at least 8 characters." : "New passwords do not match.");
      return;
    }
    setSaving(true);
    try {
      await apiRequest("/auth/change-password", {
        method: "POST",
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      if (user) setUser({ ...user, mustChangePassword: false });
      setMessage("Admin password changed.");
    } catch (requestError) {
      setError(
        requestError instanceof StockPilotApiError
          ? requestError.message
          : "Unable to change admin password."
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <AdminPageFrame
      title="System settings"
      description="Configure platform identity, subscriptions, access, maintenance, and your admin account."
    >
      {loading && <AdminLoading />}
      {!loading && error && !data && <AdminError message={error} />}
      {data && (
        <div className="space-y-6">
          {error && <AdminError message={error} />}
          {message && <div role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">{message}</div>}
          <form onSubmit={(event) => void saveSettings(event)} className="space-y-5 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <section>
              <h2 className="text-lg font-semibold text-[#10213D]">Platform profile</h2>
              <div className="mt-4 grid gap-4 sm:grid-cols-2">
                <label className="text-sm font-medium text-slate-700">
                  Platform name
                  <input required maxLength={100} value={platformName} onChange={(event) => setPlatformName(event.target.value)} className="mt-1 h-11 w-full rounded-lg border border-slate-200 px-3" />
                </label>
                <label className="text-sm font-medium text-slate-700">
                  Platform email
                  <input type="email" value={platformEmail} onChange={(event) => setPlatformEmail(event.target.value)} placeholder="Not configured" className="mt-1 h-11 w-full rounded-lg border border-slate-200 px-3" />
                </label>
                <label className="text-sm font-medium text-slate-700">
                  Super Admin display name
                  <input required maxLength={100} value={adminName} onChange={(event) => setAdminName(event.target.value)} className="mt-1 h-11 w-full rounded-lg border border-slate-200 px-3" />
                </label>
                <label className="text-sm font-medium text-slate-700">
                  Admin email
                  <input disabled value={data.adminProfile.email} className="mt-1 h-11 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 text-slate-500" />
                </label>
              </div>
            </section>

            <section className="border-t border-slate-100 pt-5">
              <h2 className="text-lg font-semibold text-[#10213D]">Subscription settings</h2>
              <label className="mt-4 block max-w-sm text-sm font-medium text-slate-700">
                Default trial duration (days)
                <input type="number" min={0} max={90} value={defaultTrialDays} onChange={(event) => setDefaultTrialDays(Number(event.target.value))} className="mt-1 h-11 w-full rounded-lg border border-slate-200 px-3" />
              </label>
              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                {plans.map((plan) => (
                  <div key={plan.id} className="rounded-xl bg-slate-50 p-4">
                    <p className="font-semibold text-slate-800">{plan.name}</p>
                    <div className="mt-3 grid grid-cols-2 gap-3">
                      <label className="text-xs text-slate-500">
                        Monthly price
                        <input
                          type="number"
                          min={0}
                          step="1"
                          value={plan.monthlyPrice}
                          onChange={(event) => {
                            const monthlyPrice = Number(event.target.value);
                            setPlans((current) =>
                              current.map((item) =>
                                item.id === plan.id ? { ...item, monthlyPrice } : item
                              )
                            );
                          }}
                          className="mt-1 h-10 w-full rounded-lg border border-slate-200 bg-white px-2 text-sm text-slate-800"
                        />
                      </label>
                      <label className="text-xs text-slate-500">
                        Yearly price
                        <input
                          type="number"
                          min={0}
                          step="1"
                          value={plan.yearlyPrice}
                          onChange={(event) => {
                            const yearlyPrice = Number(event.target.value);
                            setPlans((current) =>
                              current.map((item) =>
                                item.id === plan.id ? { ...item, yearlyPrice } : item
                              )
                            );
                          }}
                          className="mt-1 h-10 w-full rounded-lg border border-slate-200 bg-white px-2 text-sm text-slate-800"
                        />
                      </label>
                    </div>
                  </div>
                ))}
              </div>
            </section>

            <section className="space-y-3 border-t border-slate-100 pt-5">
              <h2 className="text-lg font-semibold text-[#10213D]">Platform access</h2>
              <label className="flex items-start gap-3 rounded-xl bg-slate-50 p-4">
                <input type="checkbox" checked={allowBusinessRegistration} onChange={(event) => setAllowBusinessRegistration(event.target.checked)} className="mt-1 h-4 w-4" />
                <span>
                  <span className="block text-sm font-medium text-slate-800">Allow new registrations</span>
                  <span className="mt-1 block text-xs text-slate-500">When disabled, new accounts and business workspaces cannot be created.</span>
                </span>
              </label>
              <label className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4">
                <input type="checkbox" checked={maintenanceMode} onChange={(event) => setMaintenanceMode(event.target.checked)} className="mt-1 h-4 w-4" />
                <span>
                  <span className="block text-sm font-medium text-amber-900">Maintenance mode</span>
                  <span className="mt-1 block text-xs text-amber-800">Blocks normal platform APIs; authenticated Super Admin APIs remain available.</span>
                </span>
              </label>
            </section>
            <div className="flex justify-end border-t border-slate-100 pt-4">
              <button type="submit" disabled={saving} className="h-11 rounded-lg bg-[#174A91] px-5 text-sm font-semibold text-white disabled:opacity-50">{saving ? "Saving..." : "Save settings"}</button>
            </div>
          </form>

          <form onSubmit={(event) => void changePassword(event)} className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <div>
              <h2 className="text-lg font-semibold text-[#10213D]">Change admin password</h2>
              <p className="mt-1 text-sm text-slate-500">Password is verified and hashed by the backend.</p>
            </div>
            <div className="grid gap-4 md:grid-cols-3">
              <input required type="password" autoComplete="current-password" placeholder="Current password" value={currentPassword} onChange={(event) => setCurrentPassword(event.target.value)} className="h-11 rounded-lg border border-slate-200 px-3 text-sm" />
              <input required minLength={8} type="password" autoComplete="new-password" placeholder="New password" value={newPassword} onChange={(event) => setNewPassword(event.target.value)} className="h-11 rounded-lg border border-slate-200 px-3 text-sm" />
              <input required minLength={8} type="password" autoComplete="new-password" placeholder="Confirm new password" value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} className="h-11 rounded-lg border border-slate-200 px-3 text-sm" />
            </div>
            <div className="flex justify-end">
              <button type="submit" disabled={saving} className="h-11 rounded-lg border border-slate-200 px-4 text-sm font-semibold text-slate-700 disabled:opacity-50">{saving ? "Updating..." : "Change password"}</button>
            </div>
          </form>
        </div>
      )}
    </AdminPageFrame>
  );
}
