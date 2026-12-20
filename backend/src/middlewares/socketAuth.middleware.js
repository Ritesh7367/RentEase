
import jwt from "jsonwebtoken";
import mongoose from "mongoose";
import { User } from "../models/user.model.js";


const verifySocketJWT = async (socket, next) => {

    try {

        // 1. Extract access token

        const auth = socket.handshake.auth?.token;

        const header =
            socket.handshake.headers.authorization;

        const token = auth ||
            header?.match(/^Bearer\s+(\S+)$/i)?.[1];

        if (
            typeof token !== "string" ||
            !token.trim()
        ) {
            return next(
                new Error("Unauthorized connection")
            );
        }

        // 2. Verify JWT

        const decoded = jwt.verify(
            token,
            process.env.ACCESS_TOKEN_SECRET,
            {
                algorithms: ["HS256"]
            }
        );

        if (
            !Number.isFinite(decoded?.exp) ||
            decoded.exp * 1000 <= Date.now()
        ) {
            return next(
                new Error("Invalid or expired access token")
            );
        }

        if (
            !mongoose.isObjectIdOrHexString(
                decoded?._id
            )
        ) {
            return next(
                new Error("Invalid access token")
            );
        }

        // 3. Find user

        const user = await User.findById(
            decoded._id
        ).select(
            "_id username fullname role isBlocked sessionVersion"
        );

        if (!user) {
            return next(
                new Error("User not found")
            );
        }

        if ((decoded.sessionVersion ?? 0) !== user.sessionVersion) return next(new Error("Session expired"));
        socket.data.sessionVersion = user.sessionVersion;

        // 4. Check blocked status

        if (user.isBlocked) {
            return next(
                new Error("Account is blocked")
            );
        }

        // 5. Verify role

        if (
            !["tenant", "owner"].includes(user.role)
        ) {
            return next(
                new Error("Socket access denied")
            );
        }

        // 6. Attach authenticated user

        socket.data.user = {
            _id: user._id.toString(),
            username: user.username,
            fullname: user.fullname,
            role: user.role
        };

        socket.data.expiresAt = decoded.exp * 1000;

        next();

    } catch (error) {

        next(
            new Error("Invalid or expired access token")
        );
    }
};


export { verifySocketJWT };
