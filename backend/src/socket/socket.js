
import { Server } from "socket.io";
import mongoose from "mongoose";
import { verifySocketJWT } from "../middlewares/socketAuth.middleware.js";
import { Conversation } from "../models/conversation.model.js";
import { User } from "../models/user.model.js";
import { saveMessage ,markMessagesAsRead,getUserConversation } from "../services/message.service.js";
import { socketRateLimit } from "../middlewares/socketRate.middleware.js";

let io;
const typingUsers = new Map();

const TYPING_TIMEOUT = 3000;

const verifyActiveUser = async (socket) => {

    const user = socket.data.user;

    if (
        !user ||
        !Number.isFinite(socket.data.expiresAt) ||
        Date.now() >= socket.data.expiresAt
    ) {
        return false;
    }

    const exist = await User.exists({
        _id: user._id,
        role: user.role,
        ...(socket.data.sessionVersion ? {sessionVersion:socket.data.sessionVersion} : {sessionVersion:{$in:[0,null]}}),
        isBlocked: false
    });

    return Boolean(exist);
};

const broadcastMessage = async (msg) => {

    const rooms = [
        `user:${msg.sender}`,
        `user:${msg.receiver}`
    ];

    const sockets = await getIO()
        .in(rooms)
        .fetchSockets();

    await Promise.allSettled(
        sockets.map(async (sock) => {

            try {

                if (!await verifyActiveUser(sock)) {

                    return sock.disconnect(true);
                }

                sock.emit("newMessage", msg);

            } catch (error) {

                console.error(
                    "Message delivery failed:",
                    error.message
                );
            }
        })
    );
};

const broadcastReadReceipt = async (data) => {

    const rooms = [
        `user:${data.sender}`,
        `user:${data.reader}`
    ];

    const sockets = await getIO()
        .in(rooms)
        .fetchSockets();

    await Promise.allSettled(

        sockets.map(async (sock) => {

            try {

                if (!await verifyActiveUser(sock)) {

                    return sock.disconnect(true);
                }

                sock.emit("messagesRead", data);

            } catch (error) {

                console.error(
                    "Read receipt delivery failed:",
                    error.message
                );
            }
        })
    );
};

const isUserOnline = async (uid) => {

    const sockets = await getIO()
        .in(`user:${uid}`)
        .fetchSockets();

    for (const sock of sockets) {

        if (await verifyActiveUser(sock)) {

            return true;
        }
    }

    return false;
};

const emitToUser = async (uid, event, data) => {

    const sockets = await getIO()
        .in(`user:${uid}`)
        .fetchSockets();

    await Promise.allSettled(

        sockets.map(async (sock) => {

            if (!await verifyActiveUser(sock)) {

                return sock.disconnect(true);
            }

            sock.emit(event, data);
        })
    );
};

const broadcastUserStatus = async (uid) => {

    const online = await isUserOnline(uid);

    const convs = await Conversation.find({

        $or: [
            { tenant: uid },
            { owner: uid }
        ]

    }).select("tenant owner").lean();

    const users = new Set();

    for (const conv of convs) {

        const other = conv.tenant.toString() === uid.toString()
            ? conv.owner
            : conv.tenant;

        users.add(other.toString());
    }

    await Promise.allSettled(

        [...users].map(id =>

            emitToUser(id, "userStatus", {
                userId: uid.toString(),
                isOnline: online
            })
        )
    );
};

const stopUserTyping = async (key) => {

    const item = typingUsers.get(key);

    if (!item) {
        return;
    }

    clearTimeout(item.timer);

    typingUsers.delete(key);

    // Check whether another device is still typing

    const active = [...typingUsers.values()].some(
        val =>
            val.conversationId === item.conversationId &&
            val.userId === item.userId
    );

    if (active) {
        return;
    }

    await emitToUser(
        item.receiver,
        "userTyping",
        {
            conversationId: item.conversationId,
            userId: item.userId,
            isTyping: false
        }
    );
};

const startUserTyping = async (socket, conv) => {

    const user = socket.data.user;

    const cid = conv._id.toString();

    const receiver = conv.tenant.equals(user._id)
        ? conv.owner.toString()
        : conv.tenant.toString();

    const key = `${socket.id}:${cid}`;

    const old = typingUsers.get(key);

    if (old) {
        clearTimeout(old.timer);
    }

    const active = [...typingUsers.values()].some(
        val =>
            val.conversationId === cid &&
            val.userId === user._id
    );

    const timer = setTimeout(() => {

        stopUserTyping(key).catch(error => {
            console.error(error);
        });

    }, TYPING_TIMEOUT);

    typingUsers.set(key, {
        socketId: socket.id,
        conversationId: cid,
        userId: user._id,
        receiver,
        timer
    });

    if (!active) {

        await emitToUser(
            receiver,
            "userTyping",
            {
                conversationId: cid,
                userId: user._id,
                isTyping: true
            }
        );
    }
};

