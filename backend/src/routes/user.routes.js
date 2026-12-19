
import { Router } from "express";

import {
    registerUser,
    loginUser,
    logoutUser,
    refreshAccessToken,
    changePassword,
    getCurrentUser,
    updateUserProfile,
    updateUserAvtar
} from "../controllers/user.controller.js";

import {
    loginLimiter,
    registerLimiter,
    refreshLimiter,
    passwordLimiter
} from "../middlewares/rateLimit.middleware.js";

import { upload } from "../middlewares/multer.middleware.js";
import { verifyJWT } from "../middlewares/auth.middleware.js";
import { authorizeRoles } from "../middlewares/role.middleware.js";

const router = Router();

// Public routes

router.route("/register").post(registerLimiter, registerUser);

router.route("/login").post(loginLimiter, loginUser);

router.route("/refreshtoken").post(refreshLimiter, refreshAccessToken);


// Secured routes

router.route("/logout").post(
    verifyJWT,
    logoutUser
);

router.route("/changepassword").post(
    verifyJWT,
    passwordLimiter,
    changePassword
);

router.route("/me").get(
    verifyJWT,
    getCurrentUser
);

router.route("/updateprofile").patch(
    verifyJWT,
    updateUserProfile
);

router.route("/updateavtar").patch(
    verifyJWT,
    upload.single("avtar"),
    updateUserAvtar
);


router.route("/test-owner").get(
    verifyJWT,
    authorizeRoles("owner"),
    (req, res) => {
        res.status(200).json({
            message: "Owner access granted"
        });
    }
);

router.route("/test-tenant").get(
    verifyJWT,
    authorizeRoles("tenant"),
    (req, res) => {
        res.status(200).json({
            message: "Tenant access granted"
        });
    }
);

router.route("/test-admin").get(
    verifyJWT,
    authorizeRoles("admin"),
    (req, res) => {
        res.status(200).json({
            message: "Admin access granted"
        });
    }
);


export default router;
