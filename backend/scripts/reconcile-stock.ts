/**
 * Compares each product's total stock (Product.currentStock) with the sum of
 * its warehouse balances (InventoryBalance.availableQuantity).
 *
 * Read-only by default:
 *   npx ts-node scripts/reconcile-stock.ts
 *   npx ts-node scripts/reconcile-stock.ts --business <businessId>
 *
 * Apply the safe fixes it proposes:
 *   npx ts-node scripts/reconcile-stock.ts --fix
 *
 * Fix rules (product total is treated as the truth, since the old bug only
 * ever changed the product total without the warehouse):
 *   - Warehouses hold LESS than the product total: the missing quantity is
 *     added to the business's oldest (default) warehouse.
 *   - Warehouses hold MORE than the product total: the extra is removed only
 *     when a single warehouse holds this product's stock and has enough;
 *     otherwise the product is listed for manual review.
 *   - Business without any warehouse: reported, never changed.
 * Every fix is one transaction that re-checks the numbers first, and writes a
 * STOCK_ADJUSTMENT movement (referenceType "stock-reconciliation").
 */
import dotenv from "dotenv";
dotenv.config();

import mongoose from "mongoose";
import Business from "../src/models/Business";
import InventoryBalance from "../src/models/InventoryBalance";
import InventoryMovement from "../src/models/InventoryMovement";
import Product from "../src/models/Product";
import Warehouse from "../src/models/Warehouse";

type Action =
  | { kind: "ADD_TO_DEFAULT"; warehouseId: mongoose.Types.ObjectId; quantity: number }
  | { kind: "REMOVE_FROM_SINGLE"; warehouseId: mongoose.Types.ObjectId; quantity: number }
  | { kind: "MANUAL_REVIEW"; reason: string }
  | { kind: "NO_WAREHOUSE" };

interface Mismatch {
  businessId: mongoose.Types.ObjectId;
  businessName: string;
  ownerId: mongoose.Types.ObjectId;
  productId: mongoose.Types.ObjectId;
  productName: string;
  sku: string;
  productStock: number;
  warehouseTotal: number;
  balances: Array<{ warehouseId: mongoose.Types.ObjectId; quantity: number }>;
  action: Action;
}

const args = process.argv.slice(2);
const applyFixes = args.includes("--fix");
const businessArgIndex = args.indexOf("--business");
const businessFilter =
  businessArgIndex >= 0 ? args[businessArgIndex + 1] : undefined;

const describeAction = (action: Action, warehouseNames: Map<string, string>) => {
  switch (action.kind) {
    case "ADD_TO_DEFAULT":
      return `add ${action.quantity} to "${warehouseNames.get(action.warehouseId.toString())}"`;
    case "REMOVE_FROM_SINGLE":
      return `remove ${action.quantity} from "${warehouseNames.get(action.warehouseId.toString())}"`;
    case "MANUAL_REVIEW":
      return `MANUAL REVIEW: ${action.reason}`;
    case "NO_WAREHOUSE":
      return "no warehouse in this business (create one first)";
  }
};

async function findMismatches(warehouseNames: Map<string, string>) {
  if (businessFilter && !mongoose.Types.ObjectId.isValid(businessFilter)) {
    throw new Error("--business must be a valid business ID.");
  }

  const businesses = await Business.find(
    businessFilter ? { _id: businessFilter } : {}
  )
    .select("businessName ownerId")
    .lean();

  const mismatches: Mismatch[] = [];
  let productsChecked = 0;

  for (const business of businesses) {
    const warehouses = await Warehouse.find({ businessId: business._id })
      .sort({ createdAt: 1, _id: 1 })
      .select("warehouseName")
      .lean();
    for (const warehouse of warehouses) {
      warehouseNames.set(warehouse._id.toString(), warehouse.warehouseName);
    }
    const defaultWarehouse = warehouses[0];

    const [products, balances] = await Promise.all([
      Product.find({ businessId: business._id })
        .select("productName sku currentStock")
        .lean(),
      InventoryBalance.find({ businessId: business._id })
        .select("productId warehouseId availableQuantity")
        .lean(),
    ]);

    const balancesByProduct = new Map<
      string,
      Array<{ warehouseId: mongoose.Types.ObjectId; quantity: number }>
    >();
    for (const balance of balances) {
      const key = balance.productId.toString();
      const list = balancesByProduct.get(key) ?? [];
      list.push({
        warehouseId: balance.warehouseId as mongoose.Types.ObjectId,
        quantity: balance.availableQuantity,
      });
      balancesByProduct.set(key, list);
    }

    for (const product of products) {
      productsChecked += 1;
      const productBalances = balancesByProduct.get(product._id.toString()) ?? [];
      const warehouseTotal = productBalances.reduce(
        (total, balance) => total + balance.quantity,
        0
      );
      const productStock = product.currentStock ?? 0;
      const difference = productStock - warehouseTotal;
      if (difference === 0) continue;

      let action: Action;
      if (!defaultWarehouse) {
        action = { kind: "NO_WAREHOUSE" };
      } else if (difference > 0) {
        action = {
          kind: "ADD_TO_DEFAULT",
          warehouseId: defaultWarehouse._id as mongoose.Types.ObjectId,
          quantity: difference,
        };
      } else {
        const stocked = productBalances.filter((balance) => balance.quantity > 0);
        const excess = -difference;
        action =
          stocked.length === 1 && stocked[0].quantity >= excess
            ? {
                kind: "REMOVE_FROM_SINGLE",
                warehouseId: stocked[0].warehouseId,
                quantity: excess,
              }
            : {
                kind: "MANUAL_REVIEW",
                reason: `warehouses hold ${excess} more than the product total, spread across ${stocked.length} warehouses`,
              };
      }

      mismatches.push({
        businessId: business._id as mongoose.Types.ObjectId,
        businessName: business.businessName,
        ownerId: business.ownerId as mongoose.Types.ObjectId,
        productId: product._id as mongoose.Types.ObjectId,
        productName: product.productName,
        sku: product.sku,
        productStock,
        warehouseTotal,
        balances: productBalances,
        action,
      });
    }
  }

  return { mismatches, productsChecked, businessCount: businesses.length };
}

