import { notifyListing } from "../services/notifications.service.js";
import mongoose from "mongoose";
import fs from "node:fs/promises";
import { Booking } from "../models/booking.model.js";
import { Property } from "../models/property.model.js";
import { Conversation } from "../models/conversation.model.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { ApiError } from "../utils/apierror.js";
import { ApiResponse } from "../utils/ApiResponse.js";
import { uploadOnCloudinary, deleteFromCloudinary } from "../utils/cloudinary.js";


// Helper functions

const isEmpty = (val) => {
    return typeof val !== "string" || !val.trim();
};

const parseJSON = (val, field) => {
    if (typeof val !== "string") {
        return val;
    }
    try {
        return JSON.parse(val);
    } catch (error) {
        throw new ApiError(400, `Invalid ${field} format`);
    }
};

const cleanFiles = async (files) => {

    await Promise.allSettled(
        files.map(file => fs.unlink(file.path))
    );
};

const cleanImages = async (images) => {

    await Promise.allSettled(
        images.map(img =>
            deleteFromCloudinary(img.publicId)
        )
    );
};


const readNumber = (val, field) => {

    if (
        (typeof val !== "string" &&
         typeof val !== "number") ||
        String(val).trim() === ""
    ) {
        throw new ApiError(400, `Invalid ${field}`);
    }

    const num = Number(val);

    if (!Number.isFinite(num)) {
        throw new ApiError(400, `Invalid ${field}`);
    }

    return num;
};


const getRatingStages = () => {

    return [

        {
            $lookup: {

                from: "reviews",

                let: {
                    pid: "$_id"
                },

                pipeline: [

                    {
                        $match: {

                            isHidden: false,

                            $expr: {
                                $eq: [
                                    "$property",
                                    "$$pid"
                                ]
                            }
                        }
                    },

                    {
                        $group: {

                            _id: null,

                            averageRating: {
                                $avg: "$rating"
                            },

                            totalReviews: {
                                $sum: 1
                            }
                        }
                    }
                ],

                as: "ratingData"
            }
        },

        {
            $addFields: {

                averageRating: {

                    $round: [

                        {
                            $ifNull: [

                                {
                                    $arrayElemAt: [
                                        "$ratingData.averageRating",
                                        0
                                    ]
                                },

                                0
                            ]
                        },

                        1
                    ]
                },

                totalReviews: {

                    $ifNull: [

                        {
                            $arrayElemAt: [
                                "$ratingData.totalReviews",
                                0
                            ]
                        },

                        0
                    ]
                }
            }
        },

        {
            $project: {
                ratingData: 0
            }
        }
    ];
};

const getPublicProjection = () => {

    return {

        title: 1,
        description: 1,
        propertyType: 1,
        rent: 1,
        securityDeposit: 1,
        address: 1,
        location: 1,

        "images.url": 1,

        amenities: 1,
        furnishing: 1,
        preferredTenant: 1,
        capacity: 1,
        isAvailable: 1,
        status: 1,

        createdAt: 1,
        updatedAt: 1,

        averageRating: 1,
        totalReviews: 1,

        "owner._id": 1,
        "owner.fullname": 1,
        "owner.username": 1,
        "owner.avtar": 1
    };
};


// 1. Add property

