//................................................IMPORTS......................................................//

import express from "express";
import cors from "cors";
import https from "https";
import axios from "axios";
import dotenv from "dotenv";
import session from "express-session";

import { getLDAPUserDetails } from "./API/login.js";
import { initADFS, getADFSClient, generateAuthState, generateCodeChallenge} from "./Auth/adfs.js";
import * as oidc from "openid-client";
import { syncAuthenticatedUser, getLDAPConfig, updateLDAPConfig, getUsersFromLDAP} from "./Database/Queries/LDAP.js";
import {encrypt, decrypt } from "./Utils/Crypto.js";
import multer from "multer";
import { updateQuickAccessLink, getQuickAccessLinks, getQuickAccessImage, createQuickAccessLink, deleteQuickAccessLink } from "./Database/Queries/LANDING_QUICK_ACCESS.js";
import {
  getFAQs,
  createFAQ,
  updateFAQ,
  deleteFAQ,
  createFAQCategory,
  updateFAQCategory,
  deleteFAQCategory,
  createFAQStep,
  updateFAQStep,
  deleteFAQStep,
  createFAQStepImage,
  updateFAQStepImage,
  deleteFAQStepImage,
  getFAQStepImage
} from "./Database/Queries/FAQ.js";

import { syncAllLDAPUsers } from "./API/ldapSync.js";
import {createServiceStatusReport, getLatestServiceStatus} from "./Database/Queries/ServiceStatus.js";
import { poolConnect, pool } from "./Database/Client.js";
import authRouter from './Routes/Auth.js'
import authVerifyRouter from './Routes/AuthVerify.js'
import settingsRouter from './Routes/Settings.js'
import logoutRouter from  './Routes/Logout.js'
import pbxRouter from './Routes/PBX.js'
import faqRouter from './Routes/FAQ.js'
import dmsRouter from './Routes/DMS.js'
import landingRouter from './Routes/Landing.js'
import messagesRoutes from "./Routes/Messages.js";
import rateLimit from "express-rate-limit";
import certificateRoutes from "./Routes/Certificates.js"
import ITDashboardRouter from "./Routes/ITDashboard.js";
import ITAssetsRouter from "./Routes/ITAssets.js";
import ITComplianceParserRouter from "./Routes/ITComplianceParser.js";
// import cmmcRouter from "./Routes/CMMC.js"

dotenv.config();

const app = express();
app.set("trust proxy", 1);
export default app;

app.use(express.json());
app.use(express.urlencoded({ extended: true }));

const allowedOrigins = [
  "https://localhost:5173",
  "https://127.0.0.1:5173",
  "https://intweb.maets.net:5173"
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

app.use(session({
  name: "sid",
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
}));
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
app.use("/api/messages", messagesRoutes);
app.use("/api/certificates", certificateRoutes);
app.use("/api/information-technology", ITDashboardRouter);
app.use("/api/information-technology", ITAssetsRouter);
// app.use("/api/cmmc", cmmcRouter);
app.use(
    "/api/information-technology/compliance",
    ITComplianceParserRouter
);

function getChangedBy(req) {
  return req.session?.user?.username || req.body?.changedBy || "SYSTEM";
}


/////////////////////////////////////////////////////////////////////////////////////////
app.post("/api/service-status/report", async (req, res) => {
  try {
    const apiKey = req.headers["x-status-api-key"];

    if (!apiKey || apiKey !== process.env.SERVICE_STATUS_API_KEY) {
      return res.status(401).json({
        message: "Unauthorized status report."
      });
    }

    const {
      serverName,
      category,
      overallStatus,
      message,
      checks
    } = req.body;

    if (!serverName || !category || !overallStatus || !Array.isArray(checks)) {
      return res.status(400).json({
        message: "serverName, category, overallStatus, and checks are required."
      });
    }

    const report = await createServiceStatusReport({
      serverName,
      category,
      overallStatus,
      message,
      checks
    });

    res.status(201).json({
      message: "Service status report received.",
      checksSaved: report.checksSaved
    });
  } catch (err) {
    console.error("Service status report failed:", err);
    res.status(500).json({
      message: "Failed to save service status report.",
      error: err.message
    });
  }
});

app.get("/api/service-status", async (req, res) => {
  try {
    const status = await getLatestServiceStatus();
    res.json(status);
  } catch (err) {
    console.error("Load service status failed:", err);
    res.status(500).json({
      message: "Failed to load service status.",
      error: err.message
    });
  }
});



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