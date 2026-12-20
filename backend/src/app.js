
import express from "express";
import cors from "cors";
import cookieParser from "cookie-parser";
import propertyRouter from "./routes/property.routes.js";
import contactRouter from "./routes/contact.routes.js";
import userRouter from "./routes/user.routes.js";
import bookingRouter from "./routes/booking.routes.js";
import adminRouter from "./routes/admin.routes.js";
import reviewRouter from "./routes/review.routes.js"
import conversationRouter from "./routes/conversation.routes.js";
import messageRouter from "./routes/message.routes.js";
//making socket server
import { createServer } from "node:http";
import { initializeSocket } from "./socket/socket.js";
// Import security middleware
import helmet from "helmet";
import { apiLimiter } from "./middlewares/rateLimit.middleware.js";
// Import error handling middleware
import {
    errorHandler,
    notFound
} from "./middlewares/error.middleware.js";

// Create an Express application
const app = express();
const server = createServer(app);

app.disable("x-powered-by");

app.use(helmet());

initializeSocket(server);

app.use(cors({
    origin: process.env.CORS_ORIGIN,
    credentials: true
}));

app.use("/api/v1", apiLimiter);

app.use(express.json({
    limit: "16kb"
}));

app.use(express.urlencoded({
    extended: true,
    limit: "16kb"
}));

app.use(cookieParser());

// Routes

app.use("/api/v1/contact", contactRouter);
app.use("/api/v1/users", userRouter);
app.use("/api/v1/properties", propertyRouter);
app.use("/api/v1/bookings", bookingRouter);
app.use("/api/v1/admin", adminRouter);
app.use("/api/v1/reviews",reviewRouter);
app.use("/api/v1/conversations", conversationRouter);
app.use("/api/v1/messages",messageRouter);  

// Handle unknown routes

app.use(notFound);

// Global error handler

app.use(errorHandler);

export { app , server};