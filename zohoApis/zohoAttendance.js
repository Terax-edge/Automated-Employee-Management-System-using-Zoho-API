
import axios from "axios";
import dayjs from "dayjs";
import connectDB from "../config/db.js";
import Attendance from "../models/Attendance.js";
import pool from "../config/mysql.js";

const getAccessToken = async () => {
  try {
    const response = await axios.post(
      "https://accounts.zoho.in/oauth/v2/token",
      null,
      {
        params: {
          refresh_token: process.env.ZOHO_REFRESH_TOKEN_ATTENDENCE_DETAILS,
          client_id: process.env.CLIENT_ID,
          client_secret: process.env.CLIENT_SECRET,
          grant_type: "refresh_token",
        },
      }
    );
    return response.data.access_token;
  } catch (error) {
    console.error(
      "Error getting access token:",
      error.response?.data || error.message
    );
    throw error;
  }
};

// Extract only time from "dd-MM-yyyy HH:mm:ss"
function extractTime(dateStr) {
  if (!dateStr) return null;
  const [d, m, yAndTime] = dateStr.split("-");
  const [y, time] = yAndTime.split(" ");
  return time; // "HH:mm:ss"
}

const saveOrUpdateAttendanceMySQL = async (emp) => {
  for (const entry of emp.Entries) {
    const { date, attEntries } = entry;

    // Convert Zoho date (dd-MM-yyyy) -> MySQL DATE (yyyy-MM-dd)
    const formattedDate = dayjs(date, "DD-MM-YYYY").format("YYYY-MM-DD");

    for (const att of attEntries) {
      const {
        checkInLocation,
        checkOutLocation,
        checkInTime,
        checkOutTime,
        sourceOfPunchIn,
        sourceOfPunchOut,
      } = att;

      // Extract only the time part
      const formattedCheckInTime = extractTime(checkInTime);
      const formattedCheckOutTime = extractTime(checkOutTime);

      try {
        await pool.execute(
          `INSERT INTO EmpAttendance (
              EmployeeID, FirstName, LastName, Email,Date,
              CheckInTime, CheckOutTime, CheckInLocation, CheckOutLocation
             
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
          ON DUPLICATE KEY UPDATE
              CheckInTime = VALUES(CheckInTime),
              CheckOutTime = VALUES(CheckOutTime),
              CheckInLocation = VALUES(CheckInLocation),
              CheckOutLocation = VALUES(CheckOutLocation)`,
          [
            emp.EmployeeID,
            emp.FirstName,
            emp.LastName,
            emp.Email,
            date,
            formattedCheckInTime,
            formattedCheckOutTime,
            checkInLocation || null,
            checkOutLocation || null,
           
          ]
        );
      } catch (err) {
        console.error(
          `❌ MySQL insert failed for EmployeeID ${emp.EmployeeID}, Date ${formattedDate}:`,
          err.message
        );
      }
    }
  }
};

// Merge/save attendance into Mongo
const saveOrUpdateAttendance = async (emp) => {
  await Attendance.updateOne(
    { EmployeeID: emp.EmployeeID },
    {
      $setOnInsert: {
        FirstName: emp.FirstName,
        LastName: emp.LastName,
        Email: emp.Email,
        EmployeeID: emp.EmployeeID,
      },
    },
    { upsert: true }
  );

  for (const entry of emp.Entries) {
    const { date, singleRegEntries, attEntries } = entry;

    const updateResult = await Attendance.updateOne(
      { EmployeeID: emp.EmployeeID, "Entries.date": date },
      {
        $set: {
          "Entries.$.singleRegEntries": singleRegEntries,
          "Entries.$.attEntries": attEntries,
        },
      }
    );

    if (updateResult.matchedCount === 0) {
      await Attendance.updateOne(
        { EmployeeID: emp.EmployeeID },
        {
          $push: {
            Entries: { date, singleRegEntries, attEntries },
          },
        }
      );
    }
  }
};

// Fetch Zoho data and save to Mongo + MySQL
const fetchAttendanceRecords = async () => {
  try {
    await connectDB();
    const accessToken = await getAccessToken();

    const zohoResponse = await axios.get(
      `https://people.zoho.in/api/attendance/fetchLatestAttEntries`,
      {
        headers: {
          Authorization: `Zoho-oauthtoken ${accessToken}`,
        },
        params: {
          duration: 600,
          dateTimeFormat: "dd-MM-yyyy HH:mm:ss",
        },
      }
    );

    const resultArray = zohoResponse.data?.response?.result;
    if (!Array.isArray(resultArray)) {
      throw new Error("No employee records found");
    }

    const employees = resultArray.map((emp) => {
      const mappedEntries = emp.entries.map((entryObj) => {
        const date = Object.keys(entryObj)[0];
        const entryData = entryObj[date];

        return {
          date,
          singleRegEntries: entryData.singleRegEntries || {},
          attEntries: entryData.attEntries || [],
        };
      });

      return {
        FirstName: emp.firstName,
        LastName: emp.lastName,
        Email: emp.emailId,
        EmployeeID: emp.employeeId,
        Entries: mappedEntries,
      };
     
    });
    

    for (const emp of employees) {
      await saveOrUpdateAttendance(emp); // MongoDB
      await saveOrUpdateAttendanceMySQL(emp); // MySQL
      
    }

    console.log("✅ Attendance synced to MongoDB + MySQL successfully");
    return employees;
  } catch (error) {
    console.error(
      "❌ Error From Zoho Attendance:",
      error.response?.data || error.message
    );
    throw error;
  }
};

export default fetchAttendanceRecords;
