import mongoose from "mongoose";
import { Conversation } from "../models/conversation.model.js";
import { Message } from "../models/message.model.js";
import { Property } from "../models/property.model.js";
import { User } from "../models/user.model.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { ApiError } from "../utils/apierror.js";
import { ApiResponse } from "../utils/ApiResponse.js";


const createConversation = asyncHandler(async (req, res) => {

    const { propertyId } = req.body || {};

    // 1. Validate property ID

    if (!mongoose.isObjectIdOrHexString(propertyId)) {
        throw new ApiError(
            400,
            "Invalid property ID"
        );
    }

    const session = await mongoose.startSession();

    let conv;
    let created = false;

    try {

        await session.withTransaction(async () => {

            created = false;

            // 2. Find and lock the property

            const prop = await Property.findOneAndUpdate(
                {
                    _id: propertyId
                },
                {
                    $inc: {
                        bookingVersion: 1,
                        __v: 1
                    }
                },
                {
                    new: true,
                    session
                }
            );

            if (!prop) {
                throw new ApiError(
                    404,
                    "Property not found"
                );
            }

            // 3. Verify property owner

            const owner = await User.findOne({
                _id: prop.owner,
                role: "owner",
                isBlocked: false
            })
            .session(session)
            .select("_id");

            if (!owner) {
                throw new ApiError(
                    409,
                    "Property owner is unavailable"
                );
            }

            if (prop.owner.equals(req.user._id)) {
                throw new ApiError(
                    403,
                    "You cannot contact yourself"
                );
            }

            // 4. Check existing conversation

            const filter = {
                tenant: req.user._id,
                owner: prop.owner,
                property: prop._id
            };

            conv = await Conversation.findOne(filter)
                .session(session);

            if (conv) {
                return;
            }

            // 5. Verify property availability

            if (
                prop.status !== "approved" ||
                !prop.isAvailable
            ) {
                throw new ApiError(
                    409,
                    "Property is unavailable"
                );
            }

            // 6. Create conversation

            conv = new Conversation(filter);

            await conv.save({ session });

            created = true;
        });

    } finally {

        await session.endSession();
    }

    const status = created ? 201 : 200;

    return res.status(status).json(
        new ApiResponse(
            status,
            conv,
            created
                ? "Conversation created successfully"
                : "Conversation already exists"
        )
    );
});


const getPagination = (query) => {

    const {
        page = "1",
        limit = "10"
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


const getMyConversations = asyncHandler(async (req, res) => {

    const { pnum, lmt, skip } =
        getPagination(req.query);

    // 1. Filter according to user role

    const filter = req.user.role === "tenant"
        ? { tenant: req.user._id }
        : { owner: req.user._id };

    // 2. Fetch conversations

    const [convs, total] = await Promise.all([

        Conversation.find(filter)

            .populate({
                path: "tenant",
                select: "fullname username avtar isBlocked"
            })

            .populate({
                path: "owner",
                select: "fullname username avtar isBlocked"
            })

            .populate({
                path: "property",
                select: `
                    title propertyType address
                    rent images.url status
                    isAvailable
                `
            })

            .populate({
                path: "lastMessage",
                select: `
                    sender receiver content
                    isRead readAt createdAt
                `
            })

            .select("-__v")

            .sort({
                lastMessageAt: -1,
                _id: -1
            })

            .skip(skip)
            .limit(lmt)
            .lean(),

        Conversation.countDocuments(filter)
    ]);

    const ids = convs.map(conv => conv._id);

    const counts = await Message.aggregate([

        {
            $match: {
                conversation: {
                    $in: ids
                },
                receiver: req.user._id,
                isRead: false
            }
        },

        {
            $group: {
                _id: "$conversation",
                count: {
                    $sum: 1
                }
            }
        }
    ]);

    const countMap = new Map(

        counts.map(item => [
            item._id.toString(),
            item.count
        ])
    );

    const chats = convs.map(conv => ({

        ...conv,

        unreadCount:
            countMap.get(conv._id.toString()) || 0
    }));

    const pages = Math.ceil(total / lmt);

    // 3. Send response

    return res.status(200).json(
        new ApiResponse(
            200,
            {
                conversations: chats,

                pagination: {
                    totalConversations: total,
                    totalPages: pages,
                    currentPage: pnum,
                    limit: lmt,
                    hasNextPage: pnum < pages,
                    hasPrevPage: pnum > 1
                }
            },
            "Your conversations fetched successfully"
        )
    );
});




const getSingleConversation = asyncHandler(async (req, res) => {

    const { conversationId } = req.params;

    // 1. Validate conversation ID

    if (!mongoose.isObjectIdOrHexString(conversationId)) {
        throw new ApiError(
            400,
            "Invalid conversation ID"
        );
    }

    // 2. Verify conversation membership

    const filter = {
        _id: conversationId
    };

    if (req.user.role === "tenant") {

        filter.tenant = req.user._id;

    } else {

        filter.owner = req.user._id;
    }

    // 3. Fetch conversation

    const conv = await Conversation.findOne(filter)

        .populate({
            path: "tenant",
            select: "fullname username avtar isBlocked"
        })

        .populate({
            path: "owner",
            select: "fullname username avtar isBlocked"
        })

        .populate({
            path: "property",
            select: `
                title propertyType address
                rent images.url status
                isAvailable
            `
        })

        .populate({
            path: "lastMessage",
            select: `
                sender receiver content
                isRead readAt createdAt
            `
        })

        .select("-__v")
        .lean();

    if (!conv) {
        throw new ApiError(
            404,
            "Conversation not found"
        );
    }

    // 4. Send response

    return res.status(200).json(
        new ApiResponse(
            200,
            conv,
            "Conversation fetched successfully"
        )
    );
});



export {
    createConversation,
    getMyConversations,
    getSingleConversation
};