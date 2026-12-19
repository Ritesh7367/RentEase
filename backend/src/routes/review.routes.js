import { Router } from "express";
import { createReview, getMyReviews, getPropertyReviews, updateReview, deleteReview} from "../controllers/review.controller.js";
import { verifyJWT } from "../middlewares/auth.middleware.js";
import { authorizeRoles } from "../middlewares/role.middleware.js";

const router=Router();

router.route("/create").post(verifyJWT,authorizeRoles("tenant"),createReview);

router.route("/my-reviews").get(
    verifyJWT,
    authorizeRoles("tenant"),
    getMyReviews
);

router.route("/property/:propertyId").get(
    getPropertyReviews
);

router.route("/:reviewId")
    .patch(
        verifyJWT,
        authorizeRoles("tenant"),
        updateReview
    )
    .delete(
        verifyJWT,
        authorizeRoles("tenant"),
        deleteReview
    );

export default router;