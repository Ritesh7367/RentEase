import mongoose from "mongoose";
import { Message } from "../models/message.model.js";
import { Conversation } from "../models/conversation.model.js";
import { User } from "../models/user.model.js";
import { ApiError } from "../utils/apierror.js";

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

const formatMessage = (msg) => {

    return {
        _id: msg._id,
        conversation: msg.conversation,
        sender: msg.sender,
        receiver: msg.receiver,
        content: msg.content,
        clientMessageId: msg.clientMessageId,
        isRead: msg.isRead,
        readAt: msg.readAt,
        createdAt: msg.createdAt
    };
};

const saveMessage = async (user, data) => {

    const {
        conversationId,
        content,
        clientMessageId
    } = data || {};

    // 1. Validate conversation ID

    if (!mongoose.isObjectIdOrHexString(conversationId)) {
        throw new ApiError(
            400,
            "Invalid conversation ID"
        );
    }

    // 2. Validate content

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

    // 3. Validate client message ID

    if (
        clientMessageId !== undefined &&
        (
            typeof clientMessageId !== "string" ||
            !/^[a-zA-Z0-9_-]{1,100}$/.test(
                clientMessageId
            )
        )
    ) {
        throw new ApiError(
            400,
            "Invalid client message ID"
        );
    }

    const session = await mongoose.startSession();

    let msg;
    let created = false;

    try {

        await session.withTransaction(async () => {

            created = false;

            // 4. Verify conversation membership

            const conv = await getUserConversation(
                conversationId,
                user,
                session
            );

            // 5. Determine receiver

            const isTenant = conv.tenant.equals(
                user._id
            );

            const receiver = isTenant
                ? conv.owner
                : conv.tenant;

            // 6. Verify sender account

            const senderUser = await User.exists({
                _id: user._id,
                role: user.role,
                isBlocked: false
            }).session(session);

            if (!senderUser) {
                throw new ApiError(
                    403,
                    "Your account is unavailable"
                );
            }

            // 7. Verify receiver account

            const receiverUser = await User.exists({
                _id: receiver,
                role: isTenant ? "owner" : "tenant",
                isBlocked: false
            }).session(session);

            if (!receiverUser) {
                throw new ApiError(
                    409,
                    "Receiver account is unavailable"
                );
            }

            // 8. Check duplicate message

            if (clientMessageId !== undefined) {

                msg = await Message.findOne({
                    sender: user._id,
                    clientMessageId
                }).session(session);

                if (msg) {

                    if (
                        !msg.conversation.equals(conv._id) ||
                        msg.content !== content.trim()
                    ) {
                        throw new ApiError(
                            409,
                            "Client message ID already used"
                        );
                    }

                    return;
                }
            }

            // 9. Save message

            msg = new Message({
                conversation: conv._id,
                sender: user._id,
                receiver,
                content: content.trim(),
                clientMessageId,
                isRead: false
            });

            await msg.save({ session });

            // 10. Update conversation

            conv.lastMessage = msg._id;

            conv.lastMessageAt = msg.createdAt;

            await conv.save({ session });

            created = true;
        });

    } catch (error) {

        // Handle concurrent duplicate requests

        if (
            error.code === 11000 &&
            clientMessageId !== undefined
        ) {

            const old = await Message.findOne({
                sender: user._id,
                clientMessageId
            });

            if (!old) {
                throw error;
            }

            if (
                !old.conversation.equals(conversationId) ||
                old.content !== content.trim()
            ) {
                throw new ApiError(
                    409,
                    "Client message ID already used"
                );
            }

            msg = old;

            created = false;

        } else {

            throw error;
        }

    } finally {

        await session.endSession();
    }

    return {
        message: formatMessage(msg),
        created
    };
};

const markMessagesAsRead = async (user, data) => {

    const {
        conversationId,
        lastMessageId
    } = data || {};

    // 1. Verify conversation membership

    const conv = await getUserConversation(
        conversationId,
        user
    );

    // 2. Validate last visible message ID

    if (!mongoose.isObjectIdOrHexString(lastMessageId)) {
        throw new ApiError(
            400,
            "Invalid last message ID"
        );
    }

    // 3. Verify active account

    const exist = await User.exists({
        _id: user._id,
        role: user.role,
        isBlocked: false
    });

    if (!exist) {
        throw new ApiError(
            403,
            "Your account is unavailable"
        );
    }

    // 4. Find last visible message

    const last = await Message.findOne({
        _id: lastMessageId,
        conversation: conv._id
    }).select("_id createdAt");

    if (!last) {
        throw new ApiError(
            404,
            "Message not found in this conversation"
        );
    }

    // 5. Determine other participant

    const sender = conv.tenant.equals(user._id)
        ? conv.owner
        : conv.tenant;

    const time = new Date();

    // 6. Mark received messages as read

    const result = await Message.updateMany(
        {
            conversation: conv._id,
            receiver: user._id,
            isRead: false,

            $or: [
                {
                    createdAt: {
                        $lt: last.createdAt
                    }
                },
                {
                    createdAt: last.createdAt,
                    _id: {
                        $lte: last._id
                    }
                }
            ]
        },
        {
            $set: {
                isRead: true,
                readAt: time
            }
        }
    );

    // 7. Return read receipt

    return {
        conversationId: conv._id,
        reader: user._id,
        sender,
        lastMessageId: last._id,
        lastMessageAt: last.createdAt,
        readAt: time,
        modifiedCount: result.modifiedCount
    };
};

 
export {
    getUserConversation,
    saveMessage,
    markMessagesAsRead
};