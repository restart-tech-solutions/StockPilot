import { useCallback, useEffect, useState } from "react";
import { AdminError, AdminLoading, AdminPageFrame } from "../AdminPageFrame";
import { fetchAdminBusinesses, type AdminBusiness } from "../adminApi";
import { apiRequest, StockPilotApiError } from "../../../services/api";

interface BusinessDetail {
  business: AdminBusiness;
  subscription: {
    plan: string;
    status: string;
    endDate?: string;
    billingCycle: string;
  } | null;
  metrics: {
    totalUsers: number;
    totalProducts: number;
    totalInventoryBalances: number;
    totalInventoryMovements: number;
    totalOrders: number;
    completedSalesRevenue: number;
  };
  users: Array<{
    role: string;
    userId: { name: string; email: string; isActive: boolean } | string;
  }>;
  recentOrders: Array<{
    _id: string;
    salesOrderNumber: string;
    customerName: string;
    totalAmount: number;
    status: string;
    createdAt: string;
  }>;
  products: Array<{
    _id: string;
    productName: string;
    sku: string;
    currentStock: number;
    sellingPrice: number;
    category?: { categoryName: string } | string;
  }>;
  inventoryBalances: Array<{
    _id: string;
    availableQuantity: number;
    reservedQuantity: number;
    productId: { productName: string; sku: string } | string;
    warehouseId: { warehouseName: string } | string;
  }>;
  recentInventoryMovements: Array<{
    _id: string;
    movementType: string;
    quantity: number;
    createdAt: string;
    productId: { productName: string; sku: string } | string;
  }>;
  salesRevenueDefinition: string;
}

function ownerLabel(business: AdminBusiness) {
  return typeof business.ownerId === "string"
    ? business.ownerId
    : business.ownerId
      ? `${business.ownerId.name} · ${business.ownerId.email}`
      : "Owner account deleted";
}

