import { ApiError } from "../utils/apierror.js";

export const authorizeRoles = (...roles) => {
    return (req, res, next) => {

        if (!req.user) {
            throw new ApiError(401, "Unauthorized access");
        }

        if (!roles.includes(req.user.role)) {
            throw new ApiError(403, "Access denied");
        }

        next();
    };
};