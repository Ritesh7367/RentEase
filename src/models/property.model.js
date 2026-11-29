
import mongoose, { Schema } from "mongoose";

const imageSchema = new Schema({

    url: {
        type: String,
        required: true
    },

    publicId: {
        type: String,
        required: true
    }

}, { _id: false });


const propertySchema = new Schema({

    owner: {
        type: Schema.Types.ObjectId,
        ref: "User",
        required: true,
        index: true
    },

    title: {
        type: String,
        required: true,
        trim: true,
        minlength: 5,
        maxlength: 100
    },

    description: {
        type: String,
        required: true,
        trim: true,
        minlength: 20,
        maxlength: 2000
    },

    propertyType: {
        type: String,
        enum: [
            "room",
            "pg",
            "flat",
            "hostel",
            "house"
        ],
        required: true
    },

    rent: {
        type: Number,
        required: true,
        min: 1
    },

    securityDeposit: {
        type: Number,
        default: 0,
        min: 0
    },

    address: {

        street: {
            type: String,
            required: true,
            trim: true
        },

        city: {
            type: String,
            required: true,
            trim: true,
            lowercase: true
        },

        state: {
            type: String,
            required: true,
            trim: true,
            lowercase: true
        },

        pincode: {
            type: String,
            required: true,
            match: /^[1-9][0-9]{5}$/
        },

        landmark: {
            type: String,
            trim: true,
            default: ""
        }
    },

    location: {

        type: {
            type: String,
            enum: ["Point"]
        },

        coordinates: {
            type: [Number],
            default: undefined,

            validate: {
                validator: function (val) {

                    return val.length === 2 &&
                        val[0] >= -180 &&
                        val[0] <= 180 &&
                        val[1] >= -90 &&
                        val[1] <= 90;
                },

                message: "Invalid location coordinates"
            }
        }
    },

    images: {

        type: [imageSchema],

        validate: {
            validator: function (val) {

                return val.length >= 1 &&
                    val.length <= 8;
            },

            message: "Property must have 1 to 8 images"
        }
    },

    amenities: [{
        type: String,
        trim: true,
        lowercase: true
    }],

    furnishing: {
        type: String,
        enum: [
            "furnished",
            "semi-furnished",
            "unfurnished"
        ],
        required: true
    },

    preferredTenant: {
        type: String,
        enum: [
            "students",
            "working-professionals",
            "family",
            "any"
        ],
        default: "any"
    },

    capacity: {
        type: Number,
        required: true,
        min: 1,

        validate: {
            validator: Number.isInteger,
            message: "Capacity must be an integer"
        }
    },

    isAvailable: {
        type: Boolean,
        default: true
    },

    status: {
        type: String,
        enum: [
            "pending",
            "approved",
            "rejected"
        ],
        default: "pending"
    },

    rejectionReason: {
    type: String,
    trim: true,
    maxlength: 500,
    default: ""
    },

    reviewedBy: {
        type: Schema.Types.ObjectId,
        ref: "User"
    },

    reviewedAt: {
        type: Date
    },

}, { timestamps: true , optimisticConcurrency: true});


propertySchema.pre("validate", function () {

    const coords = this.location?.coordinates;
    const type = this.location?.type;

    if (coords !== undefined || type !== undefined) {

        if (type !== "Point" || coords?.length !== 2) {
            this.invalidate(
                "location",
                "Location requires Point and two coordinates"
            );
        }
    }
});


propertySchema.index({
    "address.city": 1,
    status: 1,
    isAvailable: 1,
    rent: 1
});

propertySchema.index({
    location: "2dsphere"
});

propertySchema.index({
    title: "text",
    description: "text"
});


export const Property = mongoose.model(
    "Property",
    propertySchema
);
