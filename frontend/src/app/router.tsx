
import { lazy, Suspense } from "react";
import {
  BrowserRouter,
  Navigate,
  Route,
  Routes,
} from "react-router-dom";

import { AppShell } from "../components/layout/AppShell";
import {
  BusinessRoleRoute,
  ProtectedRoute,
  SuperAdminRoute,
} from "../features/auth/ProtectedRoute";
import { PlatformUsagePage } from "../features/platform/PlatformUsagePage";
// Lazy-loaded pages
const LoginPage = lazy(() =>
  import("../features/auth/LoginPage").then((module) => ({
    default: module.LoginPage,
  }))
);

const RegisterPage = lazy(() =>
  import("../features/auth/RegisterPage").then((module) => ({
    default: module.RegisterPage,
  }))
);

// Product pages
const ProductCreatePage = lazy(() =>
  import("../features/products/ProductFormPage").then((module) => ({
    default: module.ProductCreatePage,
  }))
);

const ProductListPage = lazy(() =>
  import("../features/products/ProductManagementPage").then((module) => ({
    default: module.ProductListPage,
  }))
);

const ProductImportPage = lazy(() =>
  import("../features/products/ProductImportPage").then((module) => ({
    default: module.ProductImportPage,
  }))
);

const CategoryManagementPage = lazy(() =>
  import("../features/categories/CategoryManagementPage").then((module) => ({
    default: module.CategoryManagementPage,
  }))
);

const ProductDetailsPage = lazy(() =>
  import("../features/products/ProductDetailsPage").then((module) => ({
    default: module.ProductDetailsPage,
  }))
);

// Customer and subscription pages
const CustomerManagementPage = lazy(() =>
  import("../features/customers/CustomerManagementPage").then((module) => ({
    default: module.CustomerManagementPage,
  }))
);

const SubscriptionBillingPage = lazy(() =>
  import("../features/subscription/SubscriptionBillingPage").then((module) => ({
    default: module.SubscriptionBillingPage,
  }))
);

// Settings pages
const TaxInvoiceSettingsPage = lazy(() =>
  import("../features/settings/TaxInvoiceSettingsPage").then((module) => ({
    default: module.TaxInvoiceSettingsPage,
  }))
);

const NotificationPreferencesPage = lazy(() =>
  import("../features/notifications/NotificationPreferencesPage").then(
    (module) => ({
      default: module.NotificationPreferencesPage,
    })
  )
);

// Warehouse and supplier pages
const WarehouseManagementPage = lazy(() =>
  import("../features/warehouses/WarehouseManagementPage").then((module) => ({
    default: module.WarehouseManagementPage,
  }))
);

const SupplierManagementPage = lazy(() =>
  import("../features/suppliers/SupplierManagementPage").then((module) => ({
    default: module.SupplierManagementPage,
  }))
);

const WarehouseInventoryPage = lazy(() =>
  import("../features/inventory/WarehouseInventoryPage").then((module) => ({
    default: module.WarehouseInventoryPage,
  }))
);

const StockAlertsPage = lazy(() =>
  import("../features/inventory/StockAlertsPage").then((module) => ({
    default: module.StockAlertsPage,
  }))
);

// Business workspace pages
const BusinessDashboardPage = lazy(() =>
  import("../features/dashboard/BusinessDashboardPage").then((module) => ({
    default: module.BusinessDashboardPage,
  }))
);

const BusinessSetupPage = lazy(() =>
  import("../features/workspace/BusinessSetupPage").then((module) => ({
    default: module.BusinessSetupPage,
  }))
);

const WorkspaceSelectionPage = lazy(() =>
  import("../features/workspace/WorkspaceSelectionPage").then((module) => ({
    default: module.WorkspaceSelectionPage,
  }))
);

// Operations pages
const PurchaseManagementPage = lazy(() =>
  import("../features/purchases/PurchaseManagementPage").then((module) => ({
    default: module.PurchaseManagementPage,
  }))
);

const SalesManagementPage = lazy(() =>
  import("../features/sales/SalesManagementPage").then((module) => ({
    default: module.SalesManagementPage,
  }))
);

const InvoiceManagementPage = lazy(() =>
  import("../features/invoices/InvoiceManagementPage").then((module) => ({
    default: module.InvoiceManagementPage,
  }))
);