const addProperty = asyncHandler(async (req, res) => {

    const files = req.files || [];
    const images = [];

    let property;

    try {

        const {
            title,
            description,
            propertyType,
            rent,
            securityDeposit = 0,
            address,
            location,
            amenities = [],
            furnishing,
            preferredTenant = "any",
            capacity
        } = req.body;

        // Required fields validation

        if (
            [
                title,
                description,
                propertyType,
                furnishing
            ].some(isEmpty)
        ) {
            throw new ApiError(
                400,
                "All required fields must be filled"
            );
        }

        if (files.length < 1 || files.length > 8) {
            throw new ApiError(
                400,
                "Upload 1 to 8 property images"
            );
        }
        // Convert multipart data
        const addr = parseJSON(address, "address");
        const amens = parseJSON(amenities,"amenities");
        const loc = location === undefined?undefined:parseJSON(location, "location");

        // Address validation

        if (
            !addr ||
            typeof addr !== "object" ||
            Array.isArray(addr) ||
            [
                addr.street,
                addr.city,
                addr.state,
                addr.pincode
            ].some(isEmpty)
        ) { 
            throw new ApiError(400, "Complete address is required"); 
        }

        // Amenities validation

        if (
            !Array.isArray(amens) ||
            amens.some(isEmpty)
        ) {
            throw new ApiError(400, "Amenities must be an array of strings");
        }

        if (isEmpty(preferredTenant)) {
            throw new ApiError(400,"Invalid preferred tenant");
        }

        // Prepare property document

        property = new Property({
            owner: req.user._id,
            title: title.trim(),
            description: description.trim(),
            propertyType: propertyType.trim().toLowerCase(),
            rent: readNumber(rent, "rent"),
            securityDeposit: readNumber(securityDeposit,"security deposit"),
            address: {
                street: addr.street.trim(),
                city: addr.city.trim().toLowerCase(),
                state: addr.state.trim().toLowerCase(),
                pincode: addr.pincode.trim(),
                landmark: addr.landmark || ""
            },
            location: loc,
            amenities: [
                ...new Set(
                    amens.map(item =>
                        item.trim().toLowerCase()
                    )
                )
            ],
            furnishing:furnishing.trim().toLowerCase(),
            preferredTenant:preferredTenant.trim().toLowerCase(),
            capacity: readNumber(capacity, "capacity"),
            isAvailable: true,
            status: "pending"
        });

        // Validate before uploading images

        await property.validate(
            null,
            { pathsToSkip: ["images"] }
        );

        // Upload images to Cloudinary

        for (const file of files) {

            const img = await uploadOnCloudinary(
                file.path,
                "rentease/properties"
            );

            if (!img?.secure_url || !img?.public_id) {
                throw new ApiError(
                    502,
                    "Property image upload failed"
                );
            }

            images.push({
                url: img.secure_url,
                publicId: img.public_id
            });
        }

        // Save property

        property.images = images;
        await property.save();

    } 
    catch (error) {
        // Remove uploaded images if operation fails
        await cleanImages(images);
        throw error;
    } 
    finally {
        // Remove remaining temporary files
        await cleanFiles(files);
    }
    void notifyListing(property);
    return res.status(201).json(
        new ApiResponse(
            201,
            property,
            "Property added successfully. Awaiting admin approval"
        )
    );
});



