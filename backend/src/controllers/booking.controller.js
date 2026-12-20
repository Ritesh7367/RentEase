import { notifyBooking } from "../services/notifications.service.js";
import mongoose from "mongoose";
import { Booking } from "../models/booking.model.js";
import { Property } from "../models/property.model.js";
import { User } from "../models/user.model.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { ApiError } from "../utils/apierror.js";
import { ApiResponse } from "../utils/ApiResponse.js";

const readDate = (val, field) => {

    if (
        typeof val !== "string" ||
        !/^\d{4}-\d{2}-\d{2}$/.test(val)
    ) {
        throw new ApiError(
            400,
            `Invalid ${field}. Use YYYY-MM-DD`
        );
    }

    const date = new Date(`${val}T00:00:00.000Z`);

    if (
        !Number.isFinite(date.getTime()) ||
        date.toISOString().slice(0, 10) !== val
    ) {
        throw new ApiError(400, `Invalid ${field}`);
    }

    return date;
};


const getToday = () => {

    const date = new Date(
        Date.now() + 330 * 60 * 1000
    );

    date.setUTCHours(0, 0, 0, 0);

    return date;
};


const getBookFilter = (query, filter) => {

    const {
        status,
        page = "1",
        limit = "10"
    } = query;

    if (
        [status, page, limit].some(
            val => val !== undefined &&
            typeof val !== "string"
        )
    ) {
        throw new ApiError(
            400,
            "Invalid query parameters"
        );
    }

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

    return {
        filter,
        pnum,
        lmt,
        skip
    };
};


const fetchBookings = async (query, filter, person) => {

    const {
        filter: cond,
        pnum,
        lmt,
        skip
    } = getBookFilter(query, filter);

    const [books, total] = await Promise.all([

        Booking.find(cond)

            .populate({
                path: "property",
                select: `
                    title
                    propertyType
                    address
                    images.url
                    rent
                    capacity
                    furnishing
                    isAvailable
                    status
                `
            })

            .populate({
                path: person,
                select: "fullname username avtar"
            })

            .select("-__v")

            .sort({
                createdAt: -1,
                _id: -1
            })

            .skip(skip)
            .limit(lmt)
            .lean(),

        Booking.countDocuments(cond)
    ]);

    const pages = Math.ceil(total / lmt);

    return {
        bookings: books,

        pagination: {
            totalBookings: total,
            totalPages: pages,
            currentPage: pnum,
            limit: lmt,
            hasNextPage: pnum < pages,
            hasPrevPage: pnum > 1
        }
    };
};


const getOwnerBooking = async (bid, uid, session = null) => {

    if (!mongoose.isObjectIdOrHexString(bid)) {
        throw new ApiError(400, "Invalid booking ID");
    }

    const book = await Booking.findById(bid)
        .session(session);

    if (!book) {
        throw new ApiError(404, "Booking not found");
    }

    if (!book.owner.equals(uid)) {
        throw new ApiError(
            403,
            "You cannot modify this booking"
        );
    }

    if (book.status !== "pending") {
        throw new ApiError(
            409,
            "Only pending bookings can be modified"
        );
    }

    return book;
};




