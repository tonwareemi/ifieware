import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Check, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "../components2/ui/button";
import { Input } from "../components2/ui/input";
import { Label } from "../components2/ui/label";
import { PhoneInput } from "../components2/PhoneInput";
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "../components2/ui/tabs";
import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  updateProfile,
  signInWithEmailAndPassword,
  signOut,
} from "firebase/auth";
import auth from "../../firebase.ts";
import { BrandMark, Wordmark } from "../components/Brand";
import { API } from "../lib/api";
import { adminApi } from "../lib/adminAuth";
import {
  getGoogleAuthErrorMessage,
  signInUserWithGoogle,
  syncUserWithGoogle,
  type SyncedUser,
} from "../lib/userAuth";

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

function GoogleAuthButton({
  label,
  loading,
  onClick,
}: {
  label: string;
  loading: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={loading}
      className="flex h-11 w-full items-center justify-center gap-2.5 rounded-lg border border-border bg-card text-sm font-medium text-foreground shadow-sm transition-colors hover:bg-secondary/60 disabled:cursor-not-allowed disabled:opacity-60"
    >
      {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <GoogleIcon />}
      {loading ? "Connecting…" : label}
    </button>
  );
}

function AuthDivider() {
  return (
    <div className="my-5 flex items-center gap-3 text-[11px] text-muted-foreground">
      <span className="h-px flex-1 bg-border" />
      or
      <span className="h-px flex-1 bg-border" />
    </div>
  );
}

const PERKS = [
  "No credit card needed",
  "Set up in two minutes",
  "Built around your focus time",
];

export default function AuthForm() {
  const navigate = useNavigate();
  const [loginEmail, setLoginEmail] = useState("");
  const [loginPassword, setLoginPassword] = useState("");
  const [signupEmail, setSignupEmail] = useState("");
  const [signupPassword, setSignupPassword] = useState("");
  const [signupConfirmPassword, setSignupConfirmPassword] = useState("");
  const [signupName, setSignupName] = useState("");
  const [signupPhoneNumber, setSignupPhoneNumber] = useState("");
  const [agreedToTerms, setAgreedToTerms] = useState(false);
  const [activeTab, setActiveTab] = useState("login");
  const [isLogin, setIsLogin] = useState(false);
  const [loggingIn, setLoggingIn] = useState(false);
  const [signingUp, setSigningUp] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [googlePendingEmail, setGooglePendingEmail] = useState<string | null>(null);
  const [googlePendingIsNew, setGooglePendingIsNew] = useState(false);
  const [googlePhoneNumber, setGooglePhoneNumber] = useState("");
  const [savingGooglePhone, setSavingGooglePhone] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);

  useEffect(() => {
    let active = true;
    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      if (!active) return;
      if (!firebaseUser) {
        setIsAdmin(false);
        return;
      }
      try {
        await adminApi("/me");
        if (active) setIsAdmin(true);
      } catch {
        if (active) setIsAdmin(false);
      }
    });
    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  useEffect(() => {
    const user = localStorage.getItem("userScheduly");
    if (user) {
      setIsLogin(true);
    }
    if (isLogin) {
      navigate("/dashboard");
    }
  }, [isLogin]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loggingIn) return;
    setLoggingIn(true);
    try {
      // 1. Authenticate user credentials against the Firebase database
      const userCredential = await signInWithEmailAndPassword(
        auth,
        loginEmail,
        loginPassword,
      );
      const user = userCredential.user;

      const credential = await fetch(API(`/users/${user.uid}`));

      const result = await credential.json();
      localStorage.setItem("userScheduly", JSON.stringify(result));
      setIsLogin(true);

      navigate("/dashboard");
    } catch (error: any) {
      // 2. Intercept authentication failures cleanly
      console.error("Login failed:", error.code, error.message);
      toast.error(getAuthErrorMessage(error, "login"));
    } finally {
      setLoggingIn(false);
    }
  };

  const getAuthErrorMessage = (error: any, mode: "login" | "signup") => {
    const code = error?.code ?? "";
    switch (code) {
      case "auth/email-already-in-use":
        return "An account with this email already exists. Try logging in instead.";
      case "auth/invalid-email":
        return "Please enter a valid email address.";
      case "auth/weak-password":
        return "Password is too weak. Use at least 6 characters.";
      case "auth/user-not-found":
      case "auth/wrong-password":
      case "auth/invalid-credential":
        return "Incorrect email or password.";
      case "auth/too-many-requests":
        return "Too many attempts. Please wait a moment and try again.";
      case "auth/network-request-failed":
        return "Network error. Check your connection and try again.";
      default:
        return mode === "signup"
          ? "Could not create your account. Please try again."
          : "Could not sign you in. Please try again.";
    }
  };

  const handleSignup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!agreedToTerms) {
      toast.error("Please accept the Terms of Service and Privacy Policy.", {
        description: "You need to agree to them to create an account.",
      });
      return;
    }
    if (signupPassword !== signupConfirmPassword) {
      toast.error("Passwords don't match!", {
        description: "Please make sure both password fields are identical.",
      });
      return;
    }
    if (signingUp) return;
    setSigningUp(true);
    try {
      const user = await createUserWithEmailAndPassword(
        auth,
        signupEmail.trim(),
        signupPassword,
      );
      // Signed in
      const newUser = user.user;
      // console.log("User successfully created:", newUser);
      console.log("User ID:", newUser.uid);
      const api = fetch(API("/users"), {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          username: signupName,
          email: signupEmail,
          id: newUser.uid,
          phoneNumber: signupPhoneNumber,
        }),
      });

      const result = await api;
      if (!result.ok) {
        throw new Error(`HTTP error! status: ${result.status}`);
      }

      const data = await result.json();
      console.log("User created in backend:", data);

      localStorage.setItem("userScheduly", JSON.stringify(data));
      setIsLogin(true);
      await updateProfile(newUser, {
        displayName: signupName,
      });
      toast.success("Account created successfully!", {
        description: `Welcome to ifieware, ${signupName || "friend"}.`,
      });
      navigate("/dashboard");
    } catch (error: any) {
      const errorCode = error.code;
      const errorMessage = error.message;
      console.error("Signup failed:", errorCode, errorMessage);
      toast.error(getAuthErrorMessage(error, "signup"), {
        description:
          error?.code
            ? undefined
            : "Something went wrong while setting up your account.",
      });
    } finally {
      setSigningUp(false);
    }
  };

  const finishGoogleSignIn = (
    data: SyncedUser,
    wasCreated: boolean,
  ) => {
    const { isNewUser: _isNewUser, needsPhoneNumber: _needsPhoneNumber, ...profile } =
      data;
    localStorage.setItem("userScheduly", JSON.stringify(profile));
    toast.success(wasCreated ? "Account created with Google!" : "Signed in with Google", {
      description: wasCreated
        ? `Welcome to ifieware, ${profile.username || "friend"}.`
        : undefined,
    });
    setIsLogin(true);
    navigate("/dashboard");
  };

  const handleGoogleAuth = async () => {
    if (activeTab === "signup" && !agreedToTerms) {
      toast.error("Please accept the Terms of Service and Privacy Policy.", {
        description: "You need to agree to them to create an account.",
      });
      return;
    }
    if (googleLoading) return;
    setGoogleLoading(true);
    try {
      await signInUserWithGoogle();
      const data = await syncUserWithGoogle();
      if (data.needsPhoneNumber) {
        setGooglePendingIsNew(!!data.isNewUser);
        setGooglePendingEmail(data.email || auth.currentUser?.email || "");
        setGooglePhoneNumber(data.phoneNumber || "");
        return;
      }
      finishGoogleSignIn(data, !!data.isNewUser);
    } catch (error: any) {
      console.error("Google auth failed:", error);
      toast.error(getGoogleAuthErrorMessage(error));
    } finally {
      setGoogleLoading(false);
    }
  };

  const handleGooglePhoneSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (googlePendingIsNew && !agreedToTerms) {
      toast.error("Please accept the Terms of Service and Privacy Policy.", {
        description: "You need to agree to them to create an account.",
      });
      return;
    }
    if (savingGooglePhone) return;
    setSavingGooglePhone(true);
    try {
      const data = await syncUserWithGoogle(googlePhoneNumber.trim());
      const wasCreated = googlePendingIsNew;
      setGooglePendingEmail(null);
      setGooglePendingIsNew(false);
      finishGoogleSignIn(data, wasCreated);
    } catch (error: any) {
      console.error("Google phone update failed:", error);
      toast.error(
        error?.message || "Could not save your phone number. Please try again.",
      );
    } finally {
      setSavingGooglePhone(false);
    }
  };

  const cancelGooglePhoneStep = async () => {
    setGooglePendingEmail(null);
    setGooglePendingIsNew(false);
    setGooglePhoneNumber("");
    try {
      await signOut(auth);
    } catch (error) {
      console.error("Sign out after cancelled Google setup failed:", error);
    }
  };

  return (
    <div
      className="min-h-screen bg-background"
      style={{ fontFamily: "'DM Sans', sans-serif" }}
    >
      <div className="mx-auto grid min-h-screen max-w-[1440px] lg:grid-cols-[1.05fr_0.95fr]">
        {/* Brand panel */}
        <aside className="relative hidden overflow-hidden bg-primary px-12 py-10 text-primary-foreground lg:sticky lg:top-0 lg:flex lg:h-screen lg:flex-col lg:justify-between xl:px-16">
          <div className="pointer-events-none absolute -right-28 -top-28 h-80 w-80 rounded-full border border-white/10" />
          <div className="pointer-events-none absolute -bottom-36 -left-24 h-96 w-96 rounded-full border border-white/[0.06]" />
          <div className="pointer-events-none absolute right-16 top-1/3 text-[150px] leading-none text-white/[0.04]">
            ✧
          </div>

          <Link
            to="/"
            className="relative flex items-center gap-3"
            aria-label="ifieware home"
          >
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/10 p-2">
              <BrandMark className="h-full w-full text-[#f4f6eb]" />
            </span>
            <Wordmark className="text-xl text-[#fffef7]" />
          </Link>

          <div className="relative max-w-[30rem]">
            <p className="mb-5 flex items-center gap-2 text-xs font-medium text-[#b9cda8]">
              <span className="h-1.5 w-1.5 rounded-full bg-[#98ae79]" />
              The calm way to schedule
            </p>
            <h1 className="font-display text-[clamp(3rem,4.4vw,4.7rem)] font-normal leading-[1.02] tracking-[-0.02em] text-[#fffef7]">
              Good things take time.
              <br />
              <em className="text-[#c7d9b7]">Booking shouldn’t.</em>
            </h1>
            <p className="mt-6 max-w-sm text-sm leading-7 text-[#c6d3bd]">
              Less back-and-forth. More moving forward. It finds the time so you can
              do the work that matters.
            </p>
            <ul className="mt-8 space-y-3 text-sm text-[#d9e4cf]">
              {PERKS.map((perk) => (
                <li key={perk} className="flex items-center gap-2.5">
                  <span className="flex h-5 w-5 items-center justify-center rounded-full border border-[#7f9a70] text-[#c7d9b7]">
                    <Check className="h-3 w-3" />
                  </span>
                  {perk}
                </li>
              ))}
            </ul>
          </div>

          <div className="relative flex items-center justify-between gap-6 text-xs text-[#9db193]">
            <span>© {new Date().getFullYear()} ifieware</span>
            <span>A little more time for what matters.</span>
          </div>
        </aside>

        {/* Form panel */}
        <main className="relative flex min-h-screen flex-col px-5 py-6 sm:px-10 lg:px-14 xl:px-20">
          <div className="flex items-center justify-between">
            <Link
              to="/"
              className="flex items-center gap-2.5 lg:hidden"
              aria-label="ifieware home"
            >
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-secondary p-1.5 text-primary">
                <BrandMark className="h-full w-full" />
              </span>
              <Wordmark className="text-base text-foreground" />
            </Link>
            <div className="ml-auto flex items-center gap-5">
              {isAdmin && (
                <Link
                  to="/admin"
                  className="text-xs font-medium text-muted-foreground transition-colors hover:text-foreground"
                >
                  Admin console
                </Link>
              )}
              <Link
                to="/"
                className="inline-flex items-center gap-2 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground"
              >
                Back to home <span aria-hidden="true">↗</span>
              </Link>
            </div>
          </div>

          <div className="flex flex-1 items-center justify-center py-10 lg:py-14">
            <div className="w-full max-w-[430px]">
              <div className="mb-8">
                <span className="inline-flex items-center gap-2 rounded-full border border-border bg-secondary/60 px-3 py-1 text-[11px] font-medium text-secondary-foreground">
                  <span className="h-1.5 w-1.5 rounded-full bg-primary" />
                  Welcome to ifieware
                </span>
                <h2 className="mt-5 font-display text-[2.65rem] font-normal leading-[1.05] tracking-[-0.02em] text-foreground">
                  Your time, handled.
                </h2>
                <p className="mt-2 text-sm leading-6 text-muted-foreground">
                  Sign in to pick up where you left off, or create an account to
                  start booking.
                </p>
              </div>

              {googlePendingEmail !== null && (
                <div className="rounded-2xl border border-border bg-card p-6 shadow-[0_24px_60px_-42px_rgba(35,76,59,0.45)] sm:p-7">
                  <div className="mb-6">
                    <h3 className="text-base font-semibold text-foreground">
                      {googlePendingIsNew ? "Almost there" : "One more detail"}
                    </h3>
                    <p className="mt-1 text-xs leading-5 text-muted-foreground">
                      You&rsquo;re signed in as{" "}
                      {googlePendingEmail || "your Google account"}. Add a phone
                      number so we can send you appointment alerts.
                    </p>
                  </div>
                  <form onSubmit={handleGooglePhoneSubmit} className="space-y-4">
                    <div className="space-y-1.5">
                      <Label
                        htmlFor="google-phone"
                        className="text-xs font-medium text-foreground"
                      >
                        Phone number
                      </Label>
                      <PhoneInput
                        id="google-phone"
                        placeholder="712 345 678"
                        value={googlePhoneNumber}
                        onChange={setGooglePhoneNumber}
                        required
                      />
                    </div>
                    {googlePendingIsNew && (
                      <div className="flex items-start gap-2.5 rounded-lg border border-border bg-secondary/40 px-3 py-2.5">
                        <input
                          id="google-signup-terms"
                          type="checkbox"
                          checked={agreedToTerms}
                          onChange={(e) => setAgreedToTerms(e.target.checked)}
                          className="mt-0.5 h-4 w-4 shrink-0 cursor-pointer accent-primary"
                          required
                        />
                        <label
                          htmlFor="google-signup-terms"
                          className="cursor-pointer text-[11px] leading-5 text-muted-foreground"
                        >
                          I agree to the{" "}
                          <Link
                            to="/terms"
                            className="font-medium text-foreground underline underline-offset-2 hover:text-primary"
                          >
                            Terms of Service
                          </Link>{" "}
                          and{" "}
                          <Link
                            to="/privacy"
                            className="font-medium text-foreground underline underline-offset-2 hover:text-primary"
                          >
                            Privacy Policy
                          </Link>
                          .
                        </label>
                      </div>
                    )}
                    <Button
                      type="submit"
                      disabled={savingGooglePhone}
                      className="h-11 w-full rounded-lg bg-primary text-primary-foreground shadow-sm shadow-primary/20 hover:bg-primary/90"
                    >
                      {savingGooglePhone && (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      )}
                      {savingGooglePhone
                        ? "Saving…"
                        : googlePendingIsNew
                          ? "Create account"
                          : "Save and continue"}
                    </Button>
                    <button
                      type="button"
                      onClick={cancelGooglePhoneStep}
                      className="w-full text-center text-[11px] text-muted-foreground transition-colors hover:text-foreground"
                    >
                      Cancel
                    </button>
                  </form>
                </div>
              )}

              {googlePendingEmail === null && (
              <Tabs
                value={activeTab}
                onValueChange={setActiveTab}
                className="w-full gap-4"
              >
                <TabsList className="grid h-11 w-full grid-cols-2 rounded-xl bg-secondary p-1 text-muted-foreground">
                  <TabsTrigger
                    value="login"
                    className="rounded-lg text-sm data-[state=active]:bg-card data-[state=active]:text-foreground data-[state=active]:shadow-sm"
                  >
                    Log in
                  </TabsTrigger>
                  <TabsTrigger
                    value="signup"
                    className="rounded-lg text-sm data-[state=active]:bg-card data-[state=active]:text-foreground data-[state=active]:shadow-sm"
                  >
                    Create account
                  </TabsTrigger>
                </TabsList>

                <TabsContent value="login">
                  <div className="rounded-2xl border border-border bg-card p-6 shadow-[0_24px_60px_-42px_rgba(35,76,59,0.45)] sm:p-7">
                    <div className="mb-6">
                      <h3 className="text-base font-semibold text-foreground">
                        Welcome back
                      </h3>
                      <p className="mt-1 text-xs text-muted-foreground">
                        Enter your details to open your calendar.
                      </p>
                    </div>
                    <GoogleAuthButton
                      label="Continue with Google"
                      loading={googleLoading}
                      onClick={handleGoogleAuth}
                    />
                    <AuthDivider />
                    <form onSubmit={handleLogin} className="space-y-4">
                      <div className="space-y-1.5">
                        <Label
                          htmlFor="login-email"
                          className="text-xs font-medium text-foreground"
                        >
                          Email
                        </Label>
                        <Input
                          id="login-email"
                          type="email"
                          placeholder="you@example.com"
                          value={loginEmail}
                          onChange={(e) => setLoginEmail(e.target.value)}
                          autoComplete="email"
                          className="h-11 rounded-lg border-border bg-input-background"
                          required
                        />
                      </div>
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between">
                          <Label
                            htmlFor="login-password"
                            className="text-xs font-medium text-foreground"
                          >
                            Password
                          </Label>
                          <button
                            type="button"
                            className="text-[11px] font-medium text-muted-foreground transition-colors hover:text-primary"
                          >
                            Forgot password?
                          </button>
                        </div>
                        <Input
                          id="login-password"
                          type="password"
                          placeholder="••••••••"
                          value={loginPassword}
                          onChange={(e) => setLoginPassword(e.target.value)}
                          autoComplete="current-password"
                          className="h-11 rounded-lg border-border bg-input-background"
                          required
                        />
                      </div>
                      <Button
                        type="submit"
                        disabled={loggingIn}
                        className="h-11 w-full rounded-lg bg-primary text-primary-foreground shadow-sm shadow-primary/20 hover:bg-primary/90"
                      >
                        {loggingIn && <Loader2 className="h-4 w-4 animate-spin" />}
                        {loggingIn ? "Logging in…" : "Log in"}
                      </Button>
                    </form>
                    <p className="mt-5 text-center text-[11px] leading-5 text-muted-foreground">
                      By continuing you agree to our{" "}
                      <Link
                        to="/terms"
                        className="underline underline-offset-2 hover:text-foreground"
                      >
                        terms
                      </Link>{" "}
                      and{" "}
                      <Link
                        to="/privacy"
                        className="underline underline-offset-2 hover:text-foreground"
                      >
                        privacy policy
                      </Link>
                      .
                    </p>
                  </div>
                </TabsContent>

                <TabsContent value="signup">
                  <div className="rounded-2xl border border-border bg-card p-6 shadow-[0_24px_60px_-42px_rgba(35,76,59,0.45)] sm:p-7">
                    <div className="mb-6">
                      <h3 className="text-base font-semibold text-foreground">
                        Create your account
                      </h3>
                      <p className="mt-1 text-xs text-muted-foreground">
                        A calmer calendar is two minutes away.
                      </p>
                    </div>
                    <GoogleAuthButton
                      label="Sign up with Google"
                      loading={googleLoading}
                      onClick={handleGoogleAuth}
                    />
                    <AuthDivider />
                    <form onSubmit={handleSignup} className="space-y-4">
                      <div className="space-y-1.5">
                        <Label
                          htmlFor="signup-name"
                          className="text-xs font-medium text-foreground"
                        >
                          Full name
                        </Label>
                        <Input
                          id="signup-name"
                          type="text"
                          placeholder="Jamie Lee"
                          value={signupName}
                          onChange={(e) => setSignupName(e.target.value)}
                          autoComplete="name"
                          className="h-11 rounded-lg border-border bg-input-background"
                          required
                        />
                      </div>
                      <div className="space-y-1.5">
                        <Label
                          htmlFor="signup-email"
                          className="text-xs font-medium text-foreground"
                        >
                          Email
                        </Label>
                        <Input
                          id="signup-email"
                          type="email"
                          placeholder="you@example.com"
                          value={signupEmail}
                          onChange={(e) => setSignupEmail(e.target.value)}
                          autoComplete="email"
                          className="h-11 rounded-lg border-border bg-input-background"
                          required
                        />
                      </div>
                      <div className="space-y-1.5">
                        <Label
                          htmlFor="signup-phone"
                          className="text-xs font-medium text-foreground"
                        >
                          Phone number
                        </Label>
                        <PhoneInput
                          id="signup-phone"
                          placeholder="712 345 678"
                          value={signupPhoneNumber}
                          onChange={setSignupPhoneNumber}
                          required
                        />
                      </div>
                      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                        <div className="space-y-1.5">
                          <Label
                            htmlFor="signup-password"
                            className="text-xs font-medium text-foreground"
                          >
                            Password
                          </Label>
                          <Input
                            id="signup-password"
                            type="password"
                            placeholder="••••••••"
                            value={signupPassword}
                            onChange={(e) => setSignupPassword(e.target.value)}
                            autoComplete="new-password"
                            className="h-11 rounded-lg border-border bg-input-background"
                            required
                          />
                        </div>
                        <div className="space-y-1.5">
                          <Label
                            htmlFor="signup-confirm-password"
                            className="text-xs font-medium text-foreground"
                          >
                            Confirm password
                          </Label>
                          <Input
                            id="signup-confirm-password"
                            type="password"
                            placeholder="••••••••"
                            value={signupConfirmPassword}
                            onChange={(e) =>
                              setSignupConfirmPassword(e.target.value)
                            }
                            autoComplete="new-password"
                            className="h-11 rounded-lg border-border bg-input-background"
                            required
                          />
                        </div>
                      </div>
                      <div className="flex items-start gap-2.5 rounded-lg border border-border bg-secondary/40 px-3 py-2.5">
                        <input
                          id="signup-terms"
                          type="checkbox"
                          checked={agreedToTerms}
                          onChange={(e) => setAgreedToTerms(e.target.checked)}
                          className="mt-0.5 h-4 w-4 shrink-0 cursor-pointer accent-primary"
                          required
                        />
                        <label
                          htmlFor="signup-terms"
                          className="cursor-pointer text-[11px] leading-5 text-muted-foreground"
                        >
                          I agree to the{" "}
                          <Link
                            to="/terms"
                            className="font-medium text-foreground underline underline-offset-2 hover:text-primary"
                          >
                            Terms of Service
                          </Link>{" "}
                          and{" "}
                          <Link
                            to="/privacy"
                            className="font-medium text-foreground underline underline-offset-2 hover:text-primary"
                          >
                            Privacy Policy
                          </Link>
                          .
                        </label>
                      </div>
                      <Button
                        type="submit"
                        disabled={signingUp}
                        className="h-11 w-full rounded-lg bg-primary text-primary-foreground shadow-sm shadow-primary/20 hover:bg-primary/90"
                      >
                        {signingUp && <Loader2 className="h-4 w-4 animate-spin" />}
                        {signingUp ? "Creating account…" : "Create account"}
                      </Button>
                    </form>
                    <p className="mt-5 text-center text-[11px] leading-5 text-muted-foreground">
                      Free to start. No credit card. No pressure.
                    </p>
                  </div>
                </TabsContent>
              </Tabs>
              )}
            </div>
          </div>

          <p className="text-center text-[11px] text-muted-foreground lg:hidden">
            © {new Date().getFullYear()} ifieware
          </p>
        </main>
      </div>
    </div>
  );
}