const getAllProperties = asyncHandler(async (req, res) => {

    const {
        search,
        city,
        state,
        minRent,
        maxRent,
        propertyType,
        amenities,
        furnishing,
        preferredTenant,
        capacity,
        sort = "latest",
        page = "1",
        limit = "10"
    } = req.query;

    const params = [
        search,
        city,
        state,
        minRent,
        maxRent,
        propertyType,
        amenities,
        furnishing,
        preferredTenant,
        capacity,
        sort,
        page,
        limit
    ];

    if (
        params.some(val =>
            val !== undefined &&
            typeof val !== "string"
        )
    ) {
        throw new ApiError(400, "Invalid query parameters");
    }

    const filter = {
        status: "approved",
        isAvailable: true
    };

    // 1. Keyword search

    if (search?.trim()) {

        filter.$text = {
            $search: search.trim()
        };
    }

    // 2. Location filters

    if (city?.trim()) {
        filter["address.city"] =
            city.trim().toLowerCase();
    }

    if (state?.trim()) {
        filter["address.state"] =
            state.trim().toLowerCase();
    }

    // 3. Rent range

    if (minRent !== undefined ||
        maxRent !== undefined) {

        filter.rent = {};

        if (minRent !== undefined) {

            const min = readNumber(
                minRent,
                "minimum rent"
            );

            if (min < 0) {
                throw new ApiError(
                    400,
                    "Minimum rent cannot be negative"
                );
            }

            filter.rent.$gte = min;
        }

        if (maxRent !== undefined) {

            const max = readNumber(
                maxRent,
                "maximum rent"
            );

            if (max < 0) {
                throw new ApiError(
                    400,
                    "Maximum rent cannot be negative"
                );
            }

            filter.rent.$lte = max;
        }

        if (
            filter.rent.$gte !== undefined &&
            filter.rent.$lte !== undefined &&
            filter.rent.$gte > filter.rent.$lte
        ) {
            throw new ApiError(
                400,
                "Minimum rent cannot exceed maximum rent"
            );
        }
    }

    // 4. Property type

    if (propertyType?.trim()) {

        const type = propertyType.trim().toLowerCase();

        const types = [
            "room",
            "pg",
            "flat",
            "hostel",
            "house"
        ];

        if (!types.includes(type)) {
            throw new ApiError(
                400,
                "Invalid property type"
            );
        }

        filter.propertyType = type;
    }

    // 5. Amenities

    if (amenities?.trim()) {

        const amens = amenities
            .split(",")
            .map(item => item.trim().toLowerCase())
            .filter(Boolean);

        if (amens.length) {

            filter.amenities = {
                $all: [...new Set(amens)]
            };
        }
    }

    // 6. Furnishing

    if (furnishing?.trim()) {

        const furn = furnishing.trim().toLowerCase();

        const types = [
            "furnished",
            "semi-furnished",
            "unfurnished"
        ];

        if (!types.includes(furn)) {
            throw new ApiError(
                400,
                "Invalid furnishing type"
            );
        }

        filter.furnishing = furn;
    }

    // 7. Preferred tenant

    if (preferredTenant?.trim()) {

        const pref = preferredTenant
            .trim()
            .toLowerCase();

        const types = [
            "students",
            "working-professionals",
            "family",
            "any"
        ];

        if (!types.includes(pref)) {
            throw new ApiError(
                400,
                "Invalid preferred tenant"
            );
        }

        filter.preferredTenant = {
            $in: [pref, "any"]
        };
    }

    // 8. Minimum capacity

    if (capacity !== undefined) {

        const cap = readNumber(capacity, "capacity");

        if (!Number.isInteger(cap) || cap < 1) {
            throw new ApiError(
                400,
                "Invalid capacity"
            );
        }

        filter.capacity = {
            $gte: cap
        };
    }

    // 9. Sorting

    let order;

    switch (sort) {

        case "latest":
            order = { createdAt: -1, _id: -1 };
            break;

        case "oldest":
            order = { createdAt: 1, _id: 1 };
            break;

        case "rent-low":
            order = { rent: 1, _id: 1 };
            break;

        case "rent-high":
            order = { rent: -1, _id: -1 };
            break;

        default:
            throw new ApiError(
                400,
                "Invalid sorting option"
            );
    }

    // 10. Pagination

    const pnum = readNumber(page, "page");
    const lmt = readNumber(limit, "limit");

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
        throw new ApiError(400, "Page number too large");
    }

    // 11. Aggregation pipeline

    const result = await Property.aggregate([

        {
            $match: filter
        },

        {
            $lookup: {
                from: "users",
                localField: "owner",
                foreignField: "_id",
                as: "owner"
            }
        },

        {
            $unwind: "$owner"
        },

        {
            $match: {
                "owner.isBlocked": false,
                "owner.role": "owner"
            }
        },

        {
            $project: getPublicProjection()
        },

        {
            $facet: {

                properties: [

                    {
                        $sort: order
                    },

                    {
                        $skip: skip
                    },

                    {
                        $limit: lmt
                    },

                    ...getRatingStages()
                ],

                totalCount: [
                    {
                        $count: "total"
                    }
                ]
            }
        }
    ]);

    const properties = result[0]?.properties || [];

    const total = result[0]?.totalCount[0]?.total || 0;

    const pages = Math.ceil(total / lmt);

    return res.status(200).json(
        new ApiResponse(
            200,
            {
                properties,
                pagination: {
                    totalProperties: total,
                    currentPage: pnum,
                    totalPages: pages,
                    limit: lmt,
                    hasNextPage: pnum < pages,
                    hasPrevPage: pnum > 1
                }
            },
            "Properties fetched successfully"
        )
    );
});