const createBooking = asyncHandler(async (req, res) => {

    const {
        propertyId,
        startDate,
        endDate,
        occupants,
        message = ""
    } = req.body || {};

    // 1. Validate property ID

    if (!mongoose.isObjectIdOrHexString(propertyId)) {
        throw new ApiError(400, "Invalid property ID");
    }

    // 2. Validate booking dates

    const start = readDate(startDate, "startDate");
    const end = readDate(endDate, "endDate");

    if (start < getToday()) {
        throw new ApiError(
            400,
            "Start date cannot be in the past"
        );
    }

    if (end <= start) {
        throw new ApiError(
            400,
            "End date must be after start date"
        );
    }

    // 3. Validate occupants

    if (
        !Number.isSafeInteger(occupants) ||
        occupants < 1
    ) {
        throw new ApiError(
            400,
            "Occupants must be a positive integer"
        );
    }

    // 4. Validate message

    if (
        typeof message !== "string" ||
        message.trim().length > 500
    ) {
        throw new ApiError(
            400,
            "Invalid booking message"
        );
    }

    // 5. Find property

const session = await mongoose.startSession();

let book;

try {

    await session.withTransaction(async () => {

        // 5. Find and lock property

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

        if (
            prop.status !== "approved" ||
            !prop.isAvailable
        ) {
            throw new ApiError(
                409,
                "Property is not available for booking"
            );
        }

        // Recheck date after transaction retry

        if (start < getToday()) {
            throw new ApiError(
                400,
                "Start date cannot be in the past"
            );
        }

        // 6. Verify property owner

        const owner = await User.findOne({

            _id: prop.owner,
            role: "owner",
            isBlocked: false

        }).session(session).select("_id");

        if (!owner) {
            throw new ApiError(
                409,
                "Property owner is unavailable"
            );
        }

        if (prop.owner.equals(req.user._id)) {
            throw new ApiError(
                403,
                "You cannot book your own property"
            );
        }

        // 7. Check property capacity

        if (occupants > prop.capacity) {
            throw new ApiError(
                400,
                `Maximum ${prop.capacity} occupants allowed`
            );
        }

        // 8. Check overlapping approved bookings

        const dates = {

            startDate: {
                $lt: end
            },

            endDate: {
                $gt: start
            }
        };

        const booked = await Booking.exists({

            property: prop._id,
            status: "approved",

            ...dates

        }).session(session);

        if (booked) {
            throw new ApiError(
                409,
                "Property is already booked for these dates"
            );
        }

        // 9. Check duplicate tenant requests

        const exist = await Booking.exists({

            tenant: req.user._id,
            property: prop._id,

            status: {
                $in: ["pending", "approved"]
            },

            ...dates

        }).session(session);

        if (exist) {
            throw new ApiError(
                409,
                "You already have a booking for these dates"
            );
        }

        // 10. Create booking

        book = new Booking({

            tenant: req.user._id,
            owner: prop.owner,
            property: prop._id,

            startDate: start,
            endDate: end,

            monthlyRent: prop.rent,
            securityDeposit: prop.securityDeposit,

            occupants,
            message: message.trim(),

            status: "pending"
        });

        await book.save({ session });

    });

} finally {

    await session.endSession();
}

    void notifyBooking(book);
    return res.status(201).json(
        new ApiResponse(
            201,
            book,
            "Booking request sent successfully"
        )
    );
});


const getMyBookings = asyncHandler(async (req, res) => {

    const data = await fetchBookings(

        req.query,

        {
            tenant: req.user._id
        },

        "owner"
    );

    return res.status(200).json(
        new ApiResponse(
            200,
            data,
            "Your bookings fetched successfully"
        )
    );
});


const getReceivedBookings = asyncHandler(async (req, res) => {

    const data = await fetchBookings(

        req.query,

        {
            owner: req.user._id
        },

        "tenant"
    );

    return res.status(200).json(
        new ApiResponse(
            200,
            data,
            "Received bookings fetched successfully"
        )
    );
});



const approveBooking = asyncHandler(async (req, res) => {

    const { bookingId } = req.params;

    const session = await mongoose.startSession();

    let book;

    try {

        await session.withTransaction(async () => {

            // 1. Verify booking and ownership

            book = await getOwnerBooking(
                bookingId,
                req.user._id,
                session
            );

            // 2. Validate booking dates

            if (book.startDate < getToday()) {
                throw new ApiError(
                    409,
                    "Booking start date has passed"
                );
            }

            // 3. Verify and lock property

            const prop = await Property.findOneAndUpdate(

                {
                    _id: book.property,
                    owner: req.user._id,
                    status: "approved",
                    isAvailable: true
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
                    409,
                    "Property is unavailable for booking"
                );
            }

            // 4. Verify tenant

            const tenant = await User.findOne({
                _id: book.tenant,
                role: "tenant",
                isBlocked: false
            }).session(session).select("_id");

            if (!tenant) {
                throw new ApiError(
                    409,
                    "Tenant account is unavailable"
                );
            }

            // 5. Verify current capacity

            if (book.occupants > prop.capacity) {
                throw new ApiError(
                    409,
                    "Booking exceeds property capacity"
                );
            }

            // 6. Check overlapping approved bookings

            const exist = await Booking.exists({

                _id: {
                    $ne: book._id
                },

                property: book.property,

                status: "approved",

                startDate: {
                    $lt: book.endDate
                },

                endDate: {
                    $gt: book.startDate
                }

            }).session(session);

            if (exist) {
                throw new ApiError(
                    409,
                    "Property is already booked for these dates"
                );
            }

            // 7. Approve booking

            book.status = "approved";
            book.approvedAt = new Date();

            await book.save({ session });

        });

    } finally {

        await session.endSession();
    }

    void notifyBooking(book);
    return res.status(200).json(
        new ApiResponse(
            200,
            book,
            "Booking approved successfully"
        )
    );
});



