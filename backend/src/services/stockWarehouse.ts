import mongoose from "mongoose";
import Warehouse from "../models/Warehouse";

export class StockWarehouseError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "StockWarehouseError";
  }
}

/**
 * Picks the warehouse that a stock change outside sales/purchases/transfers
 * (manual movements, Excel opening stock) is booked against, so that
 * Product.currentStock and InventoryBalance stay in step.
 *
 * - A requested warehouse must belong to the business.
 * - Without one, the business's oldest warehouse is the default.
 * - Returns null only when the business has no warehouse at all.
 */
export async function resolveStockWarehouse(
  businessId: mongoose.Types.ObjectId | string,
  requestedWarehouseId: unknown,
  session?: mongoose.ClientSession
): Promise<mongoose.Types.ObjectId | null> {
  if (
    requestedWarehouseId !== undefined &&
    requestedWarehouseId !== null &&
    requestedWarehouseId !== ""
  ) {
    if (
      typeof requestedWarehouseId !== "string" ||
      !mongoose.Types.ObjectId.isValid(requestedWarehouseId)
    ) {
      throw new StockWarehouseError("Invalid warehouse ID.");
    }

    const warehouse = await Warehouse.findOne({
      _id: requestedWarehouseId,
      businessId,
    })
      .select("_id")
      .session(session ?? null)
      .lean();

    if (!warehouse) {
      throw new StockWarehouseError("Warehouse not found in this business.");
    }

    return warehouse._id as mongoose.Types.ObjectId;
  }

  const defaultWarehouse = await Warehouse.findOne({ businessId })
    .sort({ createdAt: 1, _id: 1 })
    .select("_id")
    .session(session ?? null)
    .lean();

  return (defaultWarehouse?._id as mongoose.Types.ObjectId | undefined) ?? null;
}
