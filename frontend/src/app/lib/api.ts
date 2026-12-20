const API_BASE = (
  import.meta.env.VITE_API_URL || "http://localhost:3000"
).replace(/\/+$/, "");

export const API = (path: string) => {
  const normalized = path.startsWith("/") ? path : `/${path}`;
  const withApiPrefix =
    normalized === "/api" || normalized.startsWith("/api/")
      ? normalized
      : `/api${normalized}`;
  return `${API_BASE}${withApiPrefix}`;
};