const getSingleProperty = asyncHandler(async (req, res) => {

    const { propertyId } = req.params;

    if (!mongoose.isObjectIdOrHexString(propertyId)) {
        throw new ApiError(400, "Invalid property ID");
    }

    const result = await Property.aggregate([

        {
            $match: {
                _id: new mongoose.Types.ObjectId(propertyId),
                status: "approved",
                isAvailable: true
            }
        },

        {
            $lookup: {
                from: "users",
                localField: "owner",
                foreignField: "_id",
                as: "owner"
            }
        },

        {
            $unwind: "$owner"
        },

        {
            $match: {
                "owner.isBlocked": false,
                "owner.role": "owner"
            }
        },

        ...getRatingStages(),

        {
            $project: getPublicProjection()
        }
    ]);

    const property = result[0];

    if (!property) {
        throw new ApiError(404, "Property not found");
    }

    return res.status(200).json(
        new ApiResponse(
            200,
            property,
            "Property fetched successfully"
        )
    );
});



const getMyProperties = asyncHandler(async (req, res) => {

    const {
        status,
        page = "1",
        limit = "10"
    } = req.query;

    if (
        [status, page, limit].some(val =>
            val !== undefined &&
            typeof val !== "string"
        )
    ) {
        throw new ApiError(400, "Invalid query parameters");
    }

    const filter = {
        owner: req.user._id
    };

    if (status !== undefined) {

        const stat = status.trim().toLowerCase();

        const types = [
            "pending",
            "approved",
            "rejected"
        ];

        if (!types.includes(stat)) {
            throw new ApiError(400, "Invalid property status");
        }

        filter.status = stat;
    }

    const pnum = readNumber(page, "page");
    const lmt = readNumber(limit, "limit");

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
        throw new ApiError(400, "Page number too large");
    }

    const [properties, total] = await Promise.all([

        Property.find(filter)
            .select("-__v -images.publicId")
            .sort({ createdAt: -1, _id: -1 })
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
                properties,

                pagination: {
                    totalProperties: total,
                    currentPage: pnum,
                    totalPages: pages,
                    limit: lmt,
                    hasNextPage: pnum < pages,
                    hasPrevPage: pnum > 1
                }
            },
            "Your properties fetched successfully"
        )
    );
});


