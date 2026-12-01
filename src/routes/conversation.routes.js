
import { Router } from "express";

import {
    createConversation,
    getMyConversations,
    getSingleConversation
} from "../controllers/conversation.controller.js";

import { verifyJWT } from "../middlewares/auth.middleware.js";
import { authorizeRoles } from "../middlewares/role.middleware.js";

const router = Router();


router.route("/create").post(
    verifyJWT,
    authorizeRoles("tenant"),
    createConversation
);


router.route("/my-conversations").get(
    verifyJWT,
    authorizeRoles("tenant", "owner"),
    getMyConversations
);


router.route("/:conversationId").get(
    verifyJWT,
    authorizeRoles("tenant", "owner"),
    getSingleConversation
);


export default router;
