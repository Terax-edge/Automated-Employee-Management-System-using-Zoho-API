import mongoose from "mongoose";

const userSchema = new mongoose.Schema({
  FirstName: String,
  LastName: String,
  EmployeeID: { type: String, unique: true, required: true },
  DateOfJoining: String,
  Department: String,
  Designation: String,
  Status: String,
  Email: String,
  Phone: Number
}, { collection: "users" });   // explicitly tell mongoose to use "users" collection

const User = mongoose.model("User", userSchema);

export default User;
