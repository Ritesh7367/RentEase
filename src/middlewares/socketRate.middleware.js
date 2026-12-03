
const limits = new Map([

    ["sendMessage", [30, 60000]],

    ["typing", [15, 10000]],

    ["stopTyping", [15, 10000]],

    ["markAsRead", [30, 60000]],

    ["joinConversation", [20, 60000]],

    ["leaveConversation", [20, 60000]],

    ["getOnlineStatus", [30, 60000]]
]);


const users = new Map();


const checkLimit = (events, key, max, time) => {

    const now = Date.now();

    let item = events.get(key);

    if (!item || now >= item.resetAt) {

        item = {
            count: 0,
            resetAt: now + time
        };

        events.set(key, item);
    }

    if (item.count >= max) {
        return false;
    }

    item.count++;

    return true;
};


const socketRateLimit = (socket) => {

    socket.use((packet, next) => {

        const event = packet[0];

        const uid = socket.data.user._id;

        if (!users.has(uid)) {
            users.set(uid, new Map());
        }

        const events = users.get(uid);

        const total = checkLimit(
            events,
            "global",
            150,
            60000
        );

        const rule = limits.get(event);

        let allowed = false;

        if (total && rule) {

            allowed = checkLimit(
                events,
                event,
                rule[0],
                rule[1]
            );
        }

        if (!allowed) {

            const ack = packet[packet.length - 1];

            const data = {
                success: false,
                statusCode: rule ? 429 : 400,
                message: rule
                    ? "Too many requests. Try again later."
                    : "Unsupported socket event"
            };

            if (typeof ack === "function") {

                ack(data);

            } else {

                socket.emit("requestError", data);
            }

            return;
        }

        next();
    });
};


// Remove expired rate limit records

const timer = setInterval(() => {

    const now = Date.now();

    for (const [uid, events] of users) {

        for (const [key, item] of events) {

            if (now >= item.resetAt) {
                events.delete(key);
            }
        }

        if (events.size === 0) {
            users.delete(uid);
        }
    }

}, 60000);

timer.unref();


export { socketRateLimit };
