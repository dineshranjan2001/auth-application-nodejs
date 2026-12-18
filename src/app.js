import express from "express";
import cors from "cors";
import helmet from "helmet";
import cookieParser from "cookie-parser";
import authRoutes from "./routes/auth.route.js";
import roleRoutes from "./routes/role.route.js";
import rateLimit from "express-rate-limit";
import { errorHandler } from "./middlewares/errorhandler.middleware.js";
import samlController from "./controllers/saml.controller.js";
import path from "node:path";




const app = express();

app.use(helmet());

app.use(cors({
    // origin: process.env.FRONTEND_URL,
    origin:"*",
    credentials: true,
}));

app.use(express.json());

app.use(cookieParser());
app.use(rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 10,
    standardHeaders: true,
    legacyHeaders: false,
}));

app.use(express.static(path.resolve("public")));
app.use("/saml/metadata",samlController.metadata);
app.use("/api/v1/auth", authRoutes);
app.use("/api/v1/roles",roleRoutes);

app.use(errorHandler);

export default app;
