import { useState } from "react";
import { Link } from "react-router-dom";
import {
  GoogleAuthProvider,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
} from "firebase/auth";
import { ArrowLeft, Loader2, LockKeyhole, ShieldCheck } from "lucide-react";
import auth from "../../../firebase";
import { BrandMark, Wordmark } from "../Brand";
import { inputClass, labelClass } from "./ui";

function GoogleIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.27-4.74 3.27-8.1Z"
      />
      <path
        fill="#34A853"
        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84A11 11 0 0 0 12 23Z"
      />
      <path
        fill="#FBBC05"
        d="M5.84 14.1a6.6 6.6 0 0 1 0-4.2V7.06H2.18a11 11 0 0 0 0 9.88l3.66-2.84Z"
      />
      <path
        fill="#EA4335"
        d="M12 5.37c1.62 0 3.06.56 4.2 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1A11 11 0 0 0 2.18 7.06l3.66 2.84C6.71 7.3 9.14 5.37 12 5.37Z"
      />
    </svg>
  );
}

function friendlyError(error: any) {
  const code = error?.code || "";
  if (code === "auth/invalid-credential" || code === "auth/wrong-password" || code === "auth/user-not-found") {
    return "Incorrect email or password.";
  }
  if (code === "auth/too-many-requests") return "Too many attempts. Try again in a moment.";
  if (code === "auth/popup-closed-by-user" || code === "auth/cancelled-popup-request") {
    return "Google sign-in was cancelled.";
  }
  if (code === "auth/popup-blocked") return "Your browser blocked the sign-in popup.";
  return error?.message || "Could not sign you in. Please try again.";
}

export default function AdminLogin({
  status,
  email,
  error,
}: {
  status: "signed_out" | "forbidden" | "error";
  email?: string;
  error?: string;
}) {
  const [loginEmail, setLoginEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState<"email" | "google" | "signout" | null>(null);
  const [localError, setLocalError] = useState("");

  const handleEmail = async (event: React.FormEvent) => {
    event.preventDefault();
    if (busy) return;
    setLocalError("");
    setBusy("email");
    try {
      await signInWithEmailAndPassword(auth, loginEmail.trim(), password);
    } catch (err: any) {
      setLocalError(friendlyError(err));
    } finally {
      setBusy(null);
    }
  };

  const handleGoogle = async () => {
    if (busy) return;
    setLocalError("");
    setBusy("google");
    try {
      const provider = new GoogleAuthProvider();
      provider.setCustomParameters({ prompt: "select_account" });
      await signInWithPopup(auth, provider);
    } catch (err: any) {
      setLocalError(friendlyError(err));
    } finally {
      setBusy(null);
    }
  };

  const switchAccount = async () => {
    setBusy("signout");
    try {
      await signOut(auth);
    } finally {
      setBusy(null);
    }
  };

  const accessIssue = status !== "signed_out" ? error || "This account does not have admin access." : "";

  return (
    <div
      className="min-h-screen bg-background"
      style={{ fontFamily: "'DM Sans', sans-serif" }}
    >
      <div className="mx-auto grid min-h-screen max-w-[1400px] lg:grid-cols-[0.9fr_1.1fr]">
        <aside className="relative hidden overflow-hidden bg-primary px-12 py-10 text-primary-foreground lg:flex lg:flex-col lg:justify-between xl:px-16">
          <div className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full border border-white/10" />
          <div className="pointer-events-none absolute -bottom-32 -left-20 h-96 w-96 rounded-full border border-white/[0.06]" />
          <div className="pointer-events-none absolute right-14 top-1/3 text-[150px] leading-none text-white/[0.04]">
            ✧
          </div>

          <Link to="/" className="relative flex items-center gap-3" aria-label="ifieware home">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/10 p-2">
              <BrandMark className="h-full w-full text-[#f4f6eb]" />
            </span>
            <Wordmark className="text-xl text-[#fffef7]" />
          </Link>

          <div className="relative max-w-md">
            <p className="mb-5 flex items-center gap-2 text-xs font-medium text-[#b9cda8]">
              <span className="h-1.5 w-1.5 rounded-full bg-[#98ae79]" />
              Platform administration
            </p>
            <h1 className="font-display text-[clamp(2.8rem,4.2vw,4.3rem)] font-normal leading-[1.03] tracking-[-0.02em] text-[#fffef7]">
              One clear view of the whole platform.
            </h1>
            <p className="mt-6 max-w-sm text-sm leading-7 text-[#c6d3bd]">
              Manage every vendor and client record, follow each Paystack
              payment from checkout to payout, and see exactly what the site
              earns.
            </p>
            <div className="mt-9 grid gap-3 text-sm text-[#d9e4cf]">
              {[
                "Edit vendor profiles, booking rules, services and payout details",
                "Review payments, refunds and payout status in one ledger",
                "Profit calculated from collected fees, refunds and Paystack costs",
              ].map((line) => (
                <div key={line} className="flex items-start gap-3">
                  <span className="mt-0.5 flex h-5 w-5 flex-shrink-0 items-center justify-center rounded-full border border-[#7f9a70] text-[#c7d9b7]">
                    <ShieldCheck className="h-3 w-3" />
                  </span>
                  <span className="leading-6">{line}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="relative text-xs text-[#9db193]">
            Access is limited to admin emails and UIDs configured on the server.
          </div>
        </aside>

        <main className="relative flex min-h-screen flex-col px-5 py-6 sm:px-10 lg:px-16">
          <div className="flex items-center justify-between">
            <Link to="/" className="flex items-center gap-2.5 lg:hidden" aria-label="ifieware home">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-secondary p-1.5 text-primary">
                <BrandMark className="h-full w-full" />
              </span>
              <Wordmark className="text-base text-foreground" />
            </Link>
            <Link
              to="/"
              className="ml-auto inline-flex items-center gap-2 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground"
            >
              <ArrowLeft className="h-3.5 w-3.5" /> Back to site
            </Link>
          </div>

          <div className="flex flex-1 items-center justify-center py-10">
            <div className="w-full max-w-[430px]">
              <span className="inline-flex items-center gap-2 rounded-full border border-border bg-secondary/60 px-3 py-1 text-[11px] font-medium text-secondary-foreground">
                <LockKeyhole className="h-3 w-3" /> Admin console
              </span>
              <h2 className="mt-5 font-display text-[2.55rem] font-normal leading-[1.05] tracking-[-0.02em] text-foreground">
                Sign in to admin.
              </h2>
              <p className="mt-2 text-sm leading-6 text-muted-foreground">
                Use the Firebase account whose email or UID is configured as a
                platform admin.
              </p>

              {accessIssue && (
                <div className="mt-5 rounded-xl border border-[#f0c9bc] bg-[#fbeae4] px-4 py-3 text-xs leading-5 text-[#8f4130]">
                  {accessIssue}
                  {email && (
                    <div className="mt-1 font-semibold text-[#7b3526]">
                      Signed in as {email}
                    </div>
                  )}
                  {(status === "forbidden" || status === "error") && (
                    <button
                      type="button"
                      onClick={switchAccount}
                      disabled={busy !== null}
                      className="mt-2 inline-flex items-center gap-1.5 rounded-lg border border-[#d9a797] bg-white/60 px-2.5 py-1 text-[11px] font-semibold text-[#7b3526] transition-colors hover:bg-white disabled:opacity-50"
                    >
                      {busy === "signout" && <Loader2 className="h-3 w-3 animate-spin" />}
                      Use another account
                    </button>
                  )}
                </div>
              )}

              <div className="mt-6 rounded-2xl border border-border bg-card p-6 shadow-[0_24px_60px_-42px_rgba(35,76,59,0.45)] sm:p-7">
                <button
                  type="button"
                  onClick={handleGoogle}
                  disabled={busy !== null}
                  className="flex h-11 w-full items-center justify-center gap-2.5 rounded-lg border border-border bg-card text-sm font-medium text-foreground shadow-sm transition-colors hover:bg-secondary/60 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {busy === "google" ? <Loader2 className="h-4 w-4 animate-spin" /> : <GoogleIcon />}
                  {busy === "google" ? "Connecting…" : "Continue with Google"}
                </button>

                <div className="my-5 flex items-center gap-3 text-[11px] text-muted-foreground">
                  <span className="h-px flex-1 bg-border" />
                  or use email
                  <span className="h-px flex-1 bg-border" />
                </div>

                <form onSubmit={handleEmail} className="space-y-4">
                  <div>
                    <label htmlFor="admin-email" className={labelClass}>
                      Admin email
                    </label>
                    <input
                      id="admin-email"
                      type="email"
                      autoComplete="email"
                      required
                      value={loginEmail}
                      onChange={(event) => setLoginEmail(event.target.value)}
                      placeholder="owner@example.com"
                      className={inputClass}
                    />
                  </div>
                  <div>
                    <label htmlFor="admin-password" className={labelClass}>
                      Password
                    </label>
                    <input
                      id="admin-password"
                      type="password"
                      autoComplete="current-password"
                      required
                      value={password}
                      onChange={(event) => setPassword(event.target.value)}
                      placeholder="••••••••"
                      className={inputClass}
                    />
                  </div>
                  {localError && (
                    <p className="rounded-lg border border-[#f0c9bc] bg-[#fbeae4] px-3 py-2 text-xs text-[#8f4130]">
                      {localError}
                    </p>
                  )}
                  <button
                    type="submit"
                    disabled={busy !== null}
                    className="flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-primary text-sm font-semibold text-primary-foreground shadow-sm shadow-primary/20 transition-colors hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {busy === "email" && <Loader2 className="h-4 w-4 animate-spin" />}
                    {busy === "email" ? "Signing in…" : "Sign in to admin"}
                  </button>
                </form>
              </div>

              <p className="mt-4 text-center text-[11px] leading-5 text-muted-foreground">
                Admin access is verified on the server against{" "}
                <code className="rounded bg-secondary px-1 py-0.5 text-[10px]">ADMIN_EMAILS</code>{" "}
                or <code className="rounded bg-secondary px-1 py-0.5 text-[10px]">ADMIN_UIDS</code>.
              </p>
            </div>
          </div>
        </main>
      </div>
    </div>
  );
}
