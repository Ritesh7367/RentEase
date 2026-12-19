
import { Router } from "express";
import { createBooking,getMyBookings,getReceivedBookings,approveBooking,rejectBooking,cancelBooking ,completeBooking} from "../controllers/booking.controller.js";
import { verifyJWT } from "../middlewares/auth.middleware.js";
import { authorizeRoles } from "../middlewares/role.middleware.js";


const router = Router();

router.route("/create").post(
    verifyJWT,
    authorizeRoles("tenant"),
    createBooking
);

router.route("/my-bookings").get(
    verifyJWT,
    authorizeRoles("tenant"),
    getMyBookings
);


router.route("/received-bookings").get(
    verifyJWT,
    authorizeRoles("owner"),
    getReceivedBookings
);

router.route("/:bookingId/approve").patch(
    verifyJWT,
    authorizeRoles("owner"),
    approveBooking
);


router.route("/:bookingId/reject").patch(
    verifyJWT,
    authorizeRoles("owner"),
    rejectBooking
);

router.route("/:bookingId/cancel").patch(
    verifyJWT,
    authorizeRoles("tenant", "owner"),
    cancelBooking
);

router.route("/:bookingId/complete").patch(
    verifyJWT,
    authorizeRoles("owner"),
    completeBooking
);


export default router;
