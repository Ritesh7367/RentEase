
import { rateLimit } from "express-rate-limit";


const limitHandler = (req, res) => {

    return res.status(429).json({
        statusCode: 429,
        success: false,
        message: "Too many requests. Please try again later.",
        data: null,
        errors: []
    });
};


const createLimiter = (time, max, options = {}) => {

    return rateLimit({

        windowMs: time,

        limit: max,

        standardHeaders: "draft-7",

        legacyHeaders: false,

        handler: limitHandler,

        ...options
    });
};


const apiLimiter = createLimiter(
    15 * 60 * 1000,
    300
);


const loginLimiter = createLimiter(
    15 * 60 * 1000,
    10,
    {
        skipSuccessfulRequests: true
    }
);


const emailCodeLimiter = createLimiter(15 * 60 * 1000, 10);
const addressCodeLimiter = createLimiter(60 * 60 * 1000, 5, {
    keyGenerator: req => typeof req.body?.email === "string" ? req.body.email.trim().toLowerCase() : "invalid"
});

const resetCooldown = createLimiter(60 * 1000, 1, {
    keyGenerator: req => typeof req.body?.email === "string" ? req.body.email.trim().toLowerCase() : "invalid",
    handler: (req,res) => res.status(429).json({success:false,message:"Wait one minute before requesting another reset code."})
});
const resetLimiter = createLimiter(15 * 60 * 1000, 20);

const registerLimiter = createLimiter(
    60 * 60 * 1000,
    5, { skipFailedRequests: true }
);


const refreshLimiter = createLimiter(
    15 * 60 * 1000,
    30
);


const passwordLimiter = createLimiter(
    15 * 60 * 1000,
    5,
    {
        keyGenerator: req => req.user._id.toString()
    }
);


const messageLimiter = createLimiter(
    60 * 1000,
    30,
    {
        keyGenerator: req => req.user._id.toString()
    }
);


export {
    apiLimiter,
    resetCooldown,
    resetLimiter,
    loginLimiter,
    registerLimiter,
    emailCodeLimiter,
    addressCodeLimiter,
    refreshLimiter,
    passwordLimiter,
    messageLimiter
};
