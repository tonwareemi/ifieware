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
  updateProfile,
  signInWithEmailAndPassword,
} from "firebase/auth";
import auth from "../../firebase.ts";
import { BrandMark, Wordmark } from "../components/Brand";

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
  const [isLogin, setIsLogin] = useState(false);
  const [loggingIn, setLoggingIn] = useState(false);
  const [signingUp, setSigningUp] = useState(false);
  const apiUrl = import.meta.env.VITE_API_URL || "http://localhost:3000";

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

      const credential = await fetch(`${apiUrl}/users/${user.uid}`);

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
      const api = fetch(`${apiUrl}/users/`, {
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
            <Link
              to="/"
              className="ml-auto inline-flex items-center gap-2 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground"
            >
              Back to home <span aria-hidden="true">↗</span>
            </Link>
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

              <Tabs defaultValue="login" className="w-full gap-4">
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
                      By continuing you agree to our terms and privacy policy.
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
