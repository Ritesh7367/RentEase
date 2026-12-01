
import { Router } from "express";

import {
    getDashboardStats,
    getAllUsers,
    updateUserStatus,
    getAllAdminProperties,
    approveProperty,
    rejectProperty,
    getAllAdminBookings,
    getAllAdminReviews,
    hideReview,
    restoreReview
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

router.route("/users/:userId/status").patch(
    updateUserStatus
);

router.route("/properties").get(
    getAllAdminProperties
);

router.route("/properties/:propertyId/approve").patch(
    approveProperty
);

router.route("/properties/:propertyId/reject").patch(
    rejectProperty
);

router.route("/bookings").get(
    getAllAdminBookings
);

router.route("/reviews").get(
    getAllAdminReviews
);

router.route("/reviews/:reviewId/hide").patch(
    hideReview
);

router.route("/reviews/:reviewId/restore").patch(
    restoreReview
);


export default router;
