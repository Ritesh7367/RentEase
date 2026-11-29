import { ApiError } from "../utils/apierror.js";

export const authorizeRoles = (...roles) => {

    return (req, res, next) => {

        if (!req.user) {
            throw new ApiError(401, "Unauthorized request");
        }

        if (!roles.includes(req.user.role)) {
            throw new ApiError(
                403,
                "You do not have permission to perform this action"
            );
        }

        next();
    };
};