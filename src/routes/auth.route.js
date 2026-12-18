import { Router } from "express";
import authController from "../controllers/auth.controller.js";
import { authenticate } from "../middlewares/authenticate.middleware.js";
import { requiredRoles } from "../middlewares/role-authorize.middleware.js";
import { requiredPermissions } from "../middlewares/permission-authorize.middleware.js";
import samlController from "../controllers/saml.controller.js";
import express from "express";

const authRoutes = Router();

const samlFormParser=express.urlencoded({
    extended:false,
    limit:"1mb"
});

authRoutes.post("/register", authController.register);
authRoutes.post("/login", authController.login);
authRoutes.post("/refresh", authController.refreshToken);
authRoutes.get("/profile", authenticate, requiredRoles("USER"), requiredPermissions("user:read"), authController.profile);
authRoutes.get("/saml/login", samlController.login);
authRoutes.post("/saml/acs", samlFormParser, samlController.callback);
authRoutes.post("/saml/logout/callback", samlFormParser, samlController.logoutCallBack);
authRoutes.post("/logout", authController.logout);
authRoutes.post("/logout-all", authenticate, authController.logoutAll);

export default authRoutes;