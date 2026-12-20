import {issueCode, consumeCode, normalizeEmail} from "../services/verification.service.js";
import {notifyUser} from "../services/notifications.service.js";

import { asyncHandler } from "../utils/asyncHandler.js";
import { ApiError } from "../utils/apierror.js";
import { ApiResponse } from "../utils/ApiResponse.js";
import { User } from "../models/user.model.js";
import { uploadOnCloudinary, deleteFromCloudinary } from "../utils/cloudinary.js";
import jwt from "jsonwebtoken";

const options = {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax"
};

const isEmpty = (value) => {
    return typeof value !== "string" || !value.trim();
};

const validPassword = (value) => {
    return typeof value === "string" &&
        value.length >= 8 &&
        Buffer.byteLength(value, "utf8") <= 72;
};

const generateAccessTokenAndRefreshToken = async (user) => {

    if (!user || user.isBlocked) {
        throw new ApiError(401, "Account unavailable");
    }

    const accessToken = user.generateAccessToken();
    const refreshToken = user.generateRefreshToken();

    const result = await User.updateOne(
        {_id:user._id, password:user.password, isBlocked:false},
        {$set:{refreshToken}}
    );
    if(!result.matchedCount) throw new ApiError(401, "Please sign in again.");

    return { accessToken, refreshToken };
};



const requestEmailCode = asyncHandler(async (req, res) => {
    const email = normalizeEmail(req.body?.email)
    const filter = req.user ? {email,_id:{$ne:req.user._id}} : {email}
    if(await User.exists(filter)) throw new ApiError(409,"This email is already registered.")
    const purpose = req.user ? "profile:"+req.user._id : "register"
    const challenge=await issueCode(email,purpose)
    return res.status(200).json(new ApiResponse(200,challenge,"Verification code sent."))
})

// 1. Register user

const registerUser = asyncHandler(async (req, res) => {

    const {
        fullname,
        email,
        username,
        password,
        phone = "",
        role = "tenant"
    } = req.body || {};

    if ([fullname, email, username, password].some(isEmpty)) {
        throw new ApiError(400, "All required fields must be filled");
    }

    if (!validPassword(password)) {
        throw new ApiError(400, "Invalid password length");
    }

    if (!["tenant", "owner"].includes(role)) {
        throw new ApiError(400, "Invalid user role");
    }

    const mail = normalizeEmail(email);
    const uname = username.trim().toLowerCase();

    if(typeof phone!=="string")throw new ApiError(400,"Invalid phone number");

    const existedUser = await User.findOne({
        $or: [
            { email: mail },
            { username: uname }
        ]
    });

    if (existedUser) {
        throw new ApiError(409, "User already exists");
    }

    await consumeCode(mail, "register", req.body);
    const user = await User.create({
        emailVerified: true,
        fullname: fullname.trim(),
        email: mail,
        username: uname,
        password,
        phone,
        role
    });

    void notifyUser(user._id, "Welcome to RentEase", "Your email is verified and your "+role+" account is ready. Sign in to RentEase to get started.");
    const createdUser = await User.findById(user._id)
        .select("-password -refreshToken");

    return res.status(201).json(
        new ApiResponse(
            201,
            createdUser,
            "User registered successfully"
        )
    );
});


// 2. Login user

const loginUser = asyncHandler(async (req, res) => {

    const { email, username, password } = req.body;

    if (
        (isEmpty(email) && isEmpty(username)) ||
        isEmpty(password)
    ) {
        throw new ApiError(400, "Credentials are required");
    }

    const query = !isEmpty(email)
        ? { email: email.trim().toLowerCase() }
        : { username: username.trim().toLowerCase() };

    const user = await User.findOne(query);

    if (!user) {
        throw new ApiError(401, "Invalid credentials");
    }

    const isValid = await user.isPasswordCorrect(password);

    if (!isValid) {
        throw new ApiError(401, "Invalid credentials");
    }

    if (user.isBlocked) {
        throw new ApiError(403, "Your account has been blocked");
    }

    const { accessToken, refreshToken } =
        await generateAccessTokenAndRefreshToken(user);

    const loggedInUser = await User.findById(user._id)
        .select("-password -refreshToken");

    return res.status(200)
        .cookie("accessToken", accessToken, options)
        .cookie("refreshToken", refreshToken, options)
        .json(
            new ApiResponse(
                200,
                {
                    user: loggedInUser,
                    accessToken
                },
                "User logged in successfully"
            )
        );
});


// 3. Logout user

const logoutUser = asyncHandler(async (req, res) => {

    await User.findByIdAndUpdate(
        req.user._id,
        {
            $unset: {
                refreshToken: 1
            }
        }
    );

    return res.status(200)
        .clearCookie("accessToken", options)
        .clearCookie("refreshToken", options)
        .json(
            new ApiResponse(200, {}, "User logged out")
        );
});


// 4. Refresh access token

const refreshAccessToken = asyncHandler(async (req, res) => {

    const incomingToken =
        req.cookies?.refreshToken ||
        req.body?.refreshToken;

    if (!incomingToken) {
        throw new ApiError(401, "Refresh token required");
    }

    let decodedToken;

    try {
        decodedToken = jwt.verify(
            incomingToken,
            process.env.REFRESH_TOKEN_SECRET
        );
    } catch (error) {
        throw new ApiError(401, "Invalid or expired refresh token");
    }

    const user = await User.findById(decodedToken._id);

    if (!user) {
    throw new ApiError(401, "Invalid refresh token");
    }

    if (user.isBlocked) {
        throw new ApiError(403, "User account is blocked");
    }

    if (incomingToken !== user?.refreshToken) {
        throw new ApiError(401, "Invalid refresh token");
    }

    const accessToken = user.generateAccessToken();
    const refreshToken = user.generateRefreshToken();

    const updatedUser = await User.findOneAndUpdate(
        {
            _id: user._id,
            refreshToken: incomingToken,
            isBlocked: false
        },
        {
            $set: { refreshToken }
        },
        {
            new: true
        }
    );

    if (!updatedUser) {
        throw new ApiError(401, "Refresh token already used");
    }

    return res.status(200)
        .cookie("accessToken", accessToken, options)
        .cookie("refreshToken", refreshToken, options)
        .json(
            new ApiResponse(
                200,
                { accessToken },
                "Access token refreshed successfully"
            )
        );
});