async function applyFix(mismatch: Mismatch): Promise<string> {
  const { action } = mismatch;
  if (action.kind !== "ADD_TO_DEFAULT" && action.kind !== "REMOVE_FROM_SINGLE") {
    return "skipped";
  }

  const session = await mongoose.startSession();
  try {
    let outcome = "skipped (stock changed since the report; run again)";
    await session.withTransaction(async () => {
      // Re-check: the product total and warehouse total must be unchanged.
      const product = await Product.findOne({
        _id: mismatch.productId,
        businessId: mismatch.businessId,
        currentStock: mismatch.productStock,
      })
        .session(session)
        .lean();
      const balances = await InventoryBalance.find({
        businessId: mismatch.businessId,
        productId: mismatch.productId,
      })
        .session(session)
        .lean();
      const currentTotal = balances.reduce(
        (total, balance) => total + balance.availableQuantity,
        0
      );
      if (!product || currentTotal !== mismatch.warehouseTotal) return;

      const delta = action.kind === "ADD_TO_DEFAULT" ? action.quantity : -action.quantity;
      const before =
        balances.find(
          (balance) => balance.warehouseId.toString() === action.warehouseId.toString()
        )?.availableQuantity ?? 0;

      const updated = await InventoryBalance.findOneAndUpdate(
        {
          businessId: mismatch.businessId,
          productId: mismatch.productId,
          warehouseId: action.warehouseId,
          ...(delta < 0 ? { availableQuantity: { $gte: -delta } } : {}),
        },
        {
          $inc: { availableQuantity: delta },
          ...(delta > 0 ? { $setOnInsert: { reservedQuantity: 0 } } : {}),
        },
        { upsert: delta > 0, returnDocument: "after", runValidators: true, session }
      );
      if (!updated) return;

      await InventoryMovement.create(
        [
          {
            businessId: mismatch.businessId,
            productId: mismatch.productId,
            warehouseId: action.warehouseId,
            movementType: "STOCK_ADJUSTMENT",
            quantity: Math.abs(delta),
            previousStock: before,
            newStock: before + delta,
            referenceType: "stock-reconciliation",
            referenceId: `reconcile-${mismatch.productId.toString()}-${Date.now()}`,
            performedBy: mismatch.ownerId,
          },
        ],
        { session }
      );
      outcome = "fixed";
    });
    return outcome;
  } finally {
    await session.endSession();
  }
}

const run = async (): Promise<void> => {
  const mongoUri = process.env.MONGODB_URI;
  if (!mongoUri) throw new Error("MONGODB_URI is missing.");

  await mongoose.connect(mongoUri);
  console.log(`Database: ${mongoose.connection.name} on ${mongoose.connection.host}`);
  console.log(applyFixes ? "Mode: FIX (changes will be written)\n" : "Mode: REPORT ONLY (no changes)\n");

  const warehouseNames = new Map<string, string>();
  const { mismatches, productsChecked, businessCount } =
    await findMismatches(warehouseNames);

  console.log(
    `Checked ${productsChecked} products in ${businessCount} businesses. Mismatches: ${mismatches.length}.`
  );

  let currentBusiness = "";
  for (const mismatch of mismatches) {
    if (mismatch.businessId.toString() !== currentBusiness) {
      currentBusiness = mismatch.businessId.toString();
      console.log(`\n== ${mismatch.businessName} (${currentBusiness})`);
    }
    const perWarehouse = mismatch.balances
      .map(
        (balance) =>
          `${warehouseNames.get(balance.warehouseId.toString()) ?? balance.warehouseId}: ${balance.quantity}`
      )
      .join(", ");
    console.log(
      `- ${mismatch.productName} [${mismatch.sku}] product=${mismatch.productStock} warehouses=${mismatch.warehouseTotal}` +
        (perWarehouse ? ` (${perWarehouse})` : "") +
        ` -> ${describeAction(mismatch.action, warehouseNames)}`
    );
  }

  const fixable = mismatches.filter(
    (mismatch) =>
      mismatch.action.kind === "ADD_TO_DEFAULT" ||
      mismatch.action.kind === "REMOVE_FROM_SINGLE"
  );
  const needsReview = mismatches.length - fixable.length;

  console.log(
    `\nSummary: ${fixable.length} can be fixed automatically, ${needsReview} need manual review.`
  );

  if (!applyFixes) {
    if (fixable.length) {
      console.log("No changes made. Re-run with --fix to apply the fixes above.");
    }
    return;
  }

  let fixed = 0;
  for (const mismatch of fixable) {
    const outcome = await applyFix(mismatch);
    if (outcome === "fixed") fixed += 1;
    console.log(`  ${mismatch.sku}: ${outcome}`);
  }
  console.log(`\nApplied ${fixed} of ${fixable.length} fixes.`);
};

run()
  .catch((error) => {
    console.error("Stock reconciliation failed:", error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await mongoose.disconnect();
  });
