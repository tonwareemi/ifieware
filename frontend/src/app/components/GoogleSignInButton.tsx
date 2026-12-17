import { useState } from "react";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import {
  getClientErrorMessage,
  signInClientWithGoogle,
} from "../lib/clientAuth";

export function GoogleSignInButton({
  label = "Continue with Google",
  onSignedIn,
}: {
  label?: string;
  onSignedIn?: () => void | Promise<void>;
}) {
  const [loading, setLoading] = useState(false);

  const handleClick = async () => {
    if (loading) return;
    setLoading(true);
    try {
      await signInClientWithGoogle();
      toast.success("Signed in with Google");
      if (onSignedIn) await onSignedIn();
    } catch (error) {
      console.error("Google sign-in failed:", error);
      toast.error(getClientErrorMessage(error));
    } finally {
      setLoading(false);
    }
  };

  return (
    <button
      type="button"
      onClick={handleClick}
      disabled={loading}
      className="w-full flex items-center justify-center gap-2.5 py-3 px-4 rounded-xl border border-border bg-card text-foreground font-semibold text-sm hover:bg-secondary/50 transition-colors disabled:opacity-60 disabled:cursor-not-allowed shadow-sm"
    >
      {loading ? (
        <Loader2 className="w-4 h-4 animate-spin" />
      ) : (
        <svg viewBox="0 0 24 24" className="w-4 h-4" aria-hidden="true">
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
      )}
      {loading ? "Signing in…" : label}
    </button>
  );
}
