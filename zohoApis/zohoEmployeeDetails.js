//zohoEmployeeDetails.js 
import axios from "axios";
import User from "../models/User.js";
import pool from "../config/mysql.js";
import dayjs from "dayjs";
import customParseFormat from "dayjs/plugin/customParseFormat.js";

// ✅ Enable parsing custom date formats like "12-Aug-2025"
dayjs.extend(customParseFormat);

// Get a new access token from refresh token
const getAccessToken = async () => {
  try {
    const response = await axios.post(
      "https://accounts.zoho.in/oauth/v2/token",
      null,
      {
        params: {
          refresh_token: process.env.ZOHO_REFRESH_TOKEN_EM_DETAILS,
          client_id: process.env.CLIENT_ID,
          client_secret: process.env.CLIENT_SECRET,
          grant_type: "refresh_token",
        },
      }
    );
    return response.data.access_token;
  } catch (error) {
    console.error("Error getting access token:", error.response?.data || error.message);
    throw error;
  }
};

// 🔹 Store/Update employees in MySQL
const storeEmployeesInMySQL = async (employees) => {
  

  for (const emp of employees) {

    const sanitizePhone = (val) => {
  // Remove any non-digit characters (e.g., spaces, dashes, parentheses)
  const cleaned = val.replace(/\D/g, '');

  // If it's a valid number, return it as an integer; otherwise, return null
  return cleaned.length > 0 ? parseInt(cleaned) : null;
};

// Usage
emp.Phone = sanitizePhone(emp.Phone);

    await pool.query(
      `INSERT INTO Employee(EmployeeID, FirstName, LastName, Email, Department, Designation, Status, Phone_no)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE
       FirstName=VALUES(FirstName),
       LastName=VALUES(LastName),
       Email=VALUES(Email),
       Department=VALUES(Department),
       Designation=VALUES(Designation),
       Status=VALUES(Status),
       Phone_no=VALUES(Phone_no)`,
      [
        emp.EmployeeID,
        emp.FirstName,
        emp.LastName,
        emp.Email,
        emp.Department,
        emp.Designation,
        emp.Status,
        emp.Phone,
      ]
    );
  }
  console.log("🖥️ Employee Details synced to MySQL");
};

const zohoEmployeeDetails = async () => {
  try {
    const accessToken = await getAccessToken();

    const formLinkName = "employee"; 
    const sIndex = 0;
    const limit = 200;

    const zohoResponse = await axios.get(
      `https://people.zoho.in/people/api/forms/${formLinkName}/getRecords?sIndex=${sIndex}&limit=${limit}`,
      {
        headers: {
          Authorization: `Zoho-oauthtoken ${accessToken}`,
        },
      }
    );

    const resultArray = zohoResponse.data?.response?.result;
   
    if (!Array.isArray(resultArray)) {
      throw new Error("No employee records found");
    }

    const employeesRaw = resultArray.flatMap(item => {
      const key = Object.keys(item)[0];
      return item[key];
    });

    // ✅ Parse and convert DateOfJoining into MySQL format (YYYY-MM-DD)
    const employees = employeesRaw.map(emp => {
      let doj = null;
      if (emp.Dateofjoining) {
        doj = dayjs(emp.Dateofjoining, "DD-MMM-YYYY").isValid()
          ? dayjs(emp.Dateofjoining, "DD-MMM-YYYY").format("YYYY-MM-DD")
          : null;
      }

      return {
        FirstName: emp.FirstName,
        LastName: emp.LastName,
        Email: emp.EmailID,
        Phone: emp.Work_phone,
        EmployeeID: emp.EmployeeID,
        Department: emp.Department,
        DateOfJoining: doj,  // ✅ safe format for MySQL
        Designation: emp.Designation,
        Status: emp.Employeestatus
      };
    });

    // ✅ Store in MongoDB
  for (const emp of employees) {
      await User.updateOne(
        { EmployeeID: emp.EmployeeID }, // search by unique field
        { $set: emp },                  // update if exists
        { upsert: true }                // insert if not exists
      );
    }  

    console.log("👽 Employee Details stored/updated in MongoDB");

    // ✅ Store in MySQL
    await storeEmployeesInMySQL(employees);

    return employees;

  } catch (error) {
    console.error("Error fetching/saving employee details:", error.response?.data || error.message);
    throw error;
  }
};

export default zohoEmployeeDetails;

