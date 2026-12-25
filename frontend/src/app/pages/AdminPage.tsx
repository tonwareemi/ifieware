import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { onAuthStateChanged, signOut } from "firebase/auth";
import {
  ArrowUpRight,
  CreditCard,
  LayoutDashboard,
  LogOut,
  Mail,
  ShieldCheck,
  Users,
} from "lucide-react";
import auth from "../../firebase";
import { adminApi } from "../lib/adminAuth";
import { BrandMark, Wordmark } from "../components/Brand";
import AdminLogin from "../components/admin/AdminLogin";
import OverviewSection from "../components/admin/OverviewSection";
import PaymentsSection from "../components/admin/PaymentsSection";
import UsersSection from "../components/admin/UsersSection";
import EmailsSection from "../components/admin/EmailsSection";
import type { AdminProfile } from "../components/admin/types";
import { Spinner } from "../components/admin/ui";

type AuthState =
  | { status: "loading" | "checking" | "signed_out" }
  | { status: "forbidden" | "error"; email?: string; error?: string }
  | { status: "ready"; admin: AdminProfile };

const SECTIONS = [
  { id: "overview", label: "Overview & profit", icon: LayoutDashboard },
  { id: "users", label: "Users & vendors", icon: Users },
  { id: "payments", label: "Payments", icon: CreditCard },
  { id: "emails", label: "Email users", icon: Mail },
] as const;

type SectionId = (typeof SECTIONS)[number]["id"];