export function BusinessManagementPage() {
  const [businesses, setBusinesses] = useState<AdminBusiness[]>([]);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("ALL");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [detail, setDetail] = useState<BusinessDetail | null>(null);
  const [actionId, setActionId] = useState("");

  const loadBusinesses = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const response = await fetchAdminBusinesses(search, status);
      setBusinesses(response.businesses);
    } catch (requestError) {
      setError(
        requestError instanceof StockPilotApiError
          ? requestError.message
          : "Unable to load businesses."
      );
    } finally {
      setLoading(false);
    }
  }, [search, status]);

  useEffect(() => {
    void loadBusinesses();
  }, [loadBusinesses]);

  const openDetails = async (businessId: string) => {
    setError("");
    try {
      const response = await apiRequest<{ success: boolean } & BusinessDetail>(
        `/admin/businesses/${businessId}`
      );
      setDetail(response);
    } catch (requestError) {
      setError(
        requestError instanceof StockPilotApiError
          ? requestError.message
          : "Unable to load business details."
      );
    }
  };

  const changeStatus = async (business: AdminBusiness) => {
    const nextStatus =
      business.status === "SUSPENDED" ? "ACTIVE" : "SUSPENDED";
    const action = nextStatus === "SUSPENDED" ? "suspend" : "reactivate";
    if (!window.confirm(`${action[0].toUpperCase()}${action.slice(1)} ${business.businessName}?`)) {
      return;
    }

    setActionId(business._id);
    setError("");
    try {
      await apiRequest(`/admin/businesses/${business._id}/status`, {
        method: "PATCH",
        body: JSON.stringify({ status: nextStatus }),
      });
      await loadBusinesses();
      if (detail?.business._id === business._id) {
        await openDetails(business._id);
      }
    } catch (requestError) {
      setError(
        requestError instanceof StockPilotApiError
          ? requestError.message
          : "Unable to update business status."
      );
    } finally {
      setActionId("");
    }
  };

  return (
    <AdminPageFrame
      title="Business management"
      description="Search tenants, review owner and subscription information, and control business access."
    >
      <div className="space-y-5">
        <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 sm:flex-row">
          <input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search business, contact email, or owner"
            className="h-11 min-w-0 flex-1 rounded-xl border border-slate-200 px-3 text-sm outline-none focus:border-blue-500"
          />
          <select
            value={status}
            onChange={(event) => setStatus(event.target.value)}
            className="h-11 rounded-xl border border-slate-200 bg-white px-3 text-sm"
          >
            <option value="ALL">All statuses</option>
            <option value="ACTIVE">Active</option>
            <option value="INACTIVE">Inactive</option>
            <option value="SUSPENDED">Suspended</option>
          </select>
        </div>

        {error && <AdminError message={error} />}
        {loading && <AdminLoading />}
        {!loading && !error && businesses.length === 0 && (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-500">
            No businesses match these filters.
          </div>
        )}
        {!loading && businesses.length > 0 && (
          <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm">
            <table className="w-full min-w-[850px] text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-5 py-4">Business</th>
                  <th className="px-5 py-4">Owner</th>
                  <th className="px-5 py-4">Status</th>
                  <th className="px-5 py-4">Subscription</th>
                  <th className="px-5 py-4">Registered</th>
                  <th className="px-5 py-4">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {businesses.map((business) => (
                  <tr key={business._id}>
                    <td className="px-5 py-4">
                      <p className="font-semibold text-slate-800">{business.businessName}</p>
                      <p className="mt-1 text-xs text-slate-500">{business.category} · {business.location}</p>
                    </td>
                    <td className="max-w-64 px-5 py-4 text-slate-600">{ownerLabel(business)}</td>
                    <td className="px-5 py-4">
                      <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-700">
                        {business.status}
                      </span>
                    </td>
                    <td className="px-5 py-4">
                      {business.subscription
                        ? `${business.subscription.plan} · ${business.subscription.status}`
                        : "No subscription"}
                    </td>
                    <td className="px-5 py-4 text-slate-500">{new Date(business.createdAt).toLocaleDateString()}</td>
                    <td className="px-5 py-4">
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => void openDetails(business._id)}
                          className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                        >
                          Details
                        </button>
                        <button
                          type="button"
                          disabled={actionId === business._id}
                          onClick={() => void changeStatus(business)}
                          className="rounded-lg border border-amber-200 px-3 py-2 text-xs font-semibold text-amber-800 hover:bg-amber-50 disabled:opacity-50"
                        >
                          {actionId === business._id
                            ? "Saving..."
                            : business.status === "SUSPENDED"
                              ? "Reactivate"
                              : "Suspend"}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {detail && (
          <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/50 p-4">
            <section
              role="dialog"
              aria-modal="true"
              aria-labelledby="business-detail-title"
              className="max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl"
            >
              <div className="flex items-start justify-between gap-4">
                <div>
                  <h2 id="business-detail-title" className="text-xl font-semibold text-[#10213D]">
                    {detail.business.businessName}
                  </h2>
                  <p className="mt-1 text-sm text-slate-500">
                    Owner: {ownerLabel(detail.business)}
                  </p>
                </div>
                <button type="button" onClick={() => setDetail(null)} className="rounded-lg border px-3 py-2 text-sm">
                  Close
                </button>
              </div>
              <div className="mt-5 grid gap-3 sm:grid-cols-3">
                {Object.entries(detail.metrics).map(([label, value]) => (
                  <div key={label} className="rounded-xl bg-slate-50 p-4">
                    <p className="text-xs capitalize text-slate-500">{label.replace(/([A-Z])/g, " $1")}</p>
                    <p className="mt-2 text-lg font-semibold text-slate-800">{Number(value).toLocaleString()}</p>
                  </div>
                ))}
              </div>
              <div className="mt-5 rounded-xl border border-slate-200 p-4">
                <h3 className="font-semibold text-slate-800">Subscription</h3>
                <p className="mt-2 text-sm text-slate-600">
                  {detail.subscription
                    ? `${detail.subscription.plan} · ${detail.subscription.status} · ${detail.subscription.billingCycle}${detail.subscription.endDate ? ` · renews ${new Date(detail.subscription.endDate).toLocaleDateString()}` : ""}`
                    : "No subscription on file"}
                </p>
              </div>
              <p className="mt-4 text-xs leading-5 text-slate-500">{detail.salesRevenueDefinition}</p>
              <div className="mt-5">
                <h3 className="font-semibold text-slate-800">Products</h3>
                <div className="mt-2 divide-y divide-slate-100">
                  {detail.products.map((product) => (
                    <div key={product._id} className="flex justify-between gap-3 py-2 text-sm">
                      <span>{product.productName} · {product.sku}</span>
                      <span className="text-slate-500">{product.currentStock} in stock · {product.sellingPrice}</span>
                    </div>
                  ))}
                  {detail.products.length === 0 && <p className="py-3 text-sm text-slate-500">No products recorded.</p>}
                </div>
              </div>
              <div className="mt-5">
                <h3 className="font-semibold text-slate-800">Inventory by warehouse</h3>
                <div className="mt-2 divide-y divide-slate-100">
                  {detail.inventoryBalances.map((balance) => (
                    <div key={balance._id} className="flex justify-between gap-3 py-2 text-sm">
                      <span>
                        {typeof balance.productId === "string" ? balance.productId : balance.productId ? `${balance.productId.productName} · ${balance.productId.sku}` : "Deleted product"}
                        {" · "}
                        {typeof balance.warehouseId === "string" ? balance.warehouseId : balance.warehouseId?.warehouseName ?? "Deleted warehouse"}
                      </span>
                      <span className="text-slate-500">{balance.availableQuantity} available · {balance.reservedQuantity} reserved</span>
                    </div>
                  ))}
                  {detail.inventoryBalances.length === 0 && <p className="py-3 text-sm text-slate-500">No warehouse inventory balances recorded.</p>}
                </div>
              </div>
              <div className="mt-5">
                <h3 className="font-semibold text-slate-800">Recent transactions</h3>
                <div className="mt-2 divide-y divide-slate-100">
                  {detail.recentOrders.map((order) => (
                    <div key={order._id} className="flex justify-between gap-3 py-2 text-sm">
                      <span>{order.salesOrderNumber} · {order.customerName}</span>
                      <span className="text-slate-500">{order.status} · {order.totalAmount} · {new Date(order.createdAt).toLocaleDateString()}</span>
                    </div>
                  ))}
                  {detail.recentOrders.length === 0 && <p className="py-3 text-sm text-slate-500">No orders recorded.</p>}
                </div>
              </div>
              <div className="mt-5">
                <h3 className="font-semibold text-slate-800">Recent inventory movements</h3>
                <div className="mt-2 divide-y divide-slate-100">
                  {detail.recentInventoryMovements.map((movement) => (
                    <div key={movement._id} className="flex justify-between gap-3 py-2 text-sm">
                      <span>{typeof movement.productId === "string" ? movement.productId : movement.productId ? `${movement.productId.productName} · ${movement.productId.sku}` : "Deleted product"}</span>
                      <span className="text-slate-500">{movement.movementType} · {movement.quantity} · {new Date(movement.createdAt).toLocaleDateString()}</span>
                    </div>
                  ))}
                  {detail.recentInventoryMovements.length === 0 && <p className="py-3 text-sm text-slate-500">No inventory movements recorded.</p>}
                </div>
              </div>
              <div className="mt-5">
                <h3 className="font-semibold text-slate-800">Business users</h3>
                <div className="mt-2 divide-y divide-slate-100">
                  {detail.users.map((member, index) => (
                    <div key={`${member.role}-${index}`} className="flex justify-between gap-3 py-2 text-sm">
                      <span>
                        {typeof member.userId === "string"
                          ? member.userId
                          : member.userId ? `${member.userId.name} · ${member.userId.email}` : "Deleted user"}
                      </span>
                      <span className="text-slate-500">{member.role}</span>
                    </div>
                  ))}
                </div>
              </div>
            </section>
          </div>
        )}
      </div>
    </AdminPageFrame>
  );
}
