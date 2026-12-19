import { Response } from "express";
import mongoose from "mongoose";
import StockAlert, {
  StockAlertCondition,
  StockAlertStatus,
} from "../../models/StockAlert";
import Product from "../../models/Product";
import { AuthenticatedRequest } from "../../middleware/auth.middleware";
import { escapeRegex, parsePagination } from "../../utils/resourceQuery";
import { syncStockAlert } from "../../services/stockAlert.service";

const conditions: StockAlertCondition[] = ["LOW_STOCK", "OUT_OF_STOCK"];
const statuses: StockAlertStatus[] = ["ACTIVE", "RESOLVED"];
const ALERT_SYNC_CONCURRENCY = 10;

type CandidateProduct = {
  _id: mongoose.Types.ObjectId;
  businessId: mongoose.Types.ObjectId;
  productName: string;
  sku: string;
  currentStock: number;
  minimumStockThreshold: number;
};

/**
 * Mirrors the state checks in syncStockAlert so products whose stored alerts
 * already match their stock level are skipped (syncStockAlert would be a
 * no-op for them). Everything else is still synced through syncStockAlert.
 */
const filterProductsNeedingAlertSync = async (
  businessId: string | mongoose.Types.ObjectId,
  products: CandidateProduct[]
): Promise<CandidateProduct[]> => {
  if (!products.length) return [];
  const existingAlerts = await StockAlert.find({
    businessId,
    productId: { $in: products.map((product) => product._id) },
  })
    .select("productId condition status currentStock minimumStockThreshold")
    .lean();
  const alertsByKey = new Map(
    existingAlerts.map((alert) => [
      `${alert.productId.toString()}:${alert.condition}`,
      alert,
    ])
  );

  return products.filter((product) => {
    const activeCondition: StockAlertCondition | null =
      product.currentStock === 0
        ? "OUT_OF_STOCK"
        : product.minimumStockThreshold > 0 &&
            product.currentStock <= product.minimumStockThreshold
          ? "LOW_STOCK"
          : null;

    return conditions.some((condition) => {
      const existing = alertsByKey.get(
        `${product._id.toString()}:${condition}`
      );
      const shouldBeActive = condition === activeCondition;
      if (!existing) return shouldBeActive;
      return (
        (existing.status === "ACTIVE") !== shouldBeActive ||
        existing.currentStock !== product.currentStock ||
        existing.minimumStockThreshold !== product.minimumStockThreshold
      );
    });
  });
};

export const listStockAlerts = async (
  req: AuthenticatedRequest,
  res: Response
): Promise<void> => {
  try {
    const businessId = req.businessMembership?.businessId;
    if (!businessId) {
      res.status(403).json({
        success: false,
        message: "You do not have access to this business.",
      });
      return;
    }

    const pagination = parsePagination(req.query.page, req.query.limit);
    if (!pagination) {
      res.status(400).json({
        success: false,
        message: "Invalid pagination values.",
      });
      return;
    }

    const { condition, status, search } = req.query;
    if (
      (condition !== undefined &&
        (typeof condition !== "string" ||
          !conditions.includes(condition as StockAlertCondition))) ||
      (status !== undefined &&
        (typeof status !== "string" ||
          !statuses.includes(status as StockAlertStatus))) ||
      (search !== undefined &&
        (typeof search !== "string" || search.length > 100))
    ) {
      res.status(400).json({
        success: false,
        message: "Invalid stock alert filters.",
      });
      return;
    }

    const filter: Record<string, unknown> = {
      businessId,
      status: status ?? "ACTIVE",
    };
    if (typeof condition === "string") filter.condition = condition;

    const productFilter: Record<string, unknown> = { businessId };
    if (typeof search === "string" && search.trim()) {
      const regex = new RegExp(escapeRegex(search.trim()), "i");
      productFilter.$or = [{ productName: regex }, { sku: regex }];
    }
    const candidateFilter = {
      $and: [
        productFilter,
        {
          $or: [
            { currentStock: 0 },
            {
              $expr: {
                $and: [
                  { $gt: ["$currentStock", 0] },
                  { $lte: ["$currentStock", "$minimumStockThreshold"] },
                ],
              },
            },
          ],
        },
      ],
    };
    const candidateProducts = await Product.find(candidateFilter)
      .select("businessId productName sku currentStock minimumStockThreshold")
      .lean();
    const productsToSync = await filterProductsNeedingAlertSync(
      businessId,
      candidateProducts
    );
    for (
      let index = 0;
      index < productsToSync.length;
      index += ALERT_SYNC_CONCURRENCY
    ) {
      await Promise.all(
        productsToSync
          .slice(index, index + ALERT_SYNC_CONCURRENCY)
          .map((product) => syncStockAlert(product))
      );
    }
    const productIds = await Product.find(productFilter).distinct("_id");
    filter.productId = { $in: productIds };

    const [alerts, total] = await Promise.all([
      StockAlert.find(filter)
        .populate({
          path: "productId",
          select: "productName sku currentStock minimumStockThreshold",
          match: { businessId },
        })
        .sort({ updatedAt: -1, _id: -1 })
        .skip(pagination.skip)
        .limit(pagination.limit)
        .lean(),
      StockAlert.countDocuments(filter),
    ]);

    res.status(200).json({
      success: true,
      alerts: alerts.filter((alert) => alert.productId !== null),
      pagination: {
        page: pagination.page,
        limit: pagination.limit,
        total,
        totalPages: Math.ceil(total / pagination.limit),
      },
    });
  } catch (error) {
    console.error("List Stock Alerts Error:", error);
    res.status(500).json({
      success: false,
      message: "Failed to retrieve stock alerts.",
    });
  }
};
