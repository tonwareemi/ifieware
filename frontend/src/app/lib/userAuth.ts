import { GoogleAuthProvider, signInWithPopup, type User } from "firebase/auth";
import auth from "../../firebase";
import { API } from "./api";

export type SyncedUser = {
  id: string;
  username?: string;
  email?: string;
  phoneNumber?: string;
  needsPhoneNumber?: boolean;
  isNewUser?: boolean;
  [key: string]: unknown;
};

export async function signInUserWithGoogle(): Promise<User> {
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: "select_account" });
  const credential = await signInWithPopup(auth, provider);
  return credential.user;
}

export async function syncUserWithGoogle(
  phoneNumber?: string,
): Promise<SyncedUser> {
  const user = auth.currentUser;
  if (!user) throw new Error("Sign in with Google to continue.");
  const idToken = await user.getIdToken(true);
  const res = await fetch(API("/users/auth/google"), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ idToken, phoneNumber }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || "Could not sync your Google account.");
  }
  return data as SyncedUser;
}

export function getGoogleAuthErrorMessage(error: any): string {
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
