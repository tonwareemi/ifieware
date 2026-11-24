import { useEffect, useState } from "react";
import { useNavigate } from 'react-router-dom';
import { Zap } from "lucide-react";
import { Button } from "./components2/ui/button";
import { Input } from "./components2/ui/input";
import { Label } from "./components2/ui/label";
import { PhoneInput } from "./components2/PhoneInput";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "./components2/ui/card";
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "./components2/ui/tabs";
import {
  createUserWithEmailAndPassword,
  updateProfile,
  signInWithEmailAndPassword,
} from "firebase/auth";
import auth from "../firebase.ts";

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
  const apiUrl = import.meta.env.VITE_API_URL || "http://localhost:3000";


  useEffect(()=>{
      const user = localStorage.getItem("userScheduly");
      if(user){
        setIsLogin(true);
      }
      if(isLogin){
      navigate("/dashboard");
      }
    },[isLogin])

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      // 1. Authenticate user credentials against the Firebase database
      const userCredential = await signInWithEmailAndPassword(
        auth,
        loginEmail,
        loginPassword,
      );
      const user = userCredential.user;

      const credential = await fetch(`${apiUrl}/users/${user.uid}`);
      
      const result = await  credential.json();
      localStorage.setItem('userScheduly', JSON.stringify(result));
      setIsLogin(true);

      navigate("/dashboard");
    } catch (error: any) {
      // 2. Intercept authentication failures cleanly
      console.error("Login failed:", error.code, error.message);
    }
  };

  const handleSignup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (signupPassword !== signupConfirmPassword) {
      alert("Passwords don't match!");
      return;
    }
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
      
      localStorage.setItem('userScheduly', JSON.stringify(data));
      setIsLogin(true);
       await updateProfile(newUser, {
        displayName: signupName,
      });
      navigate("/dashboard");

    } catch (error: any) {
      const errorCode = error.code;
      const errorMessage = error.message;
      console.error("Signup failed:", errorCode, errorMessage);
    }
  };

  return (
    <>
      {/* Logo */}
      <div className="flex items-center gap-3 px-4 h-16 border-b  border-border flex-shrink-0">
        <div className="w-8 h-8 rounded-lg bg-primary flex items-center justify-center flex-shrink-0">
          <Zap className="w-4 h-4 text-primary-foreground" />
        </div>
        <span
          className="text-base font-bold text-foreground"
          style={{ fontFamily: "'Outfit', sans-serif" }}
        >
          Scheduly
        </span>
      </div>
      <Tabs defaultValue="login" className="w-[400px]  mx-auto my-28 ">
        <TabsList className="grid w-full grid-cols-2  bg-gray-400 rounded-t-lg">
          <TabsTrigger value="login">Login</TabsTrigger>
          <TabsTrigger value="signup">Sign Up</TabsTrigger>
        </TabsList>

        <TabsContent value="login">
          <Card>
            <CardHeader>
              <CardTitle>Login</CardTitle>
              <CardDescription>
                Enter your credentials to access your account.
              </CardDescription>
            </CardHeader>
            <form onSubmit={handleLogin}>
              <CardContent className="space-y-4 mb-4">
                <div className="space-y-2">
                  <Label htmlFor="login-email">Email</Label>
                  <Input
                    id="login-email"
                    type="email"
                    placeholder="you@example.com"
                    value={loginEmail}
                    onChange={(e) => setLoginEmail(e.target.value)}
                    required
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="login-password">Password</Label>
                  <Input
                    id="login-password"
                    type="password"
                    placeholder="••••••••"
                    value={loginPassword}
                    onChange={(e) => setLoginPassword(e.target.value)}
                    required
                  />
                </div>
              </CardContent>
              <CardFooter className="flex flex-col gap-4">
                <Button type="submit" className="w-full">
                  Login
                </Button>
                <button
                  type="button"
                  className="text-sm text-muted-foreground hover:text-primary transition-colors"
                >
                  Forgot password?
                </button>
              </CardFooter>
            </form>
          </Card>
        </TabsContent>

        <TabsContent value="signup">
          <Card>
            <CardHeader>
              <CardTitle>Sign Up</CardTitle>
              <CardDescription>
                Create a new account to get started.
              </CardDescription>
            </CardHeader>
            <form onSubmit={handleSignup}>
              <CardContent className="space-y-4 mb-4">
                <div className="space-y-2">
                  <Label htmlFor="signup-name">Full Name</Label>
                  <Input
                    id="signup-name"
                    type="text"
                    placeholder="John Doe"
                    value={signupName}
                    onChange={(e) => setSignupName(e.target.value)}
                    required
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="signup-email">Email</Label>
                  <Input
                    id="signup-email"
                    type="email"
                    placeholder="you@example.com"
                    value={signupEmail}
                    onChange={(e) => setSignupEmail(e.target.value)}
                    required
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="signup-phone">Phone Number</Label>
                  <PhoneInput
                    id="signup-phone"
                    placeholder="712 345 678"
                    value={signupPhoneNumber}
                    onChange={setSignupPhoneNumber}
                    required
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="signup-password">Password</Label>
                  <Input
                    id="signup-password"
                    type="password"
                    placeholder="••••••••"
                    value={signupPassword}
                    onChange={(e) => setSignupPassword(e.target.value)}
                    required
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="signup-confirm-password">
                    Confirm Password
                  </Label>
                  <Input
                    id="signup-confirm-password"
                    type="password"
                    placeholder="••••••••"
                    value={signupConfirmPassword}
                    onChange={(e) => setSignupConfirmPassword(e.target.value)}
                    required
                  />
                </div>
              </CardContent>
              <CardFooter>
                <Button type="submit" className="w-full">
                  Create Account
                </Button>
              </CardFooter>
            </form>
          </Card>
        </TabsContent>
      </Tabs>
    </>
  );
}
