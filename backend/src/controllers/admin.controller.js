import { notifyUser, notifyListing } from "../services/notifications.service.js";
import mongoose from "mongoose";
import { User } from "../models/user.model.js";
import { Property } from "../models/property.model.js";
import { Booking } from "../models/booking.model.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { ApiError } from "../utils/apierror.js";
import { ApiResponse } from "../utils/ApiResponse.js";
import { Review } from "../models/review.model.js";
import { getIO } from "../socket/socket.js";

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

    if (isBlocked) {

        try {

            getIO()
                .in(`user:${userId}`)
                .disconnectSockets(true);

        } catch (error) {

            console.error(
                "Socket disconnection failed:",
                error.message
            );
        }
    }
    
    void notifyUser(updated._id, "Account status changed", isBlocked?"Your RentEase account has been blocked. Contact support if you need help.":"Your RentEase account is active again.");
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


const getAllAdminProperties = asyncHandler(async (req, res) => {

    const {
        status,
        city,
        propertyType,
        search
    } = req.query;

    // 1. Validate query parameters

    if (
        [status, city, propertyType, search].some(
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

    // 2. Filter by status

    if (status !== undefined) {

        const stat = status.trim().toLowerCase();

        if (
            !["pending", "approved", "rejected"]
                .includes(stat)
        ) {
            throw new ApiError(
                400,
                "Invalid property status"
            );
        }

        filter.status = stat;
    }

    // 3. Filter by city

    if (city !== undefined) {

        filter["address.city"] =
            city.trim().toLowerCase();
    }

    // 4. Filter by property type

    if (propertyType !== undefined) {

        const type =
            propertyType.trim().toLowerCase();

        if (
            !["room", "pg", "flat", "hostel", "house"]
                .includes(type)
        ) {
            throw new ApiError(
                400,
                "Invalid property type"
            );
        }

        filter.propertyType = type;
    }

    // 5. Search properties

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
                { title: regex },
                { description: regex }
            ];
        }
    }

    // 6. Fetch properties

    const [props, total] = await Promise.all([

        Property.find(filter)

            .populate({
                path: "owner",
                select: `
                    fullname username email
                    phone avtar isBlocked role
                `
            })

            .populate({
                path: "reviewedBy",
                select: "fullname username"
            })

            .select("-__v -images.publicId")

            .sort({
                createdAt: -1,
                _id: -1
            })

            .skip(skip)
            .limit(lmt)
            .lean(),

        Property.countDocuments(filter)
    ]);

    const pages = Math.ceil(total / lmt);

    return res.status(200).json(
        new ApiResponse(
            200,
            {
                properties: props,

                pagination: {
                    totalProperties: total,
                    totalPages: pages,
                    currentPage: pnum,
                    limit: lmt,
                    hasNextPage: pnum < pages,
                    hasPrevPage: pnum > 1
                }
            },
            "Properties fetched successfully"
        )
    );
});


const getReviewProperty = async (pid) => {

    if (!mongoose.isObjectIdOrHexString(pid)) {
        throw new ApiError(
            400,
            "Invalid property ID"
        );
    }

    const prop = await Property.findById(pid);

    if (!prop) {
        throw new ApiError(
            404,
            "Property not found"
        );
    }

    if (prop.status !== "pending") {
        throw new ApiError(
            409,
            "Only pending properties can be reviewed"
        );
    }

    return prop;
};


const approveProperty = asyncHandler(async (req, res) => {

    const { propertyId } = req.params;

    // 1. Find pending property

    const prop = await getReviewProperty(propertyId);

    // 2. Verify property owner

    const owner = await User.findOne({

        _id: prop.owner,
        role: "owner",
        isBlocked: false

    }).select("_id");

    if (!owner) {
        throw new ApiError(
            409,
            "Property owner is unavailable"
        );
    }

    // 3. Approve property

    prop.status = "approved";

    prop.rejectionReason = "";

    prop.reviewedBy = req.user._id;

    prop.reviewedAt = new Date();

    await prop.save();
    void notifyListing(prop);

    return res.status(200).json(
        new ApiResponse(
            200,
            {
                _id: prop._id,
                status: prop.status,
                reviewedBy: prop.reviewedBy,
                reviewedAt: prop.reviewedAt
            },
            "Property approved successfully"
        )
    );
});


