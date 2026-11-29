
import { Router } from "express";

import {
    getDashboardStats,
    getAllUsers
} from "../controllers/admin.controller.js";

import {
    verifyJWT
} from "../middlewares/auth.middleware.js";

import {
    authorizeRoles
} from "../middlewares/role.middleware.js";


const router = Router();


// Protect all admin routes

router.use(
    verifyJWT,
    authorizeRoles("admin")
);


router.route("/dashboard").get(
    getDashboardStats
);


router.route("/users").get(
    getAllUsers
);


export default router;
