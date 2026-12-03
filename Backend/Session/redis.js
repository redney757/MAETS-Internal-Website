
import session from "express-session";
import { RedisStore } from "connect-redis";
import { createClient } from "redis";

const redis = createClient({
    url: "redis://127.0.0.1:6379"
});

redis.on("error", (error) => {
    console.error("[Redis] Error:", error);
});

export async function createSessionMiddleware() {
    if (!process.env.SESSION_SECRET) {
        throw new Error("SESSION_SECRET is not configured");
    }

    await redis.connect();

    console.log("[Redis] Connected");

    return session({
        name: "sid",
        store: new RedisStore({
            client: redis,
            prefix: "maets-internal:"
        }),
        secret: process.env.SESSION_SECRET,
        resave: false,
        saveUninitialized: false,
        rolling: true,
        cookie: {
            httpOnly: true,
            secure: true,
            sameSite: "lax",
            maxAge: 1000 * 60 * 60 * 2
        }
    });
}