function AdminShell({
  admin,
  section,
}: {
  admin: AdminProfile;
  section: SectionId;
}) {
  const navigate = useNavigate();
  const [signingOut, setSigningOut] = useState(false);

  const handleSignOut = async () => {
    if (signingOut) return;
    setSigningOut(true);
    try {
      await signOut(auth);
      navigate("/admin", { replace: true });
    } finally {
      setSigningOut(false);
    }
  };

  const displayName = admin.name || admin.email || "Admin";

  return (
    <div className="min-h-screen app-canvas" style={{ fontFamily: "'DM Sans', sans-serif" }}>
      {/* Desktop sidebar */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col border-r border-border bg-sidebar md:flex">
        <div className="flex h-16 flex-shrink-0 items-center gap-3 border-b border-border px-5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary p-1.5 text-primary-foreground">
            <BrandMark className="h-full w-full" />
          </div>
          <Wordmark className="text-base text-foreground" />
        </div>

        <div className="px-5 pt-5">
          <div className="inline-flex items-center gap-1.5 rounded-full border border-border bg-card px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.1em] text-muted-foreground">
            <ShieldCheck className="h-3 w-3 text-primary" /> Platform admin
          </div>
        </div>

        <nav className="mt-4 flex-1 space-y-1 px-3">
          {SECTIONS.map(({ id, label, icon: Icon }) => (
            <Link
              key={id}
              to={`/admin/${id}`}
              className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors ${
                section === id
                  ? "bg-secondary text-primary"
                  : "text-muted-foreground hover:bg-secondary/50 hover:text-foreground"
              }`}
            >
              <Icon className="h-4 w-4 flex-shrink-0" />
              {label}
            </Link>
          ))}
        </nav>

        <div className="space-y-3 border-t border-border p-4">
          <Link
            to="/"
            className="flex items-center justify-between rounded-xl border border-border bg-card px-3 py-2.5 text-xs font-semibold text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
          >
            View main site <ArrowUpRight className="h-3.5 w-3.5" />
          </Link>
          <div className="flex items-center gap-3 rounded-xl bg-muted/50 px-3 py-2.5">
            <div className="flex h-8 w-8 flex-shrink-0 items-center justify-center overflow-hidden rounded-full bg-primary text-[11px] font-bold text-primary-foreground">
              {admin.picture ? (
                <img src={admin.picture} alt="" className="h-full w-full object-cover" />
              ) : (
                displayName.slice(0, 1).toUpperCase()
              )}
            </div>
            <div className="min-w-0 flex-1">
              <div className="truncate text-xs font-semibold text-foreground">{displayName}</div>
              <div className="truncate text-[10px] text-muted-foreground">{admin.email}</div>
            </div>
          </div>
          <button
            type="button"
            onClick={handleSignOut}
            disabled={signingOut}
            className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-border px-3 py-2 text-xs font-semibold text-muted-foreground transition-colors hover:bg-[#fbeae4] hover:text-[#9a4330] disabled:opacity-50"
          >
            {signingOut ? <Spinner className="h-3.5 w-3.5" /> : <LogOut className="h-3.5 w-3.5" />}
            Sign out
          </button>
        </div>
      </aside>

      <div className="md:pl-64">
        {/* Top bar */}
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between gap-3 border-b border-border bg-card/90 px-4 backdrop-blur sm:px-6 md:px-8">
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary p-1.5 text-primary-foreground md:hidden">
              <BrandMark className="h-full w-full" />
            </div>
            <div className="min-w-0">
              <div className="truncate text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
                Admin console
              </div>
              <div className="truncate text-sm font-semibold text-foreground">
                {SECTIONS.find((item) => item.id === section)?.label}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            <Link
              to="/"
              className="hidden items-center gap-1.5 rounded-lg border border-border px-3 py-1.5 text-xs font-semibold text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground sm:inline-flex"
            >
              View site <ArrowUpRight className="h-3.5 w-3.5" />
            </Link>
            <div className="hidden text-right sm:block">
              <div className="max-w-[180px] truncate text-xs font-semibold text-foreground">{displayName}</div>
              <div className="max-w-[180px] truncate text-[10px] text-muted-foreground">{admin.email}</div>
            </div>
            <button
              type="button"
              onClick={handleSignOut}
              disabled={signingOut}
              className="rounded-lg p-2 text-muted-foreground transition-colors hover:bg-[#fbeae4] hover:text-[#9a4330] disabled:opacity-50"
              aria-label="Sign out"
              title="Sign out"
            >
              {signingOut ? <Spinner className="h-4 w-4" /> : <LogOut className="h-4 w-4" />}
            </button>
          </div>
        </header>

        {/* Mobile nav */}
        <div className="sticky top-16 z-10 flex gap-1 overflow-x-auto border-b border-border bg-sidebar px-3 py-2 md:hidden">
          {SECTIONS.map(({ id, label, icon: Icon }) => (
            <Link
              key={id}
              to={`/admin/${id}`}
              className={`flex flex-shrink-0 items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold transition-colors ${
                section === id
                  ? "bg-secondary text-primary"
                  : "text-muted-foreground hover:bg-secondary/50"
              }`}
            >
              <Icon className="h-3.5 w-3.5" /> {label}
            </Link>
          ))}
        </div>

        <main className="mx-auto w-full max-w-[1500px] p-4 pb-16 sm:p-6 md:p-8">
          {section === "overview" && <OverviewSection />}
          {section === "users" && <UsersSection />}
          {section === "payments" && <PaymentsSection />}
          {section === "emails" && <EmailsSection />}
        </main>
      </div>
    </div>
  );
}

export default function AdminPage() {
  const { section: sectionParam } = useParams<{ section?: string }>();
  const section: SectionId = SECTIONS.some((item) => item.id === sectionParam)
    ? (sectionParam as SectionId)
    : "overview";
  const [state, setState] = useState<AuthState>({ status: "loading" });

  useEffect(() => {
    let active = true;
    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      if (!active) return;
      if (!firebaseUser) {
        setState({ status: "signed_out" });
        return;
      }
      setState({ status: "checking" });
      try {
        const data = await adminApi<{ admin: AdminProfile }>("/me");
        if (active) setState({ status: "ready", admin: data.admin });
      } catch (error: any) {
        if (!active) return;
        if (error?.status === 401) {
          setState({ status: "signed_out" });
        } else if (error?.status === 403) {
          setState({
            status: "forbidden",
            email: firebaseUser.email || "",
            error: error?.message || "This account does not have admin access.",
          });
        } else {
          setState({
            status: "error",
            email: firebaseUser.email || "",
            error: error?.message || "Could not verify admin access.",
          });
        }
      }
    });
    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  if (state.status === "loading" || state.status === "checking") {
    return (
      <div
        className="flex min-h-screen flex-col items-center justify-center gap-3 app-canvas text-muted-foreground"
        style={{ fontFamily: "'DM Sans', sans-serif" }}
      >
        <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-primary p-2 text-primary-foreground">
          <BrandMark className="h-full w-full" />
        </div>
        <div className="flex items-center gap-2 text-sm">
          <Spinner /> {state.status === "checking" ? "Verifying admin access…" : "Loading admin console…"}
        </div>
      </div>
    );
  }

  if (state.status !== "ready") {
    return (
      <AdminLogin
        status={state.status}
        email={"email" in state ? state.email : undefined}
        error={"error" in state ? state.error : undefined}
      />
    );
  }

  return <AdminShell admin={state.admin} section={section} />;
}
