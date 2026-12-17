
import { Router } from "express";

import {
  authenticateUser,
  requireBusinessAccess,
} from "../../middleware/auth.middleware";

import {
  createSupportRequest,
  getBusinessSupportRequests,
  getBusinessSupportRequest,
  replyToBusinessSupportRequest,
} from "./supportRequest.controller";

const router = Router();

router.use(authenticateUser);

// All routes require an active business membership.
router.use(requireBusinessAccess());

router.post("/", createSupportRequest);

router.get("/", getBusinessSupportRequests);

router.get("/:ticketId", getBusinessSupportRequest);

router.post("/:ticketId/reply", replyToBusinessSupportRequest);

export default router;