const rejectProperty = asyncHandler(async (req, res) => {

    const { propertyId } = req.params;

    const { rejectionReason } = req.body || {};

    // 1. Validate rejection reason

    if (
        typeof rejectionReason !== "string" ||
        !rejectionReason.trim() ||
        rejectionReason.trim().length > 500
    ) {
        throw new ApiError(
            400,
            "Rejection reason must contain 1 to 500 characters"
        );
    }

    // 2. Find pending property

    const prop = await getReviewProperty(propertyId);

    // 3. Reject property

    prop.status = "rejected";

    prop.rejectionReason = rejectionReason.trim();

    prop.reviewedBy = req.user._id;

    prop.reviewedAt = new Date();

    await prop.save();
    void notifyListing(prop);

    return res.status(200).json(
        new ApiResponse(
            200,
            {
                _id: prop._id,
                status: prop.status,
                rejectionReason: prop.rejectionReason,
                reviewedBy: prop.reviewedBy,
                reviewedAt: prop.reviewedAt
            },
            "Property rejected successfully"
        )
    );
});

const readFilterDate = (val, field) => {

    if (
        typeof val !== "string" ||
        !/^\d{4}-\d{2}-\d{2}$/.test(val)
    ) {
        throw new ApiError(
            400,
            `Invalid ${field}. Use YYYY-MM-DD`
        );
    }

    const date = new Date(
        `${val}T00:00:00.000Z`
    );

    if (
        !Number.isFinite(date.getTime()) ||
        date.toISOString().slice(0, 10) !== val
    ) {
        throw new ApiError(
            400,
            `Invalid ${field}`
        );
    }

    return date;
};


