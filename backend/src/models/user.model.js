
import mongoose, { Schema } from "mongoose";
import jwt from "jsonwebtoken";
import bcrypt from "bcrypt";
import { randomUUID } from "node:crypto";

const Userschema = new Schema(
    {
        sessionVersion: {type: Number, default: 0},
        emailVerified: {type: Boolean, default: false},
        username: {
            type: String,
            required: true,
            unique: true,
            lowercase: true,
            trim: true,
            index: true
        },
        email: {
            type: String,
            required: true,
            unique: true,
            lowercase: true,
            trim: true
        },
        fullname: {
            type: String,
            required: true,
            trim: true,
            index: true
        },
        avtar: {
            type: String,
            default: ""
        },
        avtarPublicId: {
            type: String,
            default: ""
        },
        phone: {
            type: String,
            trim: true,
            default: ""
        },
        role: {
            type: String,
            enum: ["tenant", "owner", "admin"],
            default: "tenant",
            required: true
        },
        isBlocked: {
            type: Boolean,
            default: false
        },
        password: {
            type: String,
            required: [true, "Password is required"],
            minlength: 8
        },
        refreshToken: {
            type: String
        }
    },
    {
        timestamps: true,
        toJSON: {
            transform(doc, ret) {
                delete ret.sessionVersion;
                delete ret.password;
                delete ret.refreshToken;
                return ret;
            }
        }
    }
);

Userschema.pre("save", async function () {
    if (!this.isModified("password")) return;

    this.password = await bcrypt.hash(this.password, 10);
});

Userschema.methods.isPasswordCorrect = async function (password) {
    return await bcrypt.compare(password, this.password);
};

Userschema.methods.generateAccessToken = function () {
    return jwt.sign(
        {
            _id: this._id,
            sessionVersion: this.sessionVersion,
            email: this.email,
            username: this.username,
            fullname: this.fullname,
            role: this.role
        },
        process.env.ACCESS_TOKEN_SECRET,
        {
            expiresIn: process.env.ACCESS_TOKEN_EXPIRY
        }
    );
};

Userschema.methods.generateRefreshToken = function () {
    return jwt.sign(
        {
            _id: this._id,
            jti: randomUUID()
        },
        process.env.REFRESH_TOKEN_SECRET,
        {
            expiresIn: process.env.REFRESH_TOKEN_EXPIRY
        }
    );
};

export const User = mongoose.model("User", Userschema);
