import {
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from "firebase/auth";
import auth from "../../firebase";
import { API } from "./api";

export function isGoogleUser(user: User | null): boolean {
  if (!user) return false;
  return user.providerData.some((provider) => provider.providerId === "google.com");
}

export function waitForAuthReady(): Promise<User | null> {
  return new Promise((resolve) => {
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      unsubscribe();
      resolve(user);
    });
  });
}

export function subscribeToAuth(callback: (user: User | null) => void) {
  return onAuthStateChanged(auth, callback);
}

export async function signInClientWithGoogle(): Promise<User> {
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: "select_account" });
  const credential = await signInWithPopup(auth, provider);
  return credential.user;
}

export async function signOutClient() {
  await signOut(auth);
}

export async function getClientIdToken(forceRefresh = false): Promise<string> {
  const user = auth.currentUser;
  if (!user) throw new Error("Sign in with Google to continue.");
  return user.getIdToken(forceRefresh);
}

export async function syncClientWithBackend() {
  const token = await getClientIdToken(true);
  const res = await fetch(API("/clients/auth/google"), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ idToken: token }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || "Could not sync your Google account.");
  }
  return data;
}

export async function clientFetch(
  path: string,
  options: RequestInit = {},
): Promise<Response> {
  const token = await getClientIdToken();
  return fetch(API(path), {
    ...options,
    headers: {
      ...(options.headers || {}),
      Authorization: `Bearer ${token}`,
    },
  });
}

export function getClientErrorMessage(error: any): string {
  const code = error?.code ?? "";
  switch (code) {
    case "auth/popup-closed-by-user":
    case "auth/cancelled-popup-request":
      return "Google sign-in was cancelled.";
    case "auth/popup-blocked":
      return "Your browser blocked the Google sign-in popup. Allow popups and try again.";
    case "auth/account-exists-with-different-credential":
      return "An account with this email already exists using another sign-in method.";
    case "auth/network-request-failed":
      return "Network error. Check your connection and try again.";
    default:
      return error?.message || "Could not sign in with Google. Please try again.";
  }
}