const rejectBooking = asyncHandler(async (req, res) => {

    const { bookingId } = req.params;

    const {
        rejectionReason = ""
    } = req.body || {};

    // Validate rejection reason

    if (
        typeof rejectionReason !== "string" ||
        rejectionReason.trim().length > 500
    ) {
        throw new ApiError(
            400,
            "Invalid rejection reason"
        );
    }

    // Verify booking and ownership

    const book = await getOwnerBooking(
        bookingId,
        req.user._id
    );

    // Reject booking

    book.status = "rejected";

    book.rejectionReason =
        rejectionReason.trim();

    book.rejectedAt = new Date();

    await book.save();

    void notifyBooking(book);
    return res.status(200).json(
        new ApiResponse(
            200,
            book,
            "Booking rejected successfully"
        )
    );
});


const cancelBooking = asyncHandler(async (req, res) => {

    const { bookingId } = req.params;

    const {
        cancellationReason = ""
    } = req.body || {};

    // 1. Validate booking ID

    if (!mongoose.isObjectIdOrHexString(bookingId)) {
        throw new ApiError(400, "Invalid booking ID");
    }

    // 2. Validate cancellation reason

    if (
        typeof cancellationReason !== "string" ||
        cancellationReason.trim().length > 500
    ) {
        throw new ApiError(
            400,
            "Invalid cancellation reason"
        );
    }

    // 3. Find booking

    const book = await Booking.findById(bookingId);

    if (!book) {
        throw new ApiError(404, "Booking not found");
    }

    // 4. Verify booking participants

    const isTenant =
        req.user.role === "tenant" &&
        book.tenant.equals(req.user._id);

    const isOwner =
        req.user.role === "owner" &&
        book.owner.equals(req.user._id);

    if (!isTenant && !isOwner) {
        throw new ApiError(
            403,
            "You cannot cancel this booking"
        );
    }

    // 5. Validate booking status

    if (
        !["pending", "approved"].includes(book.status)
    ) {
        throw new ApiError(
            409,
            `Cannot cancel a ${book.status} booking`
        );
    }

    // 6. Prevent cancellation after rental starts

    if (
        book.status === "approved" &&
        book.startDate <= getToday()
    ) {
        throw new ApiError(
            409,
            "Cannot cancel after rental period starts"
        );
    }

    // 7. Cancel booking

    book.status = "cancelled";

    book.cancellationReason =
        cancellationReason.trim();

    book.cancelledBy = req.user._id;

    book.cancelledAt = new Date();

    await book.save();

    void notifyBooking(book);
    return res.status(200).json(
        new ApiResponse(
            200,
            book,
            "Booking cancelled successfully"
        )
    );
});


const completeBooking = asyncHandler(async (req, res) => {

    const { bookingId } = req.params;

    // 1. Validate booking ID

    if (!mongoose.isObjectIdOrHexString(bookingId)) {
        throw new ApiError(400, "Invalid booking ID");
    }

    // 2. Find booking

    const book = await Booking.findById(bookingId);

    if (!book) {
        throw new ApiError(404, "Booking not found");
    }

    // 3. Verify ownership

    if (!book.owner.equals(req.user._id)) {
        throw new ApiError(
            403,
            "You cannot complete this booking"
        );
    }

    // 4. Validate booking status

    if (book.status !== "approved") {
        throw new ApiError(
            409,
            "Only approved bookings can be completed"
        );
    }

    // 5. Verify rental period has ended

    if (book.endDate > getToday()) {
        throw new ApiError(
            409,
            "Rental period has not ended yet"
        );
    }

    // 6. Complete booking

    book.status = "completed";

    book.completedAt = new Date();

    await book.save();

    void notifyBooking(book);
    return res.status(200).json(
        new ApiResponse(
            200,
            book,
            "Booking completed successfully"
        )
    );
});


export { createBooking , getMyBookings, getReceivedBookings, approveBooking, rejectBooking, cancelBooking, completeBooking };
