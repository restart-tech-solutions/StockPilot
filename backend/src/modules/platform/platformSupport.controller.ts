
import { Response } from "express";
import mongoose from "mongoose";

import { AuthenticatedRequest } from "../../middleware/auth.middleware";
import SupportTicket from "../../models/SupportTicket";
import Business from "../../models/Business";
import User from "../../models/User";

const VALID_STATUSES = [
  "OPEN",
  "IN_PROGRESS",
  "RESOLVED",
  "CLOSED",
] as const;

const VALID_PRIORITIES = [
  "LOW",
  "MEDIUM",
  "HIGH",
  "URGENT",
] as const;

// GET ALL PLATFORM SUPPORT REQUESTS
export const getPlatformSupportRequests = async (
  req: AuthenticatedRequest,
  res: Response
): Promise<void> => {
  try {
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(50, Math.max(1, Number(req.query.limit) || 10));
    const skip = (page - 1) * limit;

    const search =
      typeof req.query.search === "string"
        ? req.query.search.trim()
        : "";

    const status =
      typeof req.query.status === "string"
        ? req.query.status.toUpperCase()
        : "";

    const priority =
      typeof req.query.priority === "string"
        ? req.query.priority.toUpperCase()
        : "";

    if (
      status &&
      !VALID_STATUSES.includes(status as (typeof VALID_STATUSES)[number])
    ) {
      res.status(400).json({
        success: false,
        message: "Invalid ticket status.",
      });
      return;
    }

    if (
      priority &&
      !VALID_PRIORITIES.includes(
        priority as (typeof VALID_PRIORITIES)[number]
      )
    ) {
      res.status(400).json({
        success: false,
        message: "Invalid ticket priority.",
      });
      return;
    }

    const filter: Record<string, unknown> = {};

    if (status) filter.status = status;
    if (priority) filter.priority = priority;

    if (search) {
      const safeSearch = search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const regex = new RegExp(safeSearch, "i");

      const [matchingBusinesses, matchingUsers] = await Promise.all([
        Business.find({
          businessName: regex,
        }).select("_id"),

        User.find({
          $or: [{ name: regex }, { email: regex }],
        }).select("_id"),
      ]);

      const matchingBusinessIds = matchingBusinesses.map(
        (business) => business._id
      );

      const matchingUserIds = matchingUsers.map((user) => user._id);

      filter.$or = [
        { ticketNumber: regex },
        { subject: regex },
        { description: regex },
        { businessId: { $in: matchingBusinessIds } },
        { requesterId: { $in: matchingUserIds } },
      ];
    }

    const [total, tickets, openCount, inProgressCount, resolvedCount, closedCount] =
      await Promise.all([
        SupportTicket.countDocuments(filter),

        SupportTicket.find(filter)
          .sort({ createdAt: -1 })
          .skip(skip)
          .limit(limit)
          .populate("businessId", "businessName contactDetails")
          .populate("requesterId", "name email")
          .populate("assignedTo", "name email")
          .lean(),

        SupportTicket.countDocuments({ status: "OPEN" }),
        SupportTicket.countDocuments({ status: "IN_PROGRESS" }),
        SupportTicket.countDocuments({ status: "RESOLVED" }),
        SupportTicket.countDocuments({ status: "CLOSED" }),
      ]);

    res.status(200).json({
      success: true,
      tickets,
      stats: {
        total,
        open: openCount,
        inProgress: inProgressCount,
        resolved: resolvedCount,
        closed: closedCount,
      },
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    });
  } catch (error) {
    console.error("Platform Support Requests Error:", error);

    res.status(500).json({
      success: false,
      message: "Failed to load platform support requests.",
    });
  }
};

// GET SUPPORT TICKET DETAILS
export const getPlatformSupportRequest = async (
  req: AuthenticatedRequest,
  res: Response
): Promise<void> => {
  try {
    const ticketId = String(req.params.ticketId ?? "");

    if (!mongoose.Types.ObjectId.isValid(ticketId)) {
      res.status(400).json({
        success: false,
        message: "Invalid ticket ID.",
      });
      return;
    }

    const ticket = await SupportTicket.findById(ticketId)
      .populate("businessId", "businessName contactDetails category location")
      .populate("requesterId", "name email role")
      .populate("assignedTo", "name email")
      .populate("messages.senderId", "name email role")
      .lean();

    if (!ticket) {
      res.status(404).json({
        success: false,
        message: "Support ticket not found.",
      });
      return;
    }

    res.status(200).json({
      success: true,
      ticket,
    });
  } catch (error) {
    console.error("Platform Support Ticket Details Error:", error);

    res.status(500).json({
      success: false,
      message: "Failed to load support ticket.",
    });
  }
};

