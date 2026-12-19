
import mongoose, { Schema } from "mongoose";

const bookingSchema = new Schema({

    tenant: {
        type: Schema.Types.ObjectId,
        ref: "User",
        required: true
    },

    owner: {
        type: Schema.Types.ObjectId,
        ref: "User",
        required: true
    },

    property: {
        type: Schema.Types.ObjectId,
        ref: "Property",
        required: true
    },

    startDate: {
        type: Date,
        required: true
    },

    endDate: {
        type: Date,
        required: true
    },

    monthlyRent: {
        type: Number,
        required: true,
        min: 1
    },

    securityDeposit: {
        type: Number,
        default: 0,
        min: 0
    },

    occupants: {
        type: Number,
        required: true,
        min: 1,

        validate: {
            validator: Number.isInteger,
            message: "Occupants must be an integer"
        }
    },

    message: {
        type: String,
        trim: true,
        maxlength: 500,
        default: ""
    },

    status: {
        type: String,
        enum: [
            "pending",
            "approved",
            "rejected",
            "cancelled",
            "completed"
        ],
        default: "pending"
    },

    rejectionReason: {
        type: String,
        trim: true,
        maxlength: 500,
        default: ""
    },

    cancellationReason: {
        type: String,
        trim: true,
        maxlength: 500,
        default: ""
    },

    cancelledBy: {
        type: Schema.Types.ObjectId,
        ref: "User"
    },

    approvedAt: {
        type: Date
    },

    rejectedAt: {
        type: Date
    },

    cancelledAt: {
        type: Date
    },

    completedAt: {
        type: Date
    },

    bookingVersion: {
        type: Number,
        default: 0,
        select: false
    },

}, {
    timestamps: true,
    optimisticConcurrency: true
});


// Date and user validation

bookingSchema.pre("validate", function () {

    if (
        this.startDate &&
        this.endDate &&
        this.endDate <= this.startDate
    ) {
        this.invalidate(
            "endDate",
            "End date must be after start date"
        );
    }

    if (
        this.tenant &&
        this.owner &&
        this.tenant.equals(this.owner)
    ) {
        this.invalidate(
            "tenant",
            "Owner cannot book their own property"
        );
    }
});


// Indexes

bookingSchema.index({
    tenant: 1,
    status: 1,
    createdAt: -1
});

bookingSchema.index({
    owner: 1,
    status: 1,
    createdAt: -1
});

bookingSchema.index({
    property: 1,
    status: 1,
    startDate: 1,
    endDate: 1
});


export const Booking = mongoose.model(
    "Booking",
    bookingSchema
);
