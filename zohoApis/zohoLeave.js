import axios from "axios"; 
import connectDB from "../config/db.js";
import pool from "../config/mysql.js";
import Leave from "../models/leave.js";
import dayjs from "dayjs";
import customParseFormat from "dayjs/plugin/customParseFormat.js";

// ✅ Enable parsing custom date formats like "12-Aug-2025"
dayjs.extend(customParseFormat);

const getAccessToken = async () => {
    try {
        const response = await axios.post(
            "https://accounts.zoho.in/oauth/v2/token",
            null,
            {
                params: {
                    refresh_token: process.env.ZOHO_REFRESH_TOKEN_LEAVE_DETAILS,
                    client_id: process.env.CLIENT_ID,
                    client_secret: process.env.CLIENT_SECRET,
                    grant_type: "refresh_token",
                },
            }
        );
        return response.data.access_token;
    } catch (error) {
        console.error("❌ Error getting access token:", error.response?.data || error.message);
        throw error;
    }
};

// Utility to format date like "22-Aug-2025"
const formatDate = (dateObj) => {
    const months = ["Jan","Feb","Mar","Apr","May","Jun",
                    "Jul","Aug","Sep","Oct","Nov","Dec"];
    const day = String(dateObj.getDate()).padStart(2, "0");
    const month = months[dateObj.getMonth()];
    const year = dateObj.getFullYear();
    return `${day}-${month}-${year}`;
};


// 🔹 Store/Update employees in MySQL
const storeEmployeesInMySQL = async (employees) => {
  for (const emp of employees) {
    await pool.query(
      `INSERT INTO EmployeeLeaves(Leave_ID, ApprovalStatus,EmployeeID, EmployeeName, LeaveFromDate, LeaveToDate, Leavetype)
       VALUES (?, ?, ?, ?, ?, ?,?)
       ON DUPLICATE KEY UPDATE
       Leave_ID=VALUES(Leave_ID),
       ApprovalStatus=VALUES(ApprovalStatus),
       EmployeeID=VALUES(EmployeeID),
       EmployeeName=VALUES(EmployeeName),
       LeaveFromDate=VALUES(LeaveFromDate),
       LeaveToDate=VALUES(LeaveToDate),
       Leavetype=VALUES(Leavetype)`,
       
      [
        emp.UniqueKey,
        emp.ApprovalStatus,
        emp.EmployeeID,
        emp.EmployeeName,
        emp.LeaveFromDate,
        emp.LeaveToDate,
        emp.Leavetype,
        
        
      ]
    );
  }
  console.log("🖥️ LEAVE Details synced to MySQL");
};





const fetchLeaveRecords = async () => {
    try {
        await connectDB(); // ✅ Ensure DB connected

        const accessToken = await getAccessToken();

        const fromDate = "12-Aug-2025"; // fixed start date
       const toDate = formatDate(new Date()); // today's date
     
        const portalID = process.env.ZOHO_PORTAL_ID;

        const zohoResponse = await axios.get(
            "https://people.zoho.in/api/v2/leavetracker/leaves/records",
            {
                headers: {
                    Authorization: `Zoho-oauthtoken ${accessToken}`,
                },
                params: {
                    portalID,
                    from: fromDate,
                    to: toDate,
                    limit: 50,
                },
            }
        );

        const leaveRecordsObj = zohoResponse.data?.records;
if (!leaveRecordsObj) {
  console.log("⚠️ No leave records found in response.");
  return [];
}

// Get Zoho’s own unique keys
const recordKeys = Object.keys(leaveRecordsObj);


const employees = recordKeys.map(key => {
  const emp = leaveRecordsObj[key];
  let doj_1 = null;
  if(emp.From){
    doj_1 = dayjs(emp.From,"DD-MMM-YYYY").isValid()
    ? dayjs(emp.From,"DD-MMM-YYYY").format("YYYY-MM-DD")
    : null;
  }
  let doj_2 = null;
  if(emp.To){
    doj_2 = dayjs(emp.To,"DD-MMM-YYYY").isValid()
    ? dayjs(emp.To,"DD-MMM-YYYY").format("YYYY-MM-DD")
    : null;
  }
  return {
    UniqueKey: key,   // <-- Zoho’s LeaveRecordID        
    EmployeeName: emp.Employee,
    Leavetype: emp.Leavetype,
    LeaveFromDate: doj_1,
    LeaveToDate: doj_2,
    Reason: emp.Reason,
    EmployeeID: emp.EmployeeId,
    ApprovalStatus: emp.ApprovalStatus
  };
  
});

// Now safely upsert
await Leave.bulkWrite(
  employees.map(emp => ({
    updateOne: {
      filter: { UniqueKey: emp.UniqueKey },
      update: { $set: emp },
      upsert: true
    }
  }))
);

console.log("👽 Leave data synced with MongoDB ");
 // ✅ Store in MySQL
    await storeEmployeesInMySQL(employees);
return employees;
}        
catch (error) {
     console.error("❌ Error fetching/saving leave records:", error.response?.data || error.message);
     throw error;   
     }   
};

export default fetchLeaveRecords;