const scheduleExpiry = (socket) => {

    let timer;

    const check = () => {

        const left =
            socket.data.expiresAt - Date.now();

        if (left <= 0) {

            socket.emit("sessionExpired", {
                message: "Access token expired"
            });

            return socket.disconnect(true);
        }

        timer = setTimeout(
            check,
            Math.min(left, 2147483647)
        );

        timer.unref();
    };

    socket.once("disconnect", () => {

        clearTimeout(timer);
    });

    check();
};


const initializeSocket = (server) => {

    io = new Server(server, {

        cors: {
            origin: process.env.CORS_ORIGIN,
            credentials: true,
            methods: ["GET", "POST"]
        },

        allowRequest: (req, callback) => {

            const origin = req.headers.origin;

            const allowed = process.env.CORS_ORIGIN;

            if (!origin) {
                return callback(null, true);
            }

            callback(
                null,
                Boolean(allowed && origin === allowed)
            );
        },

        pingTimeout: 20000,

        pingInterval: 25000,

        maxHttpBufferSize: 10000
    });

    // 1. Verify JWT for socket connections

    io.use(verifySocketJWT);

    // Temporary connection testing

    
    io.on("connection", async (socket) => {

        const user = socket.data.user;
        socketRateLimit(socket);

        scheduleExpiry(socket);

        if (!socket.connected) {
            return;
        }

        // 1. Join private user room

        const room = `user:${user._id}`;

        await socket.join(room);

        broadcastUserStatus(user._id).catch(error => {

            console.error(
                "Presence update failed:",
                error.message
            );
        });

        console.log(
            "Socket connected:",
            user.username,
            socket.id
        );


        // 2. Notify authenticated client

        socket.emit("connected", {
            userId: user._id,
            username: user.username,
            role: user.role
        });


        // 3. Join conversation room

        socket.on("joinConversation", async (data, ack) => {

            const reply = typeof ack === "function"
                ? ack
                : () => {};

            try {

                if (!await verifyActiveUser(socket)) {

                    reply({
                        success: false,
                        message: "Account unavailable or token expired"
                    });

                    return socket.disconnect(true);
                }

                const { conversationId } = data || {};

                if (
                    !mongoose.isObjectIdOrHexString(
                        conversationId
                    )
                ) {
                    return reply({
                        success: false,
                        message: "Invalid conversation ID"
                    });
                }

                const filter = {
                    _id: conversationId
                };

                if (user.role === "tenant") {

                    filter.tenant = user._id;

                } else {

                    filter.owner = user._id;
                }

                const conv = await Conversation.exists(
                    filter
                );

                if (!conv) {
                    return reply({
                        success: false,
                        message: "Conversation not found"
                    });
                }

                const room =
                    `conversation:${conv._id}`;

                await socket.join(room);

                reply({
                    success: true,
                    message: "Conversation joined",
                    conversationId: conv._id.toString()
                });

            } catch (error) {

                console.error(error);

                reply({
                    success: false,
                    message: "Unable to join conversation"
                });
            }
        });


        // 4. Leave conversation room

        socket.on("leaveConversation", async (data, ack) => {

            const reply = typeof ack === "function"
                ? ack
                : () => {};

            const { conversationId } = data || {};

            if (
                !mongoose.isObjectIdOrHexString(
                    conversationId
                )
            ) {
                return reply({
                    success: false,
                    message: "Invalid conversation ID"
                });
            }

            const cid = new mongoose.Types.ObjectId(
                conversationId
            ).toString();

            await socket.leave(
                `conversation:${cid}`
            );

            await stopUserTyping(
                `${socket.id}:${cid}`
            );

            reply({
                success: true,
                message: "Conversation left"
            });
        });

        // 5. Handle sending messages

        socket.on("sendMessage", async (data, ack) => {

            const reply = typeof ack === "function"
                ? ack
                : () => {};

            try {

                // 1. Verify active account

                if (!await verifyActiveUser(socket)) {

                    reply({
                        success: false,
                        message: "Account unavailable or token expired"
                    });

                    return socket.disconnect(true);
                }

                // 2. Require client message ID

                if (
                    typeof data?.clientMessageId !== "string" ||
                    !data.clientMessageId
                ) {
                    return reply({
                        success: false,
                        message: "Client message ID is required"
                    });
                }

                // 3. Save message

                const result = await saveMessage(
                    socket.data.user,
                    data
                );

                // 4. Stop typing indicator

                try {

                    await stopUserTyping(
                        `${socket.id}:${result.message.conversation}`
                    );

                } catch (error) {

                    console.error(
                        "Typing cleanup failed:",
                        error.message
                    );
                }

                // 5. Broadcast only newly created messages

                if (result.created) {

                    try {

                        await broadcastMessage(
                            result.message
                        );

                    } catch (error) {

                        console.error(
                            "Broadcast failed:",
                            error.message
                        );
                    }
                }

                // 6. Send acknowledgement

                reply({
                    success: true,
                    message: result.created
                        ? "Message sent successfully"
                        : "Message already exists",
                    data: result.message
                });

            } catch (error) {

                const status =
                    error.statuscode ||
                    error.statusCode ||
                    500;

                if (status >= 500) {
                    console.error(error);
                }

                reply({
                    success: false,
                    statusCode: status,
                    message: status < 500
                        ? error.message
                        : "Unable to send message"
                });
            }
        });


        // 6. Handle marking messages as read


        socket.on("markAsRead", async (data, ack) => {

            const reply = typeof ack === "function"
                ? ack
                : () => {};

            try {

                // 1. Verify active user

                if (!await verifyActiveUser(socket)) {

                    reply({
                        success: false,
                        message: "Account unavailable or token expired"
                    });

                    return socket.disconnect(true);
                }

                // 2. Mark messages as read

                const result = await markMessagesAsRead(
                    socket.data.user,
                    data
                );

                // 3. Broadcast read receipt

                if (result.modifiedCount > 0) {

                    try {

                        await broadcastReadReceipt(result);

                    } catch (error) {

                        console.error(
                            "Read receipt broadcast failed:",
                            error.message
                        );
                    }
                }

                // 4. Send acknowledgement

                reply({
                    success: true,
                    message: "Messages marked as read",
                    data: result
                });

            } catch (error) {

                const status =
                    error.statuscode ||
                    error.statusCode ||
                    500;

                if (status >= 500) {
                    console.error(error);
                }

                reply({
                    success: false,
                    statusCode: status,
                    message: status < 500
                        ? error.message
                        : "Unable to mark messages as read"
                });
            }
        });

        // 7. Handle online status requests

        socket.on("getOnlineStatus", async (data, ack) => {

            const reply = typeof ack === "function"
                ? ack
                : () => {};

            try {

                if (!await verifyActiveUser(socket)) {

                    reply({
                        success: false,
                        message: "Account unavailable or token expired"
                    });

                    return socket.disconnect(true);
                }

                const { conversationId } = data || {};

                const conv = await getUserConversation(
                    conversationId,
                    socket.data.user
                );

                const uid = conv.tenant.equals(user._id)
                    ? conv.owner
                    : conv.tenant;

                const online = await isUserOnline(uid);

                reply({
                    success: true,
                    data: {
                        userId: uid.toString(),
                        isOnline: online
                    }
                });

            } catch (error) {

                const status =
                    error.statuscode ||
                    error.statusCode ||
                    500;

                reply({
                    success: false,
                    statusCode: status,
                    message: status < 500
                        ? error.message
                        : "Unable to fetch online status"
                });
            }
        });


        // 8. Handle typing indicator


        socket.on("typing", async (data, ack) => {

            const reply = typeof ack === "function"
                ? ack
                : () => {};

            try {

                if (!await verifyActiveUser(socket)) {

                    reply({
                        success: false,
                        message: "Account unavailable or token expired"
                    });

                    return socket.disconnect(true);
                }

                const { conversationId } = data || {};

                const conv = await getUserConversation(
                    conversationId,
                    socket.data.user
                );

                const room = `conversation:${conv._id}`;

                if (!socket.rooms.has(room)) {

                    return reply({
                        success: false,
                        message: "Join the conversation first"
                    });
                }

                if (!socket.connected) {
                    return;
                }

                await startUserTyping(socket, conv);

                reply({
                    success: true,
                    message: "Typing status updated"
                });

            } catch (error) {

                const status =
                    error.statuscode ||
                    error.statusCode ||
                    500;

                reply({
                    success: false,
                    statusCode: status,
                    message: status < 500
                        ? error.message
                        : "Unable to update typing status"
                });
            }
        });

        // 9. Handle stop typing indicator

        socket.on("stopTyping", async (data, ack) => {

        const reply = typeof ack === "function"
            ? ack
            : () => {};

        try {

            if (!await verifyActiveUser(socket)) {

                reply({
                    success: false,
                    message: "Account unavailable or token expired"
                });

                return socket.disconnect(true);
            }

            const { conversationId } = data || {};

            if (!mongoose.isObjectIdOrHexString(conversationId)) {

                return reply({
                    success: false,
                    message: "Invalid conversation ID"
                });
            }

            const cid = new mongoose.Types.ObjectId(
                conversationId
            ).toString();

            const key = `${socket.id}:${cid}`;

            await stopUserTyping(key);

            reply({
                success: true,
                message: "Typing stopped"
            });

        } catch (error) {

            console.error(error);

            reply({
                success: false,
                message: "Unable to stop typing"
            });
        }
        });

        // 10. Handle disconnection

        socket.on("disconnect", async (reason) => {

            console.log(
                "Socket disconnected:",
                user.username,
                socket.id,
                reason
            );

            try {

                const keys = [...typingUsers.entries()]
                    .filter(([key, val]) =>
                        val.socketId === socket.id
                    )
                    .map(([key]) => key);

                await Promise.allSettled(
                    keys.map(key => stopUserTyping(key))
                );

                await broadcastUserStatus(user._id);

            } catch (error) {

                console.error(
                    "Disconnect cleanup failed:",
                    error.message
                );
            }
        });

    });

    return io;
};


const getIO = () => {

        if (!io) {
            throw new Error(
                "Socket.io has not been initialized"
            );
        }

    return io;
};


export {
    initializeSocket,
    getIO,
    broadcastMessage,
    broadcastReadReceipt
};
