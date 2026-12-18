import { useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import { AdminPageFrame } from "../AdminPageFrame";
import { apiRequest, StockPilotApiError } from "../../../services/api";
import { useAuth } from "../../../features/auth/authContext";

export function PasswordChangePage() {
  const navigate = useNavigate();
  const { user, setUser } = useAuth();
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError("");
    if (newPassword.length < 8) {
      setError("New password must be at least 8 characters.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setError("The new passwords do not match.");
      return;
    }
    setSaving(true);
    try {
      await apiRequest("/auth/change-password", {
        method: "POST",
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      if (user) setUser({ ...user, mustChangePassword: false });
      navigate("/admin/dashboard", { replace: true });
    } catch (requestError) {
      setError(
        requestError instanceof StockPilotApiError
          ? requestError.message
          : "Unable to change password."
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <AdminPageFrame
      title="Change your password"
      description="Set a new password to complete Super Admin account setup."
    >
      <form onSubmit={(event) => void submit(event)} className="mx-auto max-w-xl space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <p className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm leading-6 text-amber-900">
          Your bootstrap password must be changed before you can access platform administration.
        </p>
        {error && <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>}
        <label className="block text-sm font-medium text-slate-700">
          Current password
          <input required type="password" autoComplete="current-password" value={currentPassword} onChange={(event) => setCurrentPassword(event.target.value)} className="mt-1 h-11 w-full rounded-lg border border-slate-200 px-3" />
        </label>
        <label className="block text-sm font-medium text-slate-700">
          New password
          <input required minLength={8} type="password" autoComplete="new-password" value={newPassword} onChange={(event) => setNewPassword(event.target.value)} className="mt-1 h-11 w-full rounded-lg border border-slate-200 px-3" />
        </label>
        <label className="block text-sm font-medium text-slate-700">
          Confirm new password
          <input required minLength={8} type="password" autoComplete="new-password" value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} className="mt-1 h-11 w-full rounded-lg border border-slate-200 px-3" />
        </label>
        <button type="submit" disabled={saving} className="h-11 w-full rounded-lg bg-[#174A91] px-4 text-sm font-semibold text-white disabled:opacity-50">
          {saving ? "Updating..." : "Update password"}
        </button>
      </form>
    </AdminPageFrame>
  );
}