// SUPER ADMIN REPLY TO SUPPORT TICKET
export const replyToPlatformSupportRequest = async (
  req: AuthenticatedRequest,
  res: Response
): Promise<void> => {
  try {
    const adminId = req.user?.userId;
    const ticketId = String(req.params.ticketId ?? "");
    const { message } = req.body;

    if (!adminId) {
      res.status(401).json({
        success: false,
        message: "Authentication required.",
      });
      return;
    }

    if (!mongoose.Types.ObjectId.isValid(ticketId)) {
      res.status(400).json({
        success: false,
        message: "Invalid ticket ID.",
      });
      return;
    }

    if (
      typeof message !== "string" ||
      !message.trim() ||
      message.trim().length > 5000
    ) {
      res.status(400).json({
        success: false,
        message: "A valid reply of up to 5000 characters is required.",
      });
      return;
    }

    const ticket = await SupportTicket.findById(ticketId);

    if (!ticket) {
      res.status(404).json({
        success: false,
        message: "Support ticket not found.",
      });
      return;
    }

    if (ticket.status === "CLOSED") {
      res.status(400).json({
        success: false,
        message: "This ticket is closed and cannot receive replies.",
      });
      return;
    }

    ticket.messages.push({
      senderId: new mongoose.Types.ObjectId(adminId),
      senderRole: "SUPER_ADMIN",
      message: message.trim(),
      createdAt: new Date(),
    });

    await ticket.save();

    res.status(200).json({
      success: true,
      message: "Admin reply added successfully.",
      ticket,
    });
  } catch (error) {
    console.error("Platform Support Reply Error:", error);

    res.status(500).json({
      success: false,
      message: "Failed to add admin reply.",
    });
  }
};

// UPDATE SUPPORT TICKET STATUS AND PRIORITY
export const updatePlatformSupportRequest = async (
  req: AuthenticatedRequest,
  res: Response
): Promise<void> => {
  try {
    const ticketId = String(req.params.ticketId ?? "");
    const { status, priority } = req.body;

    if (!mongoose.Types.ObjectId.isValid(ticketId)) {
      res.status(400).json({
        success: false,
        message: "Invalid ticket ID.",
      });
      return;
    }

    if (status === undefined && priority === undefined) {
      res.status(400).json({
        success: false,
        message: "Provide a status or priority to update.",
      });
      return;
    }

    if (
      status !== undefined &&
      !VALID_STATUSES.includes(status)
    ) {
      res.status(400).json({
        success: false,
        message: "Invalid ticket status.",
      });
      return;
    }

    if (
      priority !== undefined &&
      !VALID_PRIORITIES.includes(priority)
    ) {
      res.status(400).json({
        success: false,
        message: "Invalid ticket priority.",
      });
      return;
    }

    const ticket = await SupportTicket.findById(ticketId);

    if (!ticket) {
      res.status(404).json({
        success: false,
        message: "Support ticket not found.",
      });
      return;
    }

    if (status !== undefined) {
      ticket.status = status;

      if (status === "RESOLVED") {
        ticket.resolvedAt = new Date();
        ticket.closedAt = undefined;
      } else if (status === "CLOSED") {
        ticket.closedAt = new Date();
      } else {
        ticket.resolvedAt = undefined;
        ticket.closedAt = undefined;
      }
    }

    if (priority !== undefined) {
      ticket.priority = priority;
    }

    await ticket.save();

    res.status(200).json({
      success: true,
      message: "Support ticket updated successfully.",
      ticket,
    });
  } catch (error) {
    console.error("Update Platform Support Ticket Error:", error);

    res.status(500).json({
      success: false,
      message: "Failed to update support ticket.",
    });
  }
};
