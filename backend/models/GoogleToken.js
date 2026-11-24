import mongoose from "mongoose";

const googleTokenSchema = new mongoose.Schema(
  {
    userId: { type: String, required: true, unique: true },
    tokens: { type: mongoose.Schema.Types.Mixed, required: true },
  },
  { timestamps: true }
);

export default mongoose.model("GoogleToken", googleTokenSchema);
