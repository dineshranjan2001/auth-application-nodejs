import { Router } from "express";
import { authenticate } from "../middlewares/authenticate.middleware.js";
import roleController from "../controllers/role.controller.js";
import { requiredRoles } from "../middlewares/role-authorize.middleware.js";
import { requiredPermissions } from "../middlewares/permission-authorize.middleware.js";

const roleRoutes=Router();

roleRoutes.post("/create",authenticate,requiredRoles("ADMIN"),requiredPermissions("role:create"),roleController.create);
roleRoutes.put("/update/:roleId",authenticate,requiredRoles("ADMIN"),requiredPermissions("role:update"),roleController.update);
roleRoutes.get("/get/:roleId",authenticate,requiredRoles("ADMIN","USER"),requiredPermissions("role:read"),roleController.getById);
roleRoutes.get("/get",authenticate,requiredRoles("ADMIN"),requiredPermissions("role:read"),roleController.getAllRoles);
roleRoutes.post("/assign",authenticate,requiredRoles("ADMIN"),requiredPermissions("role:assign"),roleController.assignRoleToUser);
roleRoutes.delete("/revoke",authenticate,requiredRoles("ADMIN"),requiredPermissions("role:revoke"),roleController.revokeRoleFromUser);

export default roleRoutes;
