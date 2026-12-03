//................................................IMPORTS......................................................//

import express from "express";
import cors from "cors";
import dotenv from "dotenv";
import authRouter from './Routes/Auth.js'
import authVerifyRouter from './Routes/AuthVerify.js'
import settingsRouter from './Routes/Settings.js'
import logoutRouter from  './Routes/Logout.js'
import pbxRouter from './Routes/PBX.js'
import faqRouter from './Routes/FAQ.js'
import dmsRouter from './Routes/DMS.js'
import landingRouter from './Routes/Landing.js'
import rateLimit from "express-rate-limit";
import { createSessionMiddleware } from "./Session/redis.js";
import authenticationSettingsRoutes from "./Routes/AuthenticationSettings.js";

dotenv.config();

const app = express();
app.set("trust proxy", 1);
export default app;

app.use(express.json());
app.use(express.urlencoded({ extended: true }));

const allowedOrigins = [
    "https://intweb.maets.net"
];

app.use(cors({
  origin(origin, callback) {
    console.log("CORS origin:", origin);

    if (!origin || allowedOrigins.includes(origin)) {
      return callback(null, true);
    }

    return callback(new Error(`Not allowed by CORS: ${origin}`));
  },
  credentials: true
}));

app.use(await createSessionMiddleware());
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    message: "Too many authentication requests. Please try again later."
  }
});

const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 1500,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    message: "Too many requests. Please slow down."
  }
});

app.use("/auth", authLimiter);
app.use("/api", apiLimiter);
app.use("/auth", authRouter);
app.use("/api/me", authVerifyRouter);
app.use("/api/settings", settingsRouter);
app.use("/api/logout", logoutRouter);
app.use("/api/pbx", pbxRouter);
app.use("/api/faq", faqRouter);
app.use("/api/dms", dmsRouter);
app.use("/api/landing", landingRouter);

app.use("/api/admin/authentication", authenticationSettingsRoutes);




app.use((err, req, res, next) => {
  switch (err.code) {
    case "22P02":
      return res.status(400).send(err.message);
    case "23505":
    case "23503":
      return res.status(400).send(err.detail);
    default:
      return next(err);
  }
});

app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).send("Something went wrong.");
});