import mongoose from "mongoose";

// Persists Baileys linked-device credentials (creds + signal keys) in MongoDB
// so the session survives Render restarts and redeployments.
const whatsappAuthStateSchema = new mongoose.Schema(
  {
    key: { type: String, required: true, unique: true, index: true },
    value: { type: String, required: true },
  },
  { timestamps: true }
);

export default mongoose.model("WhatsAppAuthState", whatsappAuthStateSchema);