// Notifications and audit
const NotificationsPage = lazy(() =>
  import("../features/notifications/NotificationsPage").then((module) => ({
    default: module.NotificationsPage,
  }))
);

const AuditLogsPage = lazy(() =>
  import("../features/audit/AuditLogsPage").then((module) => ({
    default: module.AuditLogsPage,
  }))
);

// Analytics and forecasting
const AnalyticsPage = lazy(() =>
  import("../features/analytics/AnalyticsPage").then((module) => ({
    default: module.AnalyticsPage,
  }))
);

const ReportsPage = lazy(() =>
  import("../features/analytics/ReportsPage").then((module) => ({
    default: module.ReportsPage,
  }))
);

const EmployeeManagementPage = lazy(() =>
  import("../features/employees/EmployeeManagementPage").then((module) => ({
    default: module.EmployeeManagementPage,
  }))
);

const ForecastingPage = lazy(() =>
  import("../features/forecasting/ForecastingPage").then((module) => ({
    default: module.ForecastingPage,
  }))
);
// Platform administration pages
const PlatformDashboardPage = lazy(() =>
  import("../features/platform/PlatformDashboardPage").then((module) => ({
    default: module.PlatformDashboardPage,
  }))
);

const BusinessAccountsPage = lazy(() =>
  import("../features/platform/BusinessAccountsPage").then((module) => ({
    default: module.BusinessAccountsPage,
  }))
);
const SubscriptionsPage = lazy(() =>
  import("../features/platform/SubscriptionsPage").then((module) => ({
    default: module.SubscriptionsPage,
  }))
);
// Business placeholder
function BusinessPlaceholder() {
  return (
    <AppShell
      mode="business"
      title="Dashboard"
      description="Business workspace"
    >
      <div className="rounded-xl border border-stock-border bg-stock-white p-6 text-sm text-stock-secondary-text">
        Application content area
      </div>
    </AppShell>
  );
}

// Platform placeholder for modules not implemented yet
function PlatformModulePlaceholder({
  title,
}: {
  title: string;
}) {
  return (
    <AppShell
      mode="platform"
      title={title}
      description="Manage and monitor your StockPilot platform."
    >
      <div className="rounded-2xl border border-stock-border bg-stock-white p-8">
        <h2 className="text-lg font-semibold text-stock-deep-navy">
          {title}
        </h2>

        <p className="mt-2 text-sm text-stock-secondary-text">
          This module is coming soon. Your Super Admin workspace is active.
        </p>
      </div>
    </AppShell>
  );
}

const AdminDashboardPage = lazy(() =>
  import("../modules/admin/pages/AdminDashboardPage").then((module) => ({
    default: module.AdminDashboardPage,
  }))
);
const BusinessManagementPage = lazy(() =>
  import("../modules/admin/pages/BusinessManagementPage").then((module) => ({
    default: module.BusinessManagementPage,
  }))
);
const UserManagementPage = lazy(() =>
  import("../modules/admin/pages/UserManagementPage").then((module) => ({
    default: module.UserManagementPage,
  }))
);
const SubscriptionManagementPage = lazy(() =>
  import("../modules/admin/pages/BillingManagementPages").then((module) => ({
    default: module.SubscriptionManagementPage,
  }))
);
const PaymentManagementPage = lazy(() =>
  import("../modules/admin/pages/BillingManagementPages").then((module) => ({
    default: module.PaymentManagementPage,
  }))
);
const AdminAnalyticsPage = lazy(() =>
  import("../modules/admin/pages/AdminAnalyticsPage").then((module) => ({
    default: module.AdminAnalyticsPage,
  }))
);
const AdminSettingsPage = lazy(() =>
  import("../modules/admin/pages/AdminSettingsPage").then((module) => ({
    default: module.AdminSettingsPage,
  }))
);
const PasswordChangePage = lazy(() =>
  import("../modules/admin/pages/PasswordChangePage").then((module) => ({
    default: module.PasswordChangePage,
  }))
);

// Loading fallback
function PageLoader() {
  return (
    <div className="flex min-h-[60vh] items-center justify-center">
      <div className="text-sm text-stock-secondary-text">
        Loading StockPilot...
      </div>
    </div>
  );
}