const updateProperty = asyncHandler(async (req, res) => {

    const { propertyId } = req.params;

    const files = req.files || [];
    const images = [];

    let property;
    let removed = [];

    try {

        if (!mongoose.isObjectIdOrHexString(propertyId)) {
            throw new ApiError(400, "Invalid property ID");
        }

        property = await Property.findById(propertyId);

        if (!property) {
            throw new ApiError(404, "Property not found");
        }

        // Verify ownership

        if (!property.owner.equals(req.user._id)) {
            throw new ApiError(
                403,
                "You cannot update this property"
            );
        }

        const body = req.body || {};

        let changed = false;

        // 1. Update string fields

        const fields = [
            "title",
            "description",
            "propertyType",
            "furnishing",
            "preferredTenant"
        ];

        for (const field of fields) {

            if (body[field] === undefined) {
                continue;
            }

            if (isEmpty(body[field])) {
                throw new ApiError(
                    400,
                    `Invalid ${field}`
                );
            }

            let val = body[field].trim();

            if (
                field !== "title" &&
                field !== "description"
            ) {
                val = val.toLowerCase();
            }

            if (property[field] !== val) {

                property[field] = val;
                changed = true;
            }
        }

        // 2. Update numeric fields

        const nums = [
            "rent",
            "securityDeposit",
            "capacity"
        ];

        for (const field of nums) {

            if (body[field] === undefined) {
                continue;
            }

            const val = readNumber(
                body[field],
                field
            );

            if (property[field] !== val) {

                property[field] = val;
                changed = true;
            }
        }

        // 3. Update address

        if (body.address !== undefined) {

            const addr = parseJSON(
                body.address,
                "address"
            );

            if (
                !addr ||
                typeof addr !== "object" ||
                Array.isArray(addr)
            ) {
                throw new ApiError(
                    400,
                    "Invalid address"
                );
            }

            const keys = [
                "street",
                "city",
                "state",
                "pincode",
                "landmark"
            ];

            for (const key of keys) {

                if (addr[key] === undefined) {
                    continue;
                }

                if (
                    typeof addr[key] !== "string" ||
                    (key !== "landmark" &&
                     isEmpty(addr[key]))
                ) {
                    throw new ApiError(
                        400,
                        `Invalid ${key}`
                    );
                }

                let val = addr[key].trim();

                if (
                    key === "city" ||
                    key === "state"
                ) {
                    val = val.toLowerCase();
                }

                if (property.address[key] !== val) {

                    property.address[key] = val;
                    changed = true;
                }
            }
        }

        // 4. Update location

        if (body.location !== undefined) {

            const loc = parseJSON(
                body.location,
                "location"
            );

            if (
                !loc ||
                loc.type !== "Point" ||
                !Array.isArray(loc.coordinates) ||
                loc.coordinates.length !== 2 ||
                !loc.coordinates.every(Number.isFinite)
            ) {
                throw new ApiError(
                    400,
                    "Invalid location"
                );
            }

            property.location = {
                type: "Point",
                coordinates: loc.coordinates
            };

            changed = true;
        }

        // 5. Update amenities

        if (body.amenities !== undefined) {

            const amens = parseJSON(
                body.amenities,
                "amenities"
            );

            if (
                !Array.isArray(amens) ||
                amens.some(isEmpty)
            ) {
                throw new ApiError(
                    400,
                    "Invalid amenities"
                );
            }

            property.amenities = [
                ...new Set(
                    amens.map(item =>
                        item.trim().toLowerCase()
                    )
                )
            ];

            changed = true;
        }

        // 6. Update availability

        if (body.isAvailable !== undefined) {

            const val = body.isAvailable;

            if (val === true || val === "true") {

                property.isAvailable = true;

            } else if (
                val === false ||
                val === "false"
            ) {

                property.isAvailable = false;

            } else {

                throw new ApiError(
                    400,
                    "Invalid availability value"
                );
            }
        }

        // 7. Remove existing images

        if (body.removeImages !== undefined) {

            const urls = parseJSON(
                body.removeImages,
                "removeImages"
            );

            if (
                !Array.isArray(urls) ||
                urls.some(isEmpty)
            ) {
                throw new ApiError(
                    400,
                    "Invalid removeImages format"
                );
            }

            const existing = new Set(
                property.images.map(img => img.url)
            );

            if (urls.some(url => !existing.has(url))) {
                throw new ApiError(
                    400,
                    "Image does not belong to this property"
                );
            }

            removed = property.images.filter(img =>
                urls.includes(img.url)
            );

            property.images = property.images.filter(img =>
                !urls.includes(img.url)
            );

            if (removed.length > 0) {
                changed = true;
            }
        }

        // 8. Validate final image count

        const count =
            property.images.length + files.length;

        if (count < 1 || count > 8) {
            throw new ApiError(
                400,
                "Property must have 1 to 8 images"
            );
        }

        // 9. Reset approval status

       if (changed || files.length > 0) {

            property.status = "pending";

            property.rejectionReason = "";

            property.reviewedBy = undefined;

            property.reviewedAt = undefined;
        }

        // Validate before uploading

        await property.validate(
            null,
            { pathsToSkip: ["images"] }
        );

        // 10. Upload new images

        for (const file of files) {

            const img = await uploadOnCloudinary(
                file.path,
                "rentease/properties"
            );

            if (!img?.secure_url || !img?.public_id) {
                throw new ApiError(
                    502,
                    "Property image upload failed"
                );
            }

            images.push({
                url: img.secure_url,
                publicId: img.public_id
            });
        }

        property.images.push(...images);

        // 11. Save updated property

        await property.save();

    } catch (error) {

        // Remove newly uploaded images on failure

        await cleanImages(images);

        throw error;

    } finally {

        await cleanFiles(files);
    }

    // Delete old images only after successful save

    await cleanImages(removed);

    return res.status(200).json(
        new ApiResponse(
            200,
            property,
            "Property updated successfully"
        )
    );
});


