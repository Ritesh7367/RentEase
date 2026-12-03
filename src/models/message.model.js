
import mongoose, { Schema } from "mongoose";

const messageSchema = new Schema({

    conversation: {
        type: Schema.Types.ObjectId,
        ref: "Conversation",
        required: true
    },

    sender: {
        type: Schema.Types.ObjectId,
        ref: "User",
        required: true
    },

    receiver: {
        type: Schema.Types.ObjectId,
        ref: "User",
        required: true
    },

    content: {
        type: String,
        required: true,
        trim: true,
        minlength: 1,
        maxlength: 2000
    },

    clientMessageId: {
    type: String,
    trim: true,
    maxlength: 100,
    immutable: true
    },

    isRead: {
        type: Boolean,
        default: false
    },

    readAt: {
        type: Date,
        default: null
    }

}, {
    timestamps: true,
    optimisticConcurrency: true
});


messageSchema.pre("validate", function () {

    if (
        this.sender &&
        this.receiver &&
        this.sender.equals(this.receiver)
    ) {
        this.invalidate(
            "receiver",
            "Sender and receiver cannot be the same user"
        );
    }
});


messageSchema.index({
    conversation: 1,
    createdAt: -1,
    _id: -1
});


messageSchema.index({
    receiver: 1,
    isRead: 1,
    conversation: 1
});

messageSchema.index(
    {
        sender: 1,
        clientMessageId: 1
    },
    {
        unique: true,
        partialFilterExpression: {
            clientMessageId: {
                $type: "string"
            }
        }
    }
);


export const Message = mongoose.model(
    "Message",
    messageSchema
);