// 5. Change password

const changePassword = asyncHandler(async (req, res) => {

    const { oldPassword, newPassword } = req.body;

    if (isEmpty(oldPassword) || !validPassword(newPassword)) {
        throw new ApiError(400, "Invalid password fields");
    }

    if (oldPassword === newPassword) {
        throw new ApiError(400, "Choose a different password");
    }

    const user = await User.findById(req.user._id);

    if (!user || user.isBlocked) {
        throw new ApiError(401, "Account unavailable");
    }

    const isValid = await user.isPasswordCorrect(oldPassword);

    if (!isValid) {
        throw new ApiError(400, "Incorrect old password");
    }

    user.$where = { password: user.password };
    user.sessionVersion += 1;
    user.password = newPassword;
    user.refreshToken = undefined;

    await user.save();
    void notifyUser(user._id, "Password changed", "Your RentEase password was changed. If this was not you, contact RentEase support immediately.");

    return res.status(200)
        .clearCookie("accessToken", options)
        .clearCookie("refreshToken", options)
        .json(
            new ApiResponse(
                200,
                {},
                "Password changed. Please login again"
            )
        );
});


// 6. Get current user

const getCurrentUser = asyncHandler(async (req, res) => {

    const user = await User.findById(req.user._id)
        .select("-password -refreshToken");

    if (!user || user.isBlocked) {
        throw new ApiError(401, "Account unavailable");
    }

    return res.status(200).json(
        new ApiResponse(200, user, "User fetched successfully")
    );
});


// 7. Update user profile

const updateUserProfile = asyncHandler(async (req, res) => {

    const { fullname, username, email, phone } = req.body;

    const data = {};

    if (fullname !== undefined) {
        if (isEmpty(fullname)) {
            throw new ApiError(400, "Fullname cannot be empty");
        }

        data.fullname = fullname.trim();
    }

    if (username !== undefined) {
        if (isEmpty(username)) {
            throw new ApiError(400, "Username cannot be empty");
        }

        data.username = username.trim().toLowerCase();
    }

    if (email !== undefined) {
        if (
            isEmpty(email) ||
            !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())
        ) {
            throw new ApiError(400, "Invalid email address");
        }

        data.email = email.trim().toLowerCase();
    }

    if (phone !== undefined) {
        if (
            typeof phone !== "string" ||
            (phone.trim() && !/^\+?\d{10,15}$/.test(phone.trim()))
        ) {
            throw new ApiError(400, "Invalid phone number");
        }

        data.phone = phone.trim();
    }

    if (!Object.keys(data).length) {
        throw new ApiError(400, "No fields provided");
    }

    const checks = [];

    if (data.email) {
        checks.push({ email: data.email });
    }

    if (data.username) {
        checks.push({ username: data.username });
    }

    if (checks.length) {
        const existedUser = await User.findOne({
            _id: { $ne: req.user._id },
            $or: checks
        });

        if (existedUser) {
            throw new ApiError(409, "Email or username already exists");
        }
    }

    const verifying = data.email && (data.email !== req.user.email || req.body.challengeId !== undefined);
    if (verifying) {
        await consumeCode(data.email, "profile:"+req.user._id, req.body);
        data.emailVerified = true;
    } else {
        delete data.email;
    }
    const user = await User.findOneAndUpdate(
        {_id:req.user._id, email:req.user.email},
        { $set: data },
        {
            new: true,
            runValidators: true
        }
    ).select("-password -refreshToken");

    if (!user) throw new ApiError(409,"Your profile changed. Refresh and try again.");
    if (verifying) void notifyUser(user._id,"Email verified","Your RentEase email address is verified. You will receive account and rental updates here.");
    return res.status(200).json(
        new ApiResponse(200, user, "Profile updated successfully")
    );
});


// 8. Update profile image


const updateUserAvtar = asyncHandler(async (req, res) => {

    const localPath = req.file?.path;

    if (!localPath) {
        throw new ApiError(400, "Profile image is required");
    }

    const oldId = req.user.avtarPublicId;

    const avtar = await uploadOnCloudinary(
        localPath,
        "rentease/avatars"
    );

    let user;

    try {

        user = await User.findByIdAndUpdate(
            req.user._id,
            {
                $set: {
                    avtar: avtar.secure_url,
                    avtarPublicId: avtar.public_id
                }
            },
            {
                new: true,
                runValidators: true
            }
        ).select("-password -refreshToken");

        if (!user) {
            throw new ApiError(404, "User not found");
        }

    } catch (error) {

        await deleteFromCloudinary(avtar.public_id)
            .catch(() => {});

        throw error;
    }

    if (oldId) {
        await deleteFromCloudinary(oldId)
            .catch(() => {
                console.error("Old avatar deletion failed");
            });
    }

    return res.status(200).json(
        new ApiResponse(
            200,
            user,
            "Profile image updated successfully"
        )
    );
});



export {
    requestEmailCode,
    registerUser,
    loginUser,
    logoutUser,
    refreshAccessToken,
    changePassword,
    getCurrentUser,
    updateUserProfile,
    updateUserAvtar
};
