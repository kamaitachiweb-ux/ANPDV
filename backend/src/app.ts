import express from "express";
import cors from "cors";
import helmet from "helmet";
import morgan from "morgan";
import cookieParser from "cookie-parser";
import { env } from "./config/env.js";
import { errorHandler } from "./lib/http.js";
import { serializeDecimals } from "./lib/serialize.js";
import { requireActiveSubscription, requireAuth } from "./middleware/auth.js";
import { authRouter } from "./modules/auth/auth.routes.js";
import { companyRouter } from "./modules/company/company.routes.js";
import { usersRouter } from "./modules/users/users.routes.js";
import { productsRouter } from "./modules/products/products.routes.js";
import { cashRouter } from "./modules/cash/cash.routes.js";
import { salesRouter } from "./modules/sales/sales.routes.js";
import { dashboardRouter } from "./modules/dashboard/dashboard.routes.js";
import { suppliersRouter } from "./modules/suppliers/suppliers.routes.js";
import { purchasesRouter } from "./modules/purchases/purchases.routes.js";
import { stockRouter } from "./modules/stock/stock.routes.js";
import { customersRouter } from "./modules/customers/customers.routes.js";
import { receivablesRouter } from "./modules/receivables/receivables.routes.js";

export function createApp() {
  const app = express();

  app.set("trust proxy", 1);
  app.use(helmet());
  app.use(
    cors({
      origin: env.FRONTEND_URL.split(",").map((origin) => origin.trim()),
      credentials: true,
    }),
  );
  app.use(express.json({ limit: "2mb" }));
  app.use(cookieParser());
  app.use((_req, res, next) => {
    const originalJson = res.json.bind(res);
    res.json = ((body: unknown) => originalJson(serializeDecimals(body))) as typeof res.json;
    next();
  });
  if (env.NODE_ENV !== "test") {
    app.use(morgan(env.NODE_ENV === "production" ? "combined" : "dev"));
  }

  app.get("/health", (_req, res) => {
    res.json({ status: "ok", timestamp: new Date().toISOString() });
  });

  app.use("/api/auth", authRouter);

  app.use("/api", requireAuth, requireActiveSubscription);
  app.use("/api/company", companyRouter);
  app.use("/api/users", usersRouter);
  app.use("/api/products", productsRouter);
  app.use("/api/cash-sessions", cashRouter);
  app.use("/api/sales", salesRouter);
  app.use("/api/suppliers", suppliersRouter);
  app.use("/api/purchases", purchasesRouter);
  app.use("/api/stock", stockRouter);
  app.use("/api/customers", customersRouter);
  app.use("/api/receivables", receivablesRouter);
  app.use("/api/dashboard", dashboardRouter);

  app.use((_req, res) => {
    res.status(404).json({
      error: { code: "ROTA_NAO_ENCONTRADA", message: "Rota não encontrada." },
    });
  });

  app.use(errorHandler);
  return app;
}
