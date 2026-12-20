import { notifyUser } from "../services/notifications.service.js";
import mongoose from "mongoose";
import { Review } from "../models/review.model.js";
import { Booking } from "../models/booking.model.js";
import { Property } from "../models/property.model.js";

import { asyncHandler } from "../utils/asyncHandler.js";
import { ApiError } from "../utils/apierror.js";
import { ApiResponse } from "../utils/ApiResponse.js";

const createReview=asyncHandler(async (req,res)=>{
    const{bookingId,rating,comment}=req.body || {}

    if(!mongoose.isObjectIdOrHexString(bookingId)){
        throw new ApiError(400,"invalid booking id")
    }

    if(!Number.isInteger(rating) || rating<1 || rating >5){
        throw new ApiError(400,"Rating must be an integer between 1 and 5")
    }

    if(typeof comment !== "string" || comment.trim().length<10 || comment.trim().length>1000){
        throw new ApiError(400,"comment must contain 10 to 1000 characters")
    }

    const booking=await Booking.findById(bookingId)

    if(!booking){
        throw new ApiError(404,"booking not found")
    }

    if(!booking.tenant.equals(req.user._id)){
        throw new ApiError(403,"you cannot review this booking")
    }

    if(booking.status !== "completed"){
        throw new ApiError(409,"only completed booking can review")
    }
    const prop=await Property.exists({_id:booking.property})

    if(!prop){
        throw new ApiError(404,"property not found")
    }
    
    const exist=await Review.exists({
        tenant:req.user._id,
        property:booking.property
    })

    if(exist){
        throw new ApiError(409,"you have already reviewed this property")
    }

    const review=await Review.create({
        tenant:req.user._id,
        property:booking.property,
        booking:booking._id,
        rating,
        comment:comment.trim()
    })

    void notifyUser(booking.owner,"New property review","A tenant reviewed your property. Open its details in RentEase to read the review.");
    res
    .status(201)
    .json(new ApiResponse(201,{_id: review._id,
                                tenant: review.tenant,
                                property: review.property,
                                booking: review.booking,
                                rating: review.rating,
                                comment: review.comment,
                                createdAt: review.createdAt
                            },"review submitted successfully")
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


const getPropertyReviews = asyncHandler(async (req, res) => {

    const { propertyId } = req.params;

    const {
        rating,
        sort = "latest"
    } = req.query;

    // 1. Validate property ID

    if (!mongoose.isObjectIdOrHexString(propertyId)) {
        throw new ApiError(
            400,
            "Invalid property ID"
        );
    }

    // 2. Validate query parameters

    if (
        typeof sort !== "string" ||
        (rating !== undefined &&
         typeof rating !== "string")
    ) {
        throw new ApiError(
            400,
            "Invalid query parameters"
        );
    }

    const { pnum, lmt, skip } =
        getPagination(req.query);

    // 3. Verify public property visibility

    const prop = await Property.findOne({
        _id: propertyId,
        status: "approved",
        isAvailable: true
    })
    .select("owner")
    .populate({
        path: "owner",
        select: "role isBlocked"
    })
    .lean();

    if (
        !prop ||
        !prop.owner ||
        prop.owner.isBlocked ||
        prop.owner.role !== "owner"
    ) {
        throw new ApiError(
            404,
            "Property not found"
        );
    }

    // 4. Create review filter

    const filter = {
        property: new mongoose.Types.ObjectId(propertyId),
        isHidden: false
    };

    const cond = { ...filter };

    if (rating !== undefined) {

        if (!/^[1-5]$/.test(rating)) {
            throw new ApiError(
                400,
                "Rating must be between 1 and 5"
            );
        }

        cond.rating = Number(rating);
    }

    // 5. Sorting options

    const sorts = new Map([

        ["latest", {
            createdAt: -1,
            _id: -1
        }],

        ["oldest", {
            createdAt: 1,
            _id: 1
        }],

        ["highest", {
            rating: -1,
            createdAt: -1,
            _id: -1
        }],

        ["lowest", {
            rating: 1,
            createdAt: -1,
            _id: -1
        }]
    ]);

    if (!sorts.has(sort)) {
        throw new ApiError(
            400,
            "Invalid sorting option"
        );
    }

    // 6. Fetch reviews and rating statistics

    const [reviews, total, stats] = await Promise.all([

        Review.find(cond)

            .populate({
                path: "tenant",
                select: "fullname username avtar"
            })

            .select(
                "tenant rating comment createdAt updatedAt"
            )

            .sort(sorts.get(sort))
            .skip(skip)
            .limit(lmt)
            .lean(),

        Review.countDocuments(cond),

        Review.aggregate([

            {
                $match: filter
            },

            {
                $group: {
                    _id: "$rating",
                    count: { $sum: 1 }
                }
            }
        ])
    ]);

    // 7. Calculate rating distribution

    const distribution = {
        1: 0,
        2: 0,
        3: 0,
        4: 0,
        5: 0
    };

    let totalReviews = 0;
    let totalRating = 0;

    for (const stat of stats) {

        distribution[stat._id] = stat.count;

        totalReviews += stat.count;

        totalRating += stat._id * stat.count;
    }

    const averageRating = totalReviews > 0
        ? Number((totalRating / totalReviews).toFixed(1))
        : 0;

    const pages = Math.ceil(total / lmt);

    // 8. Send response

    return res.status(200).json(
        new ApiResponse(
            200,
            {
                reviews,

                ratingSummary: {
                    averageRating,
                    totalReviews,
                    distribution
                },

                pagination: {
                    totalResults: total,
                    totalPages: pages,
                    currentPage: pnum,
                    limit: lmt,
                    hasNextPage: pnum < pages,
                    hasPrevPage: pnum > 1
                }
            },
            "Property reviews fetched successfully"
        )
    );
});


const getMyReviews = asyncHandler(async (req, res) => {

    const { pnum, lmt, skip } =
        getPagination(req.query);

    const filter = {
        tenant: req.user._id
    };

    const [reviews, total] = await Promise.all([

        Review.find(filter)

            .populate({
                path: "property",
                select: `
                    title propertyType address
                    rent images.url status
                    isAvailable
                `
            })

            .select("-__v -hiddenBy")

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
            "Your reviews fetched successfully"
        )
    );
});


const getOwnReview = async (rid, uid) => {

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

    if (!review.tenant.equals(uid)) {
        throw new ApiError(
            403,
            "You cannot modify this review"
        );
    }

    return review;
};


const updateReview = asyncHandler(async (req, res) => {

    const { reviewId } = req.params;

    const { rating, comment } = req.body || {};

    // 1. Verify review ownership

    const review = await getOwnReview(
        reviewId,
        req.user._id
    );

    // 2. Check whether any field is provided

    if (
        rating === undefined &&
        comment === undefined
    ) {
        throw new ApiError(
            400,
            "Provide rating or comment to update"
        );
    }

    // 3. Validate and update rating

    if (rating !== undefined) {

        if (
            !Number.isInteger(rating) ||
            rating < 1 ||
            rating > 5
        ) {
            throw new ApiError(
                400,
                "Rating must be an integer between 1 and 5"
            );
        }

        review.rating = rating;
    }

    // 4. Validate and update comment

    if (comment !== undefined) {

        if (
            typeof comment !== "string" ||
            comment.trim().length < 10 ||
            comment.trim().length > 1000
        ) {
            throw new ApiError(
                400,
                "Comment must contain 10 to 1000 characters"
            );
        }

        review.comment = comment.trim();
    }

    // 5. Save updated review

    await review.save();

    // 6. Send response

    return res.status(200).json(
        new ApiResponse(
            200,
            {
                _id: review._id,
                property: review.property,
                rating: review.rating,
                comment: review.comment,
                isHidden: review.isHidden,
                createdAt: review.createdAt,
                updatedAt: review.updatedAt
            },
            "Review updated successfully"
        )
    );
});


const deleteReview = asyncHandler(async (req, res) => {

    const { reviewId } = req.params;

    // 1. Verify review ownership

    const review = await getOwnReview(
        reviewId,
        req.user._id
    );

    if (review.isHidden) {
    throw new ApiError(
        403,
        "Hidden reviews cannot be deleted until moderation is resolved"
    );
}
    // 2. Delete review

    const deleted = await Review.findOneAndDelete({
        _id: review._id,
        tenant: req.user._id,
        isHidden: false,
        __v: review.__v
    });

    if (!deleted) {
        throw new ApiError(
            409,
            "Review was modified. Please try again"
        );
    }

    // 3. Send response

    return res.status(200).json(
        new ApiResponse(
            200,
            {},
            "Review deleted successfully"
        )
    );
});



export {
    createReview,
    updateReview,
    getMyReviews,
    getPropertyReviews,
    deleteReview
};