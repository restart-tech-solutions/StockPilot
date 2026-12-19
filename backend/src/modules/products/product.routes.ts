
import { NextFunction, Request, Response, Router } from "express";
import multer from "multer";

import {
  createProduct,
  deleteProduct,
  getProduct,
  listProducts,
  updateProduct,
} from "./product.controller";
import { importProducts } from "./product-import.controller";
import {
  authenticateUser,
  requireBusinessAccess,
} from "../../middleware/auth.middleware";

const router = Router();

const IMPORT_FILE_EXTENSIONS = [".xlsx", ".xls", ".csv"];
const IMPORT_FILE_MIME_TYPES = [
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  "application/vnd.ms-excel",
  "text/csv",
  "application/csv",
  "text/plain",
  "application/zip",
  "application/x-zip-compressed",
  "application/octet-stream",
];

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024, files: 1 },
  fileFilter: (_req, file, callback) => {
    const name = file.originalname.toLowerCase();
    const hasValidExtension = IMPORT_FILE_EXTENSIONS.some((extension) =>
      name.endsWith(extension)
    );
    if (
      hasValidExtension &&
      IMPORT_FILE_MIME_TYPES.includes(file.mimetype.toLowerCase())
    ) {
      callback(null, true);
      return;
    }
    callback(new Error("Only .xlsx, .xls, or .csv files can be imported."));
  },
});

const uploadImportFile = (
  req: Request,
  res: Response,
  next: NextFunction
): void => {
  upload.single("file")(req, res, (error: unknown) => {
    if (!error) {
      next();
      return;
    }
    let message = "Invalid import file.";
    if (error instanceof multer.MulterError) {
      message =
        error.code === "LIMIT_FILE_SIZE"
          ? "Import file must be 5 MB or smaller."
          : error.code === "LIMIT_FILE_COUNT" ||
              error.code === "LIMIT_UNEXPECTED_FILE"
            ? "Upload a single file in the \"file\" field."
            : error.message;
    } else if (error instanceof Error) {
      message = error.message;
    }
    res.status(400).json({ success: false, message });
  });
};

const ownerOrInventoryManager = requireBusinessAccess(
  "BUSINESS_OWNER",
  "INVENTORY_MANAGER"
);
const memberAccess = requireBusinessAccess();

router.post("/", authenticateUser, ownerOrInventoryManager, createProduct);
router.get("/", authenticateUser, memberAccess, listProducts);

router.post(
  "/import",
  authenticateUser,
  uploadImportFile,
  ownerOrInventoryManager,
  importProducts
);

router.get("/:productId", authenticateUser, memberAccess, getProduct);
router.put("/:productId", authenticateUser, ownerOrInventoryManager, updateProduct);
router.delete("/:productId", authenticateUser, ownerOrInventoryManager, deleteProduct);

export default router;
