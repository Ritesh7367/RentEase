
import { asyncHandler } from "../utils/asyncHandler.js";
import { ApiError } from "../utils/apierror.js";
import { User } from "../models/user.model.js";
import jwt from "jsonwebtoken";

export const verifyJWT = asyncHandler(async (req, res, next) => {

    const header = req.header("Authorization");

    const token = req.cookies?.accessToken ||
        header?.match(/^Bearer\s+(\S+)$/i)?.[1];

    if (!token) {
        throw new ApiError(401, "Unauthorized request");
    }

    let decodedToken;

    try {
        decodedToken = jwt.verify(
            token,
            process.env.ACCESS_TOKEN_SECRET,
            { algorithms: ["HS256"] }
        );
    } catch (error) {

        if (error.name === "TokenExpiredError") {
            throw new ApiError(401, "Access token expired");
        }

        throw new ApiError(401, "Invalid access token");
    }

    if (!decodedToken?._id) {
        throw new ApiError(401, "Invalid token payload");
    }

    const user = await User.findById(decodedToken._id)
        .select("-password -refreshToken");

    if (!user) {
        throw new ApiError(401, "User not found");
    }

    if ((decodedToken.sessionVersion ?? 0) !== user.sessionVersion) {
        throw new ApiError(401, "Session expired. Sign in again.");
    }

    if (user.isBlocked) {
        throw new ApiError(403, "Your account has been blocked");
    }

    req.user = user;

    next();
});