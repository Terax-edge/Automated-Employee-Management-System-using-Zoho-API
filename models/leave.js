// models/Leave.js
import mongoose from "mongoose";

const leaveSchema = new mongoose.Schema(
  {
    UniqueKey: { type: String, required: true },   // auto-incremented number
         
    EmployeeName: String,
    Leavetype: String,
    LeaveFromDate: String,
    LeaveToDate: String,
    Reason: String,
    EmployeeID: String,
    ApprovalStatus: String,
  },
  { timestamps: true }
);

const Leave = mongoose.model("Leave", leaveSchema);

export default Leave;