const getAllAdminBookings = asyncHandler(async (req, res) => {

    const {
        status,
        tenantId,
        ownerId,
        propertyId,
        fromDate,
        toDate
    } = req.query;

    // 1. Validate query parameters

    const vals = [
        status,
        tenantId,
        ownerId,
        propertyId,
        fromDate,
        toDate
    ];

    if (
        vals.some(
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

    // 2. Filter by booking status

    if (status !== undefined) {

        const stat = status.trim().toLowerCase();

        const types = [
            "pending",
            "approved",
            "rejected",
            "cancelled",
            "completed"
        ];

        if (!types.includes(stat)) {
            throw new ApiError(
                400,
                "Invalid booking status"
            );
        }

        filter.status = stat;
    }

    // 3. Filter by tenant, owner and property

    const ids = {
        tenant: tenantId,
        owner: ownerId,
        property: propertyId
    };

    for (const [key, val] of Object.entries(ids)) {

        if (val === undefined) {
            continue;
        }

        if (!mongoose.isObjectIdOrHexString(val)) {
            throw new ApiError(
                400,
                `Invalid ${key} ID`
            );
        }

        filter[key] = val;
    }

    // 4. Validate rental date range

    const from = fromDate !== undefined
        ? readFilterDate(fromDate, "fromDate")
        : null;

    const to = toDate !== undefined
        ? readFilterDate(toDate, "toDate")
        : null;

    if (from && to && from >= to) {
        throw new ApiError(
            400,
            "toDate must be after fromDate"
        );
    }

    // 5. Find bookings overlapping date range

    if (from) {
        filter.endDate = {
            $gt: from
        };
    }

    if (to) {
        filter.startDate = {
            $lt: to
        };
    }

    // 6. Fetch bookings

    const [books, total] = await Promise.all([

        Booking.find(filter)

            .populate({
                path: "tenant",
                select: `
                    fullname username email
                    phone avtar isBlocked
                `
            })

            .populate({
                path: "owner",
                select: `
                    fullname username email
                    phone avtar isBlocked
                `
            })

            .populate({
                path: "property",
                select: `
                    title propertyType address
                    images.url rent capacity
                    status isAvailable
                `
            })

            .populate({
                path: "cancelledBy",
                select: "fullname username role"
            })

            .select("-__v")

            .sort({
                createdAt: -1,
                _id: -1
            })

            .skip(skip)
            .limit(lmt)
            .lean(),

        Booking.countDocuments(filter)
    ]);

    const pages = Math.ceil(total / lmt);

    return res.status(200).json(
        new ApiResponse(
            200,
            {
                bookings: books,

                pagination: {
                    totalBookings: total,
                    totalPages: pages,
                    currentPage: pnum,
                    limit: lmt,
                    hasNextPage: pnum < pages,
                    hasPrevPage: pnum > 1
                }
            },
            "All bookings fetched successfully"
        )
    );
});


const getAllAdminReviews = asyncHandler(async (req, res) => {

    const {
        isHidden,
        rating,
        tenantId,
        propertyId
    } = req.query;

    // 1. Validate query parameters

    const vals = [
        isHidden,
        rating,
        tenantId,
        propertyId
    ];

    if (vals.some(
        val => val !== undefined &&
        typeof val !== "string"
    )) {
        throw new ApiError(
            400,
            "Invalid query parameters"
        );
    }

    const { pnum, lmt, skip } =
        getPagination(req.query);

    const filter = {};

    // 2. Filter by visibility

    if (isHidden !== undefined) {

        if (!["true", "false"].includes(isHidden)) {
            throw new ApiError(
                400,
                "Invalid visibility filter"
            );
        }

        filter.isHidden = isHidden === "true";
    }

    // 3. Filter by rating

    if (rating !== undefined) {

        if (!/^[1-5]$/.test(rating)) {
            throw new ApiError(
                400,
                "Rating must be between 1 and 5"
            );
        }

        filter.rating = Number(rating);
    }

    // 4. Filter by tenant and property

    const ids = {
        tenant: tenantId,
        property: propertyId
    };

    for (const [key, val] of Object.entries(ids)) {

        if (val === undefined) {
            continue;
        }

        if (!mongoose.isObjectIdOrHexString(val)) {
            throw new ApiError(
                400,
                `Invalid ${key} ID`
            );
        }

        filter[key] = val;
    }

    // 5. Fetch reviews

    const [reviews, total] = await Promise.all([

        Review.find(filter)

            .populate({
                path: "tenant",
                select: `
                    fullname username email
                    avtar isBlocked
                `
            })

            .populate({
                path: "property",
                select: `
                    title propertyType address
                    status images.url
                `
            })

            .populate({
                path: "booking",
                select: "status startDate endDate"
            })

            .populate({
                path: "hiddenBy",
                select: "fullname username"
            })

            .select("-__v")

            .sort({
                createdAt: -1,
                _id: -1
            })

            .skip(skip)
            .limit(lmt)
            .lean(),

        Review.countDocuments(filter)
    ]);

    const pages = Math.ceil(total / lmt);

    return res.status(200).json(
        new ApiResponse(
            200,
            {
                reviews,

                pagination: {
                    totalReviews: total,
                    totalPages: pages,
                    currentPage: pnum,
                    limit: lmt,
                    hasNextPage: pnum < pages,
                    hasPrevPage: pnum > 1
                }
            },
            "All reviews fetched successfully"
        )
    );
});

const getAdminReview = async (rid) => {

    if (!mongoose.isObjectIdOrHexString(rid)) {
        throw new ApiError(
            400,
            "Invalid review ID"
        );
    }

    const review = await Review.findById(rid);

    if (!review) {
        throw new ApiError(
            404,
            "Review not found"
        );
    }

    return review;
};


const hideReview = asyncHandler(async (req, res) => {

    const { reviewId } = req.params;

    const { hiddenReason } = req.body || {};

    // 1. Validate moderation reason

    if (
        typeof hiddenReason !== "string" ||
        !hiddenReason.trim() ||
        hiddenReason.trim().length > 500
    ) {
        throw new ApiError(
            400,
            "Hidden reason must contain 1 to 500 characters"
        );
    }

    // 2. Find review

    const review = await getAdminReview(reviewId);

    if (review.isHidden) {
        throw new ApiError(
            409,
            "Review is already hidden"
        );
    }

    // 3. Hide review

    review.isHidden = true;

    review.hiddenReason = hiddenReason.trim();

    review.hiddenBy = req.user._id;

    review.hiddenAt = new Date();

    await review.save();
    void notifyUser(review.tenant, review.isHidden?"Review hidden":"Review restored", "Your property review was "+(review.isHidden?"hidden":"restored")+". See Reviews for details.");

    // 4. Send response

    return res.status(200).json(
        new ApiResponse(
            200,
            {
                _id: review._id,
                isHidden: review.isHidden,
                hiddenReason: review.hiddenReason,
                hiddenBy: review.hiddenBy,
                hiddenAt: review.hiddenAt
            },
            "Review hidden successfully"
        )
    );
});


const restoreReview = asyncHandler(async (req, res) => {

    const { reviewId } = req.params;

    // 1. Find review

    const review = await getAdminReview(reviewId);

    if (!review.isHidden) {
        throw new ApiError(
            409,
            "Review is already visible"
        );
    }

    // 2. Restore visibility

    review.isHidden = false;

    review.hiddenReason = "";

    review.hiddenBy = undefined;

    review.hiddenAt = undefined;

    await review.save();
    void notifyUser(review.tenant, review.isHidden?"Review hidden":"Review restored", "Your property review was "+(review.isHidden?"hidden":"restored")+". See Reviews for details.");

    // 3. Send response

    return res.status(200).json(
        new ApiResponse(
            200,
            {
                _id: review._id,
                isHidden: review.isHidden,
                rating: review.rating,
                comment: review.comment
            },
            "Review restored successfully"
        )
    );
});




export {
    getDashboardStats,
    getAllUsers,
    getAllAdminProperties,
    updateUserStatus,
    approveProperty,
    rejectProperty,
    getAllAdminBookings,
    getAllAdminReviews,
    hideReview,
    restoreReview
};