import mongoose from "mongoose";
import { Message } from "../models/message.model.js";
import { Conversation } from "../models/conversation.model.js";
import { User } from "../models/user.model.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { ApiError } from "../utils/apierror.js";
import { ApiResponse } from "../utils/ApiResponse.js";
import {
    getUserConversation,
    saveMessage,
    markMessagesAsRead
} from "../services/message.service.js";

import {
    broadcastMessage,
    broadcastReadReceipt
} from "../socket/socket.js";


const sendMessage = asyncHandler(async (req, res) => {

    const result = await saveMessage(
        req.user,
        req.body
    );

    if (result.created) {

        try {

            await broadcastMessage(
                result.message
            );

        } catch (error) {

            console.error(
                "Broadcast failed:",
                error.message
            );
        }
    }

    const status = result.created ? 201 : 200;

    return res.status(status).json(
        new ApiResponse(
            status,
            result.message,
            result.created
                ? "Message sent successfully"
                : "Message already exists"
        )
    );
});

const getPagination = (query) => {

    const {
        page = "1",
        limit = "20"
    } = query;

    if (
        typeof page !== "string" ||
        typeof limit !== "string" ||
        !/^\d+$/.test(page) ||
        !/^\d+$/.test(limit)
    ) {
        throw new ApiError(
            400,
            "Invalid pagination parameters"
        );
    }

    const pnum = Number(page);
    const lmt = Number(limit);

    if (
        !Number.isSafeInteger(pnum) ||
        !Number.isSafeInteger(lmt) ||
        pnum < 1 ||
        lmt < 1 ||
        lmt > 50
    ) {
        throw new ApiError(
            400,
            "Invalid pagination parameters"
        );
    }

    const skip = (pnum - 1) * lmt;

    if (!Number.isSafeInteger(skip)) {
        throw new ApiError(
            400,
            "Page number too large"
        );
    }

    return { pnum, lmt, skip };
};


const getMessages = asyncHandler(async (req, res) => {

    const { conversationId } = req.params;

    // 1. Verify conversation membership

    const conv = await getUserConversation(
        conversationId,
        req.user
    );

    // 2. Validate pagination

    const { pnum, lmt, skip } =
        getPagination(req.query);

    const filter = {
        conversation: conv._id
    };

    // 3. Fetch messages

    const [messages, total] = await Promise.all([

        Message.find(filter)

            .select("-__v -updatedAt")

            .sort({
                createdAt: -1,
                _id: -1
            })

            .skip(skip)
            .limit(lmt)
            .lean(),

        Message.countDocuments(filter)
    ]);

    // 4. Arrange messages chronologically

    messages.reverse();

    const pages = Math.ceil(total / lmt);

    // 5. Send response

    return res.status(200).json(
        new ApiResponse(
            200,
            {
                conversationId: conv._id,

                messages,

                pagination: {
                    totalMessages: total,
                    totalPages: pages,
                    currentPage: pnum,
                    limit: lmt,
                    hasNextPage: pnum < pages,
                    hasPrevPage: pnum > 1
                }
            },
            "Messages fetched successfully"
        )
    );
});

const markAsRead = asyncHandler(async (req, res) => {

    const { conversationId } = req.params;

    const { lastMessageId } = req.body || {};

    const result = await markMessagesAsRead(
        req.user,
        {
            conversationId,
            lastMessageId
        }
    );

    if (result.modifiedCount > 0) {

        try {

            await broadcastReadReceipt(result);

        } catch (error) {

            console.error(
                "Read receipt broadcast failed:",
                error.message
            );
        }
    }

    return res.status(200).json(
        new ApiResponse(
            200,
            result,
            "Messages marked as read"
        )
    );
});

const getUnreadCount = asyncHandler(async (req, res) => {

    const total = await Message.countDocuments({
        receiver: req.user._id,
        isRead: false
    });

    return res.status(200).json(
        new ApiResponse(
            200,
            {
                totalUnreadMessages: total
            },
            "Unread message count fetched successfully"
        )
    );
});

export {
    sendMessage,
    getMessages,
    markAsRead,
    getUnreadCount
};
