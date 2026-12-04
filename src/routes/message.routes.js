
import { Router } from "express";

import {
    sendMessage,
    getMessages,
    markAsRead,
    getUnreadCount
} from "../controllers/message.controller.js";

import { messageLimiter } from "../middlewares/rateLimit.middleware.js";

import { verifyJWT } from "../middlewares/auth.middleware.js";

import { authorizeRoles } from "../middlewares/role.middleware.js";

const router = Router();


router.route("/send").post(
    verifyJWT,
    authorizeRoles("tenant", "owner"),
    messageLimiter,
    sendMessage
);

router.route("/unread-count").get(
    verifyJWT,
    authorizeRoles("tenant", "owner"),
    getUnreadCount
);


router.route("/:conversationId").get(
    verifyJWT,
    authorizeRoles("tenant", "owner"),
    getMessages
);

router.route("/:conversationId/read").patch(
    verifyJWT,
    authorizeRoles("tenant", "owner"),
    markAsRead
);


export default router;
