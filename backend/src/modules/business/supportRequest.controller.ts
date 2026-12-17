
import { Response } from "express";
import mongoose from "mongoose";

import { AuthenticatedRequest } from "../../middleware/auth.middleware";
import SupportTicket from "../../models/SupportTicket";

// Generate unique ticket number
const generateTicketNumber = (): string => {
  const timestamp = Date.now().toString().slice(-10);
  const random = Math.floor(1000 + Math.random() * 9000);

  return `SP-${timestamp}-${random}`;
};

// CREATE SUPPORT TICKET
export const createSupportRequest = async (
  req: AuthenticatedRequest,
  res: Response
): Promise<void> => {
  try {
    const businessId = req.businessMembership?.businessId;
    const userId = req.user?.userId;

    if (!businessId || !userId) {
      res.status(403).json({
        success: false,
        message: "Business access is required.",
      });
      return;
    }

    const { subject, description, category, priority } = req.body;

    if (
      typeof subject !== "string" ||
      !subject.trim() ||
      typeof description !== "string" ||
      !description.trim()
    ) {
      res.status(400).json({
        success: false,
        message: "Subject and description are required.",
      });
      return;
    }

    const validCategories = [
      "GENERAL",
      "TECHNICAL",
      "BILLING",
      "ACCOUNT",
      "FEATURE_REQUEST",
      "OTHER",
    ];

    const validPriorities = ["LOW", "MEDIUM", "HIGH", "URGENT"];

    const selectedCategory = category || "GENERAL";
    const selectedPriority = priority || "MEDIUM";

    if (!validCategories.includes(selectedCategory)) {
      res.status(400).json({
        success: false,
        message: "Invalid support category.",
      });
      return;
    }

    if (!validPriorities.includes(selectedPriority)) {
      res.status(400).json({
        success: false,
        message: "Invalid support priority.",
      });
      return;
    }

    if (
      subject.trim().length > 200 ||
      description.trim().length > 5000
    ) {
      res.status(400).json({
        success: false,
        message: "Subject or description exceeds the allowed length.",
      });
      return;
    }

    const ticket = await SupportTicket.create({
      ticketNumber: generateTicketNumber(),
      businessId,
      requesterId: userId,
      subject: subject.trim(),
      description: description.trim(),
      category: selectedCategory,
      priority: selectedPriority,
      status: "OPEN",
      messages: [
        {
          senderId: userId,
          senderRole: "BUSINESS_USER",
          message: description.trim(),
        },
      ],
    });

    res.status(201).json({
      success: true,
      message: "Support request created successfully.",
      ticket,
    });
  } catch (error) {
    console.error("Create Support Request Error:", error);

    res.status(500).json({
      success: false,
      message: "Failed to create support request.",
    });
  }
};

// LIST BUSINESS SUPPORT TICKETS
export const getBusinessSupportRequests = async (
  req: AuthenticatedRequest,
  res: Response
): Promise<void> => {
  try {
    const businessId = req.businessMembership?.businessId;

    if (!businessId) {
      res.status(403).json({
        success: false,
        message: "Business access is required.",
      });
      return;
    }

    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(50, Math.max(1, Number(req.query.limit) || 10));
    const skip = (page - 1) * limit;

    const filter: Record<string, unknown> = { businessId };

    if (typeof req.query.status === "string") {
      const status = req.query.status.toUpperCase();

      const validStatuses = [
        "OPEN",
        "IN_PROGRESS",
        "RESOLVED",
        "CLOSED",
      ];

      if (!validStatuses.includes(status)) {
        res.status(400).json({
          success: false,
          message: "Invalid ticket status.",
        });
        return;
      }

      filter.status = status;
    }

    const [total, tickets] = await Promise.all([
      SupportTicket.countDocuments(filter),
      SupportTicket.find(filter)
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .populate("requesterId", "name email")
        .populate("assignedTo", "name email")
        .lean(),
    ]);

    res.status(200).json({
      success: true,
      tickets,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    });
  } catch (error) {
    console.error("Business Support Requests Error:", error);

    res.status(500).json({
      success: false,
      message: "Failed to load support requests.",
    });
  }
};

// GET BUSINESS SUPPORT TICKET DETAILS
export const getBusinessSupportRequest = async (
  req: AuthenticatedRequest,
  res: Response
): Promise<void> => {
  try {
    const businessId = req.businessMembership?.businessId;
    const ticketId = String(req.params.ticketId ?? "");

    if (!businessId) {
      res.status(403).json({
        success: false,
        message: "Business access is required.",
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

    const ticket = await SupportTicket.findOne({
      _id: ticketId,
      businessId,
    })
      .populate("requesterId", "name email")
      .populate("messages.senderId", "name email role")
      .populate("assignedTo", "name email")
      .lean();

    if (!ticket) {
      res.status(404).json({
        success: false,
        message: "Support request not found.",
      });
      return;
    }

    res.status(200).json({
      success: true,
      ticket,
    });
  } catch (error) {
    console.error("Get Business Support Request Error:", error);

    res.status(500).json({
      success: false,
      message: "Failed to load support request.",
    });
  }
};

// BUSINESS REPLY TO SUPPORT TICKET
export const replyToBusinessSupportRequest = async (
  req: AuthenticatedRequest,
  res: Response
): Promise<void> => {
  try {
    const businessId = req.businessMembership?.businessId;
    const userId = req.user?.userId;
    const ticketId = String(req.params.ticketId ?? "");
    const { message } = req.body;

    if (!businessId || !userId) {
      res.status(403).json({
        success: false,
        message: "Business access is required.",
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

    const ticket = await SupportTicket.findOne({
      _id: ticketId,
      businessId,
    });

    if (!ticket) {
      res.status(404).json({
        success: false,
        message: "Support request not found.",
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
      senderId: new mongoose.Types.ObjectId(userId),
      senderRole: "BUSINESS_USER",
      message: message.trim(),
      createdAt: new Date(),
    });

    if (ticket.status === "RESOLVED") {
      ticket.status = "OPEN";
      ticket.resolvedAt = undefined;
    }

    await ticket.save();

    res.status(200).json({
      success: true,
      message: "Reply added successfully.",
      ticket,
    });
  } catch (error) {
    console.error("Business Support Reply Error:", error);

    res.status(500).json({
      success: false,
      message: "Failed to add reply.",
    });
  }
};
