import { useCallback, useEffect, useState } from "react";
import { AdminError, AdminLoading, AdminPageFrame } from "../AdminPageFrame";
import {
  fetchAdminBusinesses,
  fetchAdminUsers,
  type AdminBusiness,
  type AdminUser,
} from "../adminApi";
import { apiRequest, StockPilotApiError } from "../../../services/api";

export function UserManagementPage() {
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [businesses, setBusinesses] = useState<AdminBusiness[]>([]);
  const [search, setSearch] = useState("");
  const [role, setRole] = useState("ALL");
  const [status, setStatus] = useState("ALL");
  const [businessId, setBusinessId] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [savingId, setSavingId] = useState("");

  const loadUsers = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const response = await fetchAdminUsers(search, status, role, businessId);
      setUsers(response.users);
    } catch (requestError) {
      setError(
        requestError instanceof StockPilotApiError
          ? requestError.message
          : "Unable to load platform users."
      );
    } finally {
      setLoading(false);
    }
  }, [search, status, role, businessId]);

  useEffect(() => {
    void loadUsers();
  }, [loadUsers]);

  useEffect(() => {
    let active = true;
    fetchAdminBusinesses("", "ALL")
      .then((response) => {
        if (active) setBusinesses(response.businesses);
      })
      .catch((requestError: unknown) => {
        if (active) {
          setError(
            requestError instanceof StockPilotApiError
              ? requestError.message
              : "Unable to load business filters."
          );
        }
      });
    return () => {
      active = false;
    };
  }, []);

  const toggleUser = async (user: AdminUser) => {
    const nextActive = !user.isActive;
    if (!window.confirm(`${nextActive ? "Activate" : "Deactivate"} ${user.email}?`)) return;
    setSavingId(user._id);
    setError("");
    try {
      await apiRequest(`/admin/users/${user._id}/status`, {
        method: "PATCH",
        body: JSON.stringify({ isActive: nextActive }),
      });
      await loadUsers();
    } catch (requestError) {
      setError(
        requestError instanceof StockPilotApiError
          ? requestError.message
          : "Unable to update user access."
      );
    } finally {
      setSavingId("");
    }
  };

  return (
    <AdminPageFrame
      title="User management"
      description="Review account status, assigned roles, business memberships, and recent login activity."
    >
      <div className="space-y-5">
        <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 md:flex-row">
          <input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search by name or email"
            className="h-11 min-w-0 flex-1 rounded-xl border border-slate-200 px-3 text-sm"
          />
          <select value={role} onChange={(event) => setRole(event.target.value)} className="h-11 rounded-xl border border-slate-200 bg-white px-3 text-sm">
            <option value="ALL">All roles</option>
            <option value="BUSINESS_OWNER">Business owner</option>
            <option value="INVENTORY_MANAGER">Inventory manager</option>
            <option value="SALES_EMPLOYEE">Sales employee</option>
            <option value="ACCOUNTANT">Accountant</option>
          </select>
          <select value={status} onChange={(event) => setStatus(event.target.value)} className="h-11 rounded-xl border border-slate-200 bg-white px-3 text-sm">
            <option value="ALL">All statuses</option>
            <option value="ACTIVE">Active</option>
            <option value="INACTIVE">Inactive</option>
          </select>
          <select value={businessId} onChange={(event) => setBusinessId(event.target.value)} className="h-11 rounded-xl border border-slate-200 bg-white px-3 text-sm">
            <option value="">All businesses</option>
            {businesses.map((business) => <option key={business._id} value={business._id}>{business.businessName}</option>)}
          </select>
        </div>
        {error && <AdminError message={error} />}
        {loading && <AdminLoading />}
        {!loading && !error && users.length === 0 && (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-500">
            No users match these filters.
          </div>
        )}
        {!loading && users.length > 0 && (
          <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm">
            <table className="w-full min-w-[900px] text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-5 py-4">User</th>
                  <th className="px-5 py-4">Role</th>
                  <th className="px-5 py-4">Business memberships</th>
                  <th className="px-5 py-4">Last login</th>
                  <th className="px-5 py-4">Created</th>
                  <th className="px-5 py-4">Access</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {users.map((user) => (
                  <tr key={user._id}>
                    <td className="px-5 py-4">
                      <p className="font-semibold text-slate-800">{user.name}</p>
                      <p className="mt-1 text-xs text-slate-500">{user.email}</p>
                    </td>
                    <td className="px-5 py-4 text-slate-600">{user.role.replaceAll("_", " ")}</td>
                    <td className="max-w-72 px-5 py-4 text-slate-600">
                      {user.memberships.length === 0
                        ? "No memberships"
                        : user.memberships.map((membership, index) => {
                            const businessName =
                              typeof membership.businessId === "string"
                                ? membership.businessId
                                : membership.businessId?.businessName ?? "Deleted business";
                            return (
                              <span key={`${businessName}-${index}`} className="mr-1 inline-block rounded-md bg-slate-100 px-2 py-1 text-xs">
                                {businessName} · {membership.role.replaceAll("_", " ")}
                              </span>
                            );
                          })}
                    </td>
                    <td className="px-5 py-4 text-slate-500">
                      {user.lastLoginAt ? new Date(user.lastLoginAt).toLocaleString() : "Never"}
                    </td>
                    <td className="px-5 py-4 text-slate-500">{new Date(user.createdAt).toLocaleDateString()}</td>
                    <td className="px-5 py-4">
                      <button
                        type="button"
                        disabled={savingId === user._id}
                        onClick={() => void toggleUser(user)}
                        className={`rounded-lg px-3 py-2 text-xs font-semibold disabled:opacity-50 ${
                          user.isActive
                            ? "border border-red-200 text-red-700 hover:bg-red-50"
                            : "border border-emerald-200 text-emerald-700 hover:bg-emerald-50"
                        }`}
                      >
                        {savingId === user._id ? "Saving..." : user.isActive ? "Deactivate" : "Activate"}
                      </button>
                    </td>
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
