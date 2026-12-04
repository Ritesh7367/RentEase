
import multer from "multer";
import { ApiError } from "../utils/apierror.js";

const errorHandler = (err, req, res, next) => {

    if (res.headersSent) {
        return next(err);
    }

    let error = err;

    // Multer errors
    if (err instanceof multer.MulterError) {

        if (err.code === "LIMIT_FILE_SIZE") {
            error = new ApiError(
                413,
                "Image size cannot exceed 5 MB"
            );
        }

        else if (err.code === "LIMIT_FILE_COUNT") {
            error = new ApiError(
                400,
                "Too many images uploaded"
            );
        }

        else if (err.code === "LIMIT_UNEXPECTED_FILE") {
            error = new ApiError(
                400,
                "Unexpected file field or file count exceeded"
            );
        }

        else {
            error = new ApiError(400, err.message);
        }
    }

    // MongoDB duplicate key error
    else if (err.code === 11000) {

        const field = Object.keys(err.keyPattern || {})[0];

        error = new ApiError(
            409,
            field
                ? `${field} already exists`
                : "Duplicate value already exists"
        );
    }

    // Mongoose invalid ObjectId
    else if (err.name === "CastError") {

        error = new ApiError(
            400,
            `Invalid value for ${err.path}`
        );
    }

    // Mongoose validation error
    else if (err.name === "ValidationError") {

        const errors = Object.values(err.errors)
            .map(item => item.message);

        error = new ApiError(
            400,
            "Validation failed",
            errors
        );
    }

    // JWT expired
    else if (err.name === "TokenExpiredError") {

        error = new ApiError(401, "Token expired");
    }

    // Invalid JWT
    else if (err.name === "JsonWebTokenError") {

        error = new ApiError(401, "Invalid token");
    }

    // Invalid JSON body
    else if (err.type === "entity.parse.failed") {

        error = new ApiError(400, "Invalid JSON body");
    }

    // Request body too large
    else if (err.type === "entity.too.large") {

        error = new ApiError(413, "Request body too large");
    }
//updated for property versioning error
    else if (err.name === "VersionError") {

    error = new ApiError(
        409,
        "Property was modified. Please refresh and try again"
    );
}

    // Unknown errors
    else if (!(err instanceof ApiError)) {

        error = new ApiError(
            500,
            "Internal server error"
        );
    }

  
    const status = error.statuscode || error.statusCode || 500;

    if (status >= 500) {
        console.error(err);
    }

    const isProd = process.env.NODE_ENV === "production";

    const hideDetails = isProd && status >= 500;

    const message = error.message || "Something went wrong";

    return res.status(status).json({

        statusCode: status,

        success: false,

        message: hideDetails
            ? "Internal server error"
            : message,

        data: null,

        errors: hideDetails
            ? []
            : (Array.isArray(error.errors) ? error.errors : [])
    });
}

const notFound = (req, res, next) => {

    next(new ApiError(404, "Route not found"));
};

export {
    errorHandler,
    notFound
};
