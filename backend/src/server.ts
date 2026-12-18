import dotenv from "dotenv";
dotenv.config();

import app from "./app";
import connectDatabase from "./config/database";
import { bootstrapSuperAdmin } from "./modules/auth/superAdminBootstrap";

const PORT = process.env.PORT || 5000;

const startServer = async (): Promise<void> => {
  try {
    await connectDatabase();
    await bootstrapSuperAdmin();

    app.listen(PORT, () => {
      console.log(`StockPilot Backend running on port ${PORT}`);
    });
  } catch (error) {
    console.error("Server startup failed:", error);
    process.exit(1);
  }
};

startServer();
