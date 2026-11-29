
import mongoose, { Schema } from "mongoose";

const reviewSchema = new Schema({

    tenant: {
        type: Schema.Types.ObjectId,
        ref: "User",
        required: true
    },

    property: {
        type: Schema.Types.ObjectId,
        ref: "Property",
        required: true
    },

    booking: {
        type: Schema.Types.ObjectId,
        ref: "Booking",
        required: true
    },

    rating: {
        type: Number,
        required: true,
        min: 1,
        max: 5,
        validate: {
            validator: Number.isInteger,
            message: "Rating must be an integer"
        }
    },

    comment: {
        type: String,
        required: true,
        trim: true,
        minlength: 10,
        maxlength: 1000
    },

    isHidden: {
        type: Boolean,
        default: false
    },

    hiddenReason: {
        type: String,
        trim: true,
        maxlength: 500,
        default: ""
    },

    hiddenBy: {
        type: Schema.Types.ObjectId,
        ref: "User"
    },

    hiddenAt: {
        type: Date
    }

}, {
    timestamps: true,
    optimisticConcurrency: true
});

reviewSchema.index(
    { tenant: 1, property: 1 },
    { unique: true }
);

reviewSchema.index({
    property: 1,
    isHidden: 1,
    createdAt: -1
});

reviewSchema.index({
    tenant: 1,
    createdAt: -1
});

export const Review = mongoose.model(
    "Review",
    reviewSchema
);