const deleteProperty = asyncHandler(async (req, res) => {

    const { propertyId } = req.params;

    // Validate property ID

    if (!mongoose.isObjectIdOrHexString(propertyId)) {
        throw new ApiError(400, "Invalid property ID");
    }

    // Find property

    const property = await Property.findById(propertyId);

    if (!property) {
        throw new ApiError(404, "Property not found");
    }

    // Verify ownership

    if (!property.owner.equals(req.user._id)) {
        throw new ApiError(
            403,
            "You cannot delete this property"
        );
    }

    // Active booking verification will be added later

    
const session = await mongoose.startSession();

let deleted;

try {

    await session.withTransaction(async () => {

        // Lock property document

        const prop = await Property.findOneAndUpdate(

            {
                _id: propertyId,
                owner: req.user._id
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
                "Property is no longer available"
            );
        }

        // Check booking history

        const exist = await Booking.exists({
            property: prop._id
        }).session(session);

        if (exist) {
            throw new ApiError(
                409,
                "Cannot delete property with booking history. Mark it unavailable instead."
            );
        }

        // Check conversation history

        const chat = await Conversation.exists({
            property: prop._id
        }).session(session);

        if (chat) {
            throw new ApiError(
                409,
                "Cannot delete property with conversation history. Mark it unavailable instead."
            );
        }

        // Delete property

        deleted = await Property.findOneAndDelete(
            {
                _id: prop._id,
                owner: req.user._id
            },
            {
                session
            }
        );

        if (!deleted) {
            throw new ApiError(
                409,
                "Property could not be deleted"
            );
        }

    });

} finally {

    await session.endSession();
}


    // Delete property images from Cloudinary

    await cleanImages(deleted.images);

    return res.status(200).json(
        new ApiResponse(
            200,
            {},
            "Property deleted successfully"
        )
    );
});



