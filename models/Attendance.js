// models/Attendance.js
import mongoose from "mongoose";

const attEntrySchema = new mongoose.Schema({
  checkInLocation: String,
  checkOutLocation: String,
  checkInTime: String,
  checkOutTime: String,
  sourceOfPunchIn: String,
  sourceOfPunchOut: String
}, { _id: false });

const singleRegEntrySchema = new mongoose.Schema({
  checkInTime: String,
  checkOutTime: String
}, { _id: false });

const dayEntrySchema = new mongoose.Schema({
  date: { type: String }, // e.g. "2025-08-26"
  attEntries: [attEntrySchema],
  singleRegEntries: singleRegEntrySchema
}, { _id: false });

const attendanceSchema = new mongoose.Schema({
  FirstName: { type: String },
  LastName: { type: String },
  Email: { type: String },
  EmployeeID: { type: String, unique: true, required: true },   // ✅ Unique employee
  Entries: [dayEntrySchema]                     // ✅ Array of days
}, { timestamps: true });

export default mongoose.model("Attendance", attendanceSchema);



