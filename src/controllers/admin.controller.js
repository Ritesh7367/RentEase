import mongoose from "mongoose";
import { User } from "../models/user.model.js";
import { Property } from "../models/property.model.js";
import { Booking } from "../models/booking.model.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { ApiError } from "../utils/apierror.js";
import { ApiResponse } from "../utils/ApiResponse.js";

const getDashboardStats = asyncHandler(async (req, res) => {


    const [users, props, books] = await Promise.all([

        // User statistics

        User.aggregate([
            {
                $group: {
                    _id: null,

                    totalUsers: { $sum: 1 },

                    totalTenants: {
                        $sum: {
                            $cond: [
                                { $eq: ["$role", "tenant"] },
                                1, 0
                            ]
                        }
                    },

                    totalOwners: {
                        $sum: {
                            $cond: [
                                { $eq: ["$role", "owner"] },
                                1, 0
                            ]
                        }
                    },

                    totalAdmins: {
                        $sum: {
                            $cond: [
                                { $eq: ["$role", "admin"] },
                                1, 0
                            ]
                        }
                    },

                    blockedUsers: {
                        $sum: {
                            $cond: [
                                { $eq: ["$isBlocked", true] },
                                1, 0
                            ]
                        }
                    }
                }
            },

            {
                $project: { _id: 0 }
            }
        ]),

        // Property statistics

        Property.aggregate([
            {
                $group: {
                    _id: "$status",
                    count: { $sum: 1 }
                }
            }
        ]),

        // Booking statistics

        Booking.aggregate([
            {
                $group: {
                    _id: "$status",
                    count: { $sum: 1 }
                }
            }
        ])
    ]);

    const userStats = users[0] || {
        totalUsers: 0,
        totalTenants: 0,
        totalOwners: 0,
        totalAdmins: 0,
        blockedUsers: 0
    };

    const propStats = {
        totalProperties: 0,
        pending: 0,
        approved: 0,
        rejected: 0
    };

    for (const prop of props) {

        propStats.totalProperties += prop.count;

        if (
            ["pending", "approved", "rejected"]
                .includes(prop._id)
        ) {
            propStats[prop._id] = prop.count;
        }
    }

    const bookStats = {
        totalBookings: 0,
        pending: 0,
        approved: 0,
        rejected: 0,
        cancelled: 0,
        completed: 0
    };

    for (const book of books) {

        bookStats.totalBookings += book.count;

        if (
            [
                "pending",
                "approved",
                "rejected",
                "cancelled",
                "completed"
            ].includes(book._id)
        ) {
            bookStats[book._id] = book.count;
        }
    }

    return res.status(200).json(
        new ApiResponse(
            200,
            {
                users: userStats,
                properties: propStats,
                bookings: bookStats
            },
            "Dashboard statistics fetched successfully"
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


const getAllUsers = asyncHandler(async (req, res) => {

    const {
        search,
        role,
        isBlocked
    } = req.query;

    // 1. Validate query parameters

    if (
        [search, role, isBlocked].some(
            val => val !== undefined &&
            typeof val !== "string"
        )
    ) {
        throw new ApiError(
            400,
            "Invalid query parameters"
        );
    }

    const { pnum, lmt, skip } =
        getPagination(req.query);

    const filter = {};

    // 2. Search users

    if (search !== undefined) {

        const term = search.trim();

        if (term.length > 100) {
            throw new ApiError(
                400,
                "Search term is too long"
            );
        }

        if (term) {

            const safe = term.replace(
                /[.*+?^${}()|[\]\\]/g,
                "\\$&"
            );

            const regex = new RegExp(safe, "i");

            filter.$or = [
                { fullname: regex },
                { username: regex },
                { email: regex }
            ];
        }
    }

    // 3. Filter by role

    if (role !== undefined) {

        const val = role.trim().toLowerCase();

        if (
            !["tenant", "owner", "admin"]
                .includes(val)
        ) {
            throw new ApiError(
                400,
                "Invalid user role"
            );
        }

        filter.role = val;
    }

    // 4. Filter by account status

    if (isBlocked !== undefined) {

        if (
            !["true", "false"].includes(isBlocked)
        ) {
            throw new ApiError(
                400,
                "Invalid account status"
            );
        }

        filter.isBlocked = isBlocked === "true";
    }

    // 5. Fetch users

    const [users, total] = await Promise.all([

        User.find(filter)

            .select(`
                fullname
                username
                email
                phone
                avtar
                role
                isBlocked
                createdAt
                updatedAt
            `)

            .sort({
                createdAt: -1,
                _id: -1
            })

            .skip(skip)
            .limit(lmt)
            .lean(),

        User.countDocuments(filter)
    ]);

    const pages = Math.ceil(total / lmt);

    return res.status(200).json(
        new ApiResponse(
            200,
            {
                users,

                pagination: {
                    totalUsers: total,
                    totalPages: pages,
                    currentPage: pnum,
                    limit: lmt,
                    hasNextPage: pnum < pages,
                    hasPrevPage: pnum > 1
                }
            },
            "Users fetched successfully"
        )
    );
});



const updateUserStatus = asyncHandler(async (req, res) => {

    const { userId } = req.params;

    const { isBlocked } = req.body || {};

    // 1. Validate user ID

    if (!mongoose.isObjectIdOrHexString(userId)) {
        throw new ApiError(400, "Invalid user ID");
    }

    // 2. Validate account status

    if (typeof isBlocked !== "boolean") {
        throw new ApiError(
            400,
            "isBlocked must be a boolean"
        );
    }

    // 3. Prevent self moderation

    if (req.user._id.equals(userId)) {
        throw new ApiError(
            403,
            "You cannot modify your own account status"
        );
    }

    // 4. Find user

    const user = await User.findById(userId)
        .select("role isBlocked");

    if (!user) {
        throw new ApiError(404, "User not found");
    }

    // 5. Protect admin accounts

    if (user.role === "admin") {
        throw new ApiError(
            403,
            "Admin accounts cannot be modified"
        );
    }

    // 6. Prevent redundant updates

    if (user.isBlocked === isBlocked) {
        throw new ApiError(
            409,
            isBlocked
                ? "User is already blocked"
                : "User is already unblocked"
        );
    }

    // 7. Prepare update

    const update = {
        $set: {
            isBlocked
        }
    };

    // Revoke refresh token when blocking

    if (isBlocked) {
        update.$unset = {
            refreshToken: 1
        };
    }

    // 8. Update account atomically

    const updated = await User.findOneAndUpdate(

        {
            _id: userId,
            role: {
                $in: ["tenant", "owner"]
            },
            isBlocked: user.isBlocked
        },

        update,

        {
            new: true,
            runValidators: true
        }

    ).select(`
        fullname
        username
        email
        phone
        avtar
        role
        isBlocked
        createdAt
        updatedAt
    `);

    if (!updated) {
        throw new ApiError(
            409,
            "User account was modified. Please try again"
        );
    }

    return res.status(200).json(
        new ApiResponse(
            200,
            updated,
            isBlocked
                ? "User blocked successfully"
                : "User unblocked successfully"
        )
    );
});


export {
    getDashboardStats,
    getAllUsers,
    updateUserStatus
};