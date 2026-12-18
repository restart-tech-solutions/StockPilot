import { Router } from "express";
import {
  authenticateUser,
  authorizeSuperAdmin,
} from "../../middleware/auth.middleware";
import {
  getAdminAnalytics,
  getAdminBusiness,
  getAdminOverview,
  getAdminSettings,
  getAdminSubscriptionHistory,
  listAdminActivities,
  listAdminBusinesses,
  listAdminPayments,
  listAdminSubscriptions,
  listAdminUsers,
  updateAdminBusinessStatus,
  updateAdminSettings,
  updateAdminSubscription,
  updateAdminUserStatus,
} from "./admin.controller";

const router = Router();

router.use(authenticateUser, authorizeSuperAdmin);

router.get("/overview", getAdminOverview);
router.get("/businesses", listAdminBusinesses);
router.get("/businesses/:businessId", getAdminBusiness);
router.patch("/businesses/:businessId/status", updateAdminBusinessStatus);
router.get("/users", listAdminUsers);
router.patch("/users/:userId/status", updateAdminUserStatus);
router.get("/subscriptions", listAdminSubscriptions);
router.get("/subscriptions/:businessId/history", getAdminSubscriptionHistory);
router.patch("/subscriptions/:businessId", updateAdminSubscription);
router.get("/payments", listAdminPayments);
router.get("/analytics", getAdminAnalytics);
router.get("/settings", getAdminSettings);
router.patch("/settings", updateAdminSettings);
router.get("/activities", listAdminActivities);

export default router;
