
import { Router } from "express";
import {
  authenticateUser,
  authorizeSuperAdmin,
} from "../../middleware/auth.middleware";

import {
  getPlatformOverview,
  getPlatformBusinesses,
  getPlatformSubscriptions,
  getPlatformUsage,
} from "./platform.controller";
import {
  getPlatformSupportRequests,
  getPlatformSupportRequest,
  replyToPlatformSupportRequest,
  updatePlatformSupportRequest,
} from "./platformSupport.controller";
const router = Router();

router.use(authenticateUser);
router.use(authorizeSuperAdmin);

router.get("/overview", getPlatformOverview);
router.get("/businesses", getPlatformBusinesses);
router.get("/subscriptions", getPlatformSubscriptions);
router.get("/usage", getPlatformUsage);
router.get("/support-requests", getPlatformSupportRequests);

router.get("/support-requests/:ticketId", getPlatformSupportRequest);

router.post(
  "/support-requests/:ticketId/reply",
  replyToPlatformSupportRequest
);

router.patch(
  "/support-requests/:ticketId",
  updatePlatformSupportRequest
);
export default router;
