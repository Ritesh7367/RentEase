
import { Server } from "socket.io";

let io;

const initializeSocket = (server) => {

    io = new Server(server, {

        cors: {
            origin: process.env.CORS_ORIGIN,
            credentials: true,
            methods: ["GET", "POST"]
        },

        pingTimeout: 20000,

        pingInterval: 25000,

        maxHttpBufferSize: 10000
    });

    // Temporary connection testing

    io.on("connection", (socket) => {

        console.log(
            "Socket connected:",
            socket.id
        );

        socket.on("disconnect", (reason) => {

            console.log(
                "Socket disconnected:",
                socket.id,
                reason
            );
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
    getIO
};