export function AppRouter() {
  return (
    <BrowserRouter>
      <Suspense fallback={<PageLoader />}>
        <Routes>
          {/* Public routes */}
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />

          {/* Authenticated business workspace */}
          <Route element={<ProtectedRoute />}>
            <Route element={<BusinessRoleRoute />}>
              <Route path="/" element={<BusinessDashboardPage />} />
              <Route path="/workspaces" element={<WorkspaceSelectionPage />} />
              <Route path="/workspace" element={<Navigate to="/workspaces" replace />} />
              <Route path="/business/setup" element={<BusinessSetupPage />} />

              {/* Products */}
              <Route path="/products" element={<ProductListPage />} />
              <Route path="/products/new" element={<ProductCreatePage />} />
              <Route path="/products/import" element={<ProductImportPage />} />

              <Route
                path="/products/:productId/edit"
                element={<ProductCreatePage />}
              />
              <Route
                path="/products/:productId"
                element={<ProductDetailsPage />}
              />
              <Route
                path="/products/*"
                element={<Navigate to="/products" replace />}
              />
              {/* Inventory */}
              <Route path="/categories/*" element={<CategoryManagementPage />} />
              <Route path="/warehouses/*" element={<WarehouseManagementPage />} />
            <Route path="/inventory/alerts" element={<StockAlertsPage />} />
            <Route path="/inventory/*" element={<WarehouseInventoryPage />} />

            {/* Operations */}
            <Route path="/suppliers/*" element={<SupplierManagementPage />} />
            <Route path="/purchases/*" element={<PurchaseManagementPage />} />
            <Route path="/customers/*" element={<CustomerManagementPage />} />
            <Route path="/sales/*" element={<SalesManagementPage />} />
            <Route path="/invoices/*" element={<InvoiceManagementPage />} />

            {/* Analytics */}
            <Route path="/analytics/*" element={<AnalyticsPage />} />
            <Route path="/reports/*" element={<ReportsPage />} />
            <Route path="/forecasting/*" element={<ForecastingPage />} />
            <Route path="/employees/*" element={<EmployeeManagementPage />} />

            {/* Settings */}
            <Route
              path="/settings/notifications"
              element={<NotificationPreferencesPage />}
            />

            <Route
              path="/settings/tax-invoice"
              element={<TaxInvoiceSettingsPage />}
            />

            <Route
              path="/subscription/*"
              element={<SubscriptionBillingPage />}
            />

            {/* Notifications and audit */}
            <Route path="/notifications/*" element={<NotificationsPage />} />
            <Route path="/audit-logs/*" element={<AuditLogsPage />} />
            </Route>
            <Route element={<SuperAdminRoute />}>
              <Route path="/admin" element={<Navigate to="/admin/dashboard" replace />} />
              <Route path="/admin/dashboard" element={<AdminDashboardPage />} />
              <Route path="/admin/businesses" element={<BusinessManagementPage />} />
              <Route path="/admin/users" element={<UserManagementPage />} />
              <Route path="/admin/subscriptions" element={<SubscriptionManagementPage />} />
              <Route path="/admin/payments" element={<PaymentManagementPage />} />
              <Route path="/admin/analytics" element={<AdminAnalyticsPage />} />
              <Route path="/admin/settings" element={<AdminSettingsPage />} />
              <Route path="/admin/change-password" element={<PasswordChangePage />} />
            </Route>
          </Route>

          {/* Super Admin workspace */}
          <Route element={<ProtectedRoute allowedRoles={["SUPER_ADMIN"]} />}>
            <Route path="/platform" element={<PlatformDashboardPage />} />

            <Route
              path="/platform/businesses"
              element={<BusinessAccountsPage />}
            />

<Route
  path="/platform/subscriptions"
  element={<SubscriptionsPage />}
/><Route
  path="/platform/usage"
  element={<PlatformUsagePage />}
/>

            <Route
              path="/platform/support"
              element={<PlatformModulePlaceholder title="Support Requests" />}
            />

            <Route
              path="/platform/configuration"
              element={
                <PlatformModulePlaceholder title="System Configuration" />
              }
            />

            <Route
              path="/platform/analytics"
              element={<PlatformModulePlaceholder title="Platform Analytics" />}
            />
          </Route>

          {/* Unknown routes */}
          <Route path="*" element={<Navigate to="/login" replace />} />
        </Routes>
      </Suspense>
    </BrowserRouter>
  );
}
