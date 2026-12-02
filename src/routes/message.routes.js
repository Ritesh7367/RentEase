
import { Router } from "express";

import {
    sendMessage,
    getMessages
} from "../controllers/message.controller.js";

import { verifyJWT } from "../middlewares/auth.middleware.js";

import { authorizeRoles } from "../middlewares/role.middleware.js";

const router = Router();


router.route("/send").post(
    verifyJWT,
    authorizeRoles("tenant", "owner"),
    sendMessage
);


router.route("/:conversationId").get(
    verifyJWT,
    authorizeRoles("tenant", "owner"),
    getMessages
);


export default router;
