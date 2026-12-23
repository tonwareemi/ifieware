import dotenv from "dotenv";
import path from "node:path";
import { fileURLToPath } from "node:url";

// Always load whatsapp-service/.env first, even when the process is started
// from the repository root. dotenv does not overwrite already-set platform
// variables (Render injects env vars directly).
const serviceRoot = fileURLToPath(new URL(".", import.meta.url));
dotenv.config({ path: path.resolve(serviceRoot, ".env") });
dotenv.config();
