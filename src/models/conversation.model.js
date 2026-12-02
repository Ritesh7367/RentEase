import mongoose, { Schema } from "mongoose";

const conversationSchema = new Schema({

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

    lastMessage: {
        type: Schema.Types.ObjectId,
        ref: "Message",
        default: null
    },

    lastMessageAt: {
        type: Date,
        default: null
    }

}, {
    timestamps: true,
    optimisticConcurrency: true
});


conversationSchema.pre("validate", function () {

    if (
        this.tenant &&
        this.owner &&
        this.tenant.equals(this.owner)
    ) {
        this.invalidate(
            "tenant",
            "Tenant and owner cannot be the same user"
        );
    }
});


conversationSchema.index(
    {
        tenant: 1,
        owner: 1,
        property: 1
    },
    {
        unique: true
    }
);


conversationSchema.index({
    tenant: 1,
    lastMessageAt: -1,
    _id: -1
});


conversationSchema.index({
    owner: 1,
    lastMessageAt: -1,
    _id: -1
});

conversationSchema.index({
    property: 1
});


export const Conversation = mongoose.model(
    "Conversation",
    conversationSchema
);
