import express from "express";
import {
  getITDashboardData
} from "../Database/Queries/ITDashboard.js";

const router = express.Router();

router.get(
  "/it-dashboard-summary",
  async (request, response) => {
    try {
      const data =
        await getITDashboardData();

      return response.json({
        success: true,
        data
      });
    } catch (error) {
      console.error(
        "Error fetching IT dashboard data:",
        error
      );

      return response.status(500).json({
        success: false,
        message:
          "Failed to load the IT dashboard.",
        error:
          process.env.NODE_ENV === "development"
            ? error.message
            : undefined
      });
    }
  }
);

export default router;