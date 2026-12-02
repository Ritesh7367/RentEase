import mongoose from "mongoose";
import { Message } from "../models/message.model.js";
import { Conversation } from "../models/conversation.model.js";
import { User } from "../models/user.model.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { ApiError } from "../utils/apierror.js";
import { ApiResponse } from "../utils/ApiResponse.js";

const getUserConversation = async (
    cid,
    user,
    session = null
) => {

    if (!mongoose.isObjectIdOrHexString(cid)) {
        throw new ApiError(
            400,
            "Invalid conversation ID"
        );
    }

    const filter = {
        _id: cid
    };

    if (user.role === "tenant") {

        filter.tenant = user._id;

    } else if (user.role === "owner") {

        filter.owner = user._id;

    } else {

        throw new ApiError(
            403,
            "You cannot access conversations"
        );
    }

    const conv = await Conversation.findOne(filter)
        .session(session);

    if (!conv) {
        throw new ApiError(
            404,
            "Conversation not found"
        );
    }

    return conv;
};



const sendMessage = asyncHandler(async (req, res) => {

    const {
        conversationId,
        content
    } = req.body || {};

    // 1. Validate conversation ID

    if (!mongoose.isObjectIdOrHexString(conversationId)) {
        throw new ApiError(
            400,
            "Invalid conversation ID"
        );
    }

    // 2. Validate message content

    if (
        typeof content !== "string" ||
        !content.trim() ||
        content.trim().length > 2000
    ) {
        throw new ApiError(
            400,
            "Message must contain 1 to 2000 characters"
        );
    }

    const session = await mongoose.startSession();

    let msg;

    try {

        await session.withTransaction(async () => {

            // 3. Verify conversation membership

            const conv = await getUserConversation(
                conversationId,
                req.user,
                session
            );

            // 4. Determine receiver

            const isTenant = conv.tenant.equals(
                req.user._id
            );

            const receiver = isTenant
                ? conv.owner
                : conv.tenant;

            // 5. Verify active participants

            const senderUser = await User.findOne({
                _id: req.user._id,
                role: req.user.role,
                isBlocked: false
            })
            .session(session)
            .select("_id");

            if (!senderUser) {
                throw new ApiError(
                    403,
                    "Your account is unavailable"
                );
            }

            const receiverUser = await User.findOne({
                _id: receiver,
                role: isTenant ? "owner" : "tenant",
                isBlocked: false
            })
            .session(session)
            .select("_id");

            if (!receiverUser) {
                throw new ApiError(
                    409,
                    "Receiver account is unavailable"
                );
            }

            // 6. Create message

            msg = new Message({

                conversation: conv._id,

                sender: req.user._id,

                receiver,

                content: content.trim(),

                isRead: false
            });

            await msg.save({ session });

            // 7. Update conversation

            conv.lastMessage = msg._id;

            conv.lastMessageAt = msg.createdAt;

            await conv.save({ session });
        });

    } finally {

        await session.endSession();
    }

    // 8. Send response

    return res.status(201).json(
        new ApiResponse(
            201,
            {
                _id: msg._id,
                conversation: msg.conversation,
                sender: msg.sender,
                receiver: msg.receiver,
                content: msg.content,
                isRead: msg.isRead,
                readAt: msg.readAt,
                createdAt: msg.createdAt
            },
            "Message sent successfully"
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

export {
    sendMessage,
    getMessages
};