const getNearbyProperties = asyncHandler(async (req, res) => {

    const {
        latitude,
        longitude,
        radius = "5",
        minRent,
        maxRent,
        propertyType,
        furnishing,
        amenities,
        capacity,
        page = "1",
        limit = "10"
    } = req.query;

    // 1. Validate query parameters

    const params = [
        latitude,
        longitude,
        radius,
        minRent,
        maxRent,
        propertyType,
        furnishing,
        amenities,
        capacity,
        page,
        limit
    ];

    if (params.some(val =>
        val !== undefined &&
        typeof val !== "string"
    )) {
        throw new ApiError(
            400,
            "Invalid query parameters"
        );
    }

    // 2. Validate coordinates

    const lat = readNumber(latitude, "latitude");

    const lng = readNumber(longitude, "longitude");

    if (
        lat < -90 || lat > 90 ||
        lng < -180 || lng > 180
    ) {
        throw new ApiError(
            400,
            "Invalid location coordinates"
        );
    }

    // 3. Validate search radius

    const dist = readNumber(radius, "radius");

    if (dist <= 0 || dist > 50) {

        throw new ApiError(
            400,
            "Radius must be between 0 and 50 km"
        );
    }

    // 4. Basic property filters

    const filter = {
        status: "approved",
        isAvailable: true
    };

    // 5. Rent filter

    if (
        minRent !== undefined ||
        maxRent !== undefined
    ) {

        filter.rent = {};

        if (minRent !== undefined) {

            const min = readNumber(
                minRent,
                "minRent"
            );

            if (min < 0) {
                throw new ApiError(
                    400,
                    "Invalid minimum rent"
                );
            }

            filter.rent.$gte = min;
        }

        if (maxRent !== undefined) {

            const max = readNumber(
                maxRent,
                "maxRent"
            );

            if (max < 0) {
                throw new ApiError(
                    400,
                    "Invalid maximum rent"
                );
            }

            filter.rent.$lte = max;
        }

        if (
            filter.rent.$gte !== undefined &&
            filter.rent.$lte !== undefined &&
            filter.rent.$gte > filter.rent.$lte
        ) {
            throw new ApiError(
                400,
                "Minimum rent cannot exceed maximum rent"
            );
        }
    }

    // 6. Property type filter

    if (propertyType !== undefined) {

        const type = propertyType
            .trim()
            .toLowerCase();

        const types = [
            "room",
            "pg",
            "flat",
            "hostel",
            "house"
        ];

        if (!types.includes(type)) {

            throw new ApiError(
                400,
                "Invalid property type"
            );
        }

        filter.propertyType = type;
    }

    // 7. Furnishing filter

    if (furnishing !== undefined) {

        const furn = furnishing
            .trim()
            .toLowerCase();

        const types = [
            "furnished",
            "semi-furnished",
            "unfurnished"
        ];

        if (!types.includes(furn)) {

            throw new ApiError(
                400,
                "Invalid furnishing type"
            );
        }

        filter.furnishing = furn;
    }

    // 8. Amenities filter

    if (amenities !== undefined) {

        const items = amenities
            .split(",")
            .map(val => val.trim().toLowerCase())
            .filter(Boolean);

        if (items.length > 0) {

            filter.amenities = {
                $all: [...new Set(items)]
            };
        }
    }

    // 9. Capacity filter

    if (capacity !== undefined) {

        const cap = readNumber(
            capacity,
            "capacity"
        );

        if (!Number.isSafeInteger(cap) || cap < 1) {

            throw new ApiError(
                400,
                "Invalid capacity"
            );
        }

        filter.capacity = {
            $gte: cap
        };
    }

    // 10. Pagination

    const pnum = readNumber(page, "page");

    const lmt = readNumber(limit, "limit");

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

    // 11. Geospatial aggregation

    const result = await Property.aggregate([

        {
            $geoNear: {

                near: {
                    type: "Point",
                    coordinates: [lng, lat]
                },

                key: "location",

                distanceField: "distance",

                maxDistance: dist * 1000,

                spherical: true,

                query: filter
            }
        },

        // Fetch property owner

        {
            $lookup: {
                from: "users",
                localField: "owner",
                foreignField: "_id",
                as: "owner"
            }
        },

        {
            $unwind: "$owner"
        },

        // Exclude blocked owners

        {
            $match: {
                "owner.isBlocked": false,
                "owner.role": "owner"
            }
        },

        // Return only public fields

        {
            $project: {

                ...getPublicProjection(),

                distance: 1
            }
        },

        // Pagination and total count

        {
            $facet: {

                properties: [

                    {
                        $sort: {
                            distance: 1,
                            _id: 1
                        }
                    },

                    {
                        $skip: skip
                    },

                    {
                        $limit: lmt
                    },

                    ...getRatingStages(),

                    {
                        $addFields: {

                            distanceKm: {
                                $round: [
                                    {
                                        $divide: [
                                            "$distance",
                                            1000
                                        ]
                                    },
                                    2
                                ]
                            }
                        }
                    },

                    {
                        $project: {
                            distance: 0
                        }
                    }
                ],

                totalCount: [
                    {
                        $count: "total"
                    }
                ]
            }
        }
    ]);

    const data = result[0];

    const total = data.totalCount[0]?.total || 0;

    const pages = Math.ceil(total / lmt);

    // 12. Return response

    return res.status(200).json(
        new ApiResponse(
            200,
            {
                properties: data.properties,

                searchLocation: {
                    latitude: lat,
                    longitude: lng,
                    radiusKm: dist
                },

                pagination: {
                    totalProperties: total,
                    totalPages: pages,
                    currentPage: pnum,
                    limit: lmt,
                    hasNextPage: pnum < pages,
                    hasPrevPage: pnum > 1
                }
            },
            "Nearby properties fetched successfully"
        )
    );
});





export { addProperty, getAllProperties,getSingleProperty, getMyProperties ,updateProperty, deleteProperty,getNearbyProperties};
