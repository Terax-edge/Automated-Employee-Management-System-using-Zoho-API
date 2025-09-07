// server.js
import express from "express";
import dotenv from "dotenv";
import connectDB from "./config/db.js";
import fetchLeaveRecords from "./zohoApis/zohoLeave.js";
import zohoEmployeeDetails from "./zohoApis/zohoEmployeeDetails.js";
import cron from "node-cron";
import fetchAttendanceRecords from "./zohoApis/zohoAttendance.js";

dotenv.config();
const app = express();
const PORT = 3000;

// ✅ Connect DB before server starts
connectDB().then(() => {
  app.listen(PORT, () => {
    console.log(`🚀 Server running at http://localhost:${PORT}`);

    // ✅ Run sync immediately on server start
    syncZohoData();

    // ✅ Keep running sync automatically every 10 minutes
    cron.schedule("*/10 * * * *", () => {
      console.log("⏳ Running scheduled Zoho sync...");
      syncZohoData();
    });
  });
});

// ✅ Function to sync Zoho data (employees + leave)
const syncZohoData = async () => {
  try {
    await zohoEmployeeDetails();
    await fetchLeaveRecords();
    await fetchAttendanceRecords();
    console.log("👍Zoho data synced successfully!");
  } catch (error) {
    console.error("❌ Error syncing Zoho data:", error.response?.data || error.message);
  }
};

// ✅ Still keep APIs if you want manual fetch
app.get("/api/zoho/em_data", async (req, res) => {
  try {
    const data = await zohoEmployeeDetails();
    res.json(data);
  } catch (error) {
    res.status(500).json({
      message: "Error fetching Zoho employee records",
      details: error.response?.data || error.message,
    });
  }
});

app.get("/api/zoho/leave_data", async (req, res) => {
  try {
    const data = await fetchLeaveRecords();
    res.json(data);
  } catch (error) {
    res.status(500).json({
      message: "Error fetching Zoho leave records",
      details: error.response?.data || error.message,
    });
  }
});

app.get("/api/zoho/attendance_data", async (req, res) => {
  try {
    const data = await fetchAttendanceRecords();
    res.json(data);
  } catch (error) {
    res.status(500).json({
      message: "Error fetching Zoho leave records",
      details: error.response?.data || error.message,
    });
  }
});

