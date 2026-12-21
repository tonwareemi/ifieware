import auth from "../../firebase";
import { API } from "./api";

export class AdminApiError extends Error {
  status: number;
  payload: any;
  constructor(message: string, status: number, payload?: any) {
    super(message);
    this.name = "AdminApiError";
    this.status = status;
    this.payload = payload;
  }
}

export async function getAdminToken(): Promise<string> {
  const user = auth.currentUser;
  if (!user) throw new AdminApiError("Sign in with an admin account.", 401);
  return user.getIdToken();
}

export async function adminFetch(
  path: string,
  options: RequestInit = {},
): Promise<Response> {
  const token = await getAdminToken();
  const normalized = path.startsWith("/") ? path : `/${path}`;
  return fetch(API(`/admin${normalized}`), {
    ...options,
    headers: {
      ...(options.headers || {}),
      Authorization: `Bearer ${token}`,
    },
  });
}

export async function adminApi<T = any>(
  path: string,
  options: RequestInit = {},
): Promise<T> {
  const res = await adminFetch(path, options);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new AdminApiError(
      data?.error || data?.message || `Request failed (${res.status})`,
      res.status,
      data,
    );
  }
  return data as T;
}

export function jsonRequest(method: string, body: unknown): RequestInit {
  return {
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  };
}
