import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import { toast } from "sonner";
import {
  Bold,
  Building2,
  ChevronLeft,
  ChevronRight,
  Eraser,
  Heading2,
  Italic,
  Link2,
  List,
  ListOrdered,
  Mail,
  Pilcrow,
  RefreshCw,
  Search,
  Send,
  Underline,
  UserRound,
  Users,
  X,
} from "lucide-react";
import { adminApi, jsonRequest } from "../../lib/adminAuth";
import {
  Badge,
  Card,
  EmptyState,
  Modal,
  Spinner,
  inputClass,
  labelClass,
} from "./ui";

type RecipientType = "all" | "vendors" | "clients" | "selected";
type PickerRole = "vendor" | "client";

interface EmailRecipient {
  id: string;
  role: PickerRole;
  name: string;
  email: string;
}

interface RecipientsResponse {
  role: PickerRole;
  items: EmailRecipient[];
  counts: { all: number; vendors: number; clients: number };
  meta: { page: number; limit: number; total: number; pages: number };
}

interface SendResult {
  total: number;
  sent: number;
  failed: number;
  failures: { email: string; error: string }[];
}

const MAX_RECIPIENTS = 500;

const AUDIENCES: {
  id: RecipientType;
  label: string;
  description: string;
  icon: typeof Users;
}[] = [
  {
    id: "all",
    label: "All users",
    description: "Every vendor and client with an email address",
    icon: Users,
  },
  {
    id: "vendors",
    label: "Vendors",
    description: "Hosts who offer appointment times",
    icon: Building2,
  },
  {
    id: "clients",
    label: "Clients",
    description: "People who book appointments",
    icon: UserRound,
  },
  {
    id: "selected",
    label: "Selected users",
    description: "Pick specific vendors or clients",
    icon: Mail,
  },
];

const SAMPLE_RECIPIENT = { name: "Ada Lovelace", email: "ada@example.com" };

function isValidEmail(value: string) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(value || "").trim());
}

function escapeHtml(value: string) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function applyTemplate(template: string, recipient: { name: string; email: string }) {
  return String(template ?? "").replace(
    /\{\{\s*(name|email)\s*\}\}/gi,
    (_match, key: string) => {
      const value =
        String(key).toLowerCase() === "name" ? recipient.name : recipient.email;
      return escapeHtml(value);
    }
  );
}

function applyTemplateText(template: string, recipient: { name: string; email: string }) {
  return String(template ?? "").replace(
    /\{\{\s*(name|email)\s*\}\}/gi,
    (_match, key: string) =>
      String(key).toLowerCase() === "name" ? recipient.name : recipient.email
  );
}

function htmlToText(html: string) {
  const div = document.createElement("div");
  div.innerHTML = html;
  return (div.textContent || "").replace(/\s+/g, " ").trim();
}

function buildPreviewDocument(bodyHtml: string) {
  const filled = bodyHtml
    ? applyTemplate(bodyHtml, SAMPLE_RECIPIENT)
    : `<p style="color:#8b947f;">Your message preview will appear here.</p>`;
  return (
    `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>` +
    `<body style="margin:0;padding:0;background:#f4f6ed;">` +
    `<div style="background:#f4f6ed;padding:18px 10px;font-family:Arial,Helvetica,sans-serif;">` +
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;margin:0 auto;background:#fffefa;border:1px solid #e3e7da;border-radius:12px;border-collapse:separate;">` +
    `<tr><td style="padding:16px 22px;border-bottom:1px solid #e8ecdf;color:#243d33;font-size:19px;font-weight:700;letter-spacing:-0.4px;">ifieware<span style="color:#779a66;">.</span></td></tr>` +
    `<tr><td style="padding:22px;color:#243d33;font-size:14px;line-height:1.7;">${filled}</td></tr>` +
    `<tr><td style="padding:13px 22px;border-top:1px solid #e8ecdf;color:#7b8674;font-size:11px;">Sent by ifieware</td></tr>` +
    `</table></div></body></html>`
  );
}

function ToolbarButton({
  label,
  onClick,
  children,
}: {
  label: string;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      onMouseDown={(event) => event.preventDefault()}
      onClick={onClick}
      className="flex h-8 min-w-8 items-center justify-center rounded-lg px-2 text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
    >
      {children}
    </button>
  );
}

export default function EmailsSection() {
  const [recipientType, setRecipientType] = useState<RecipientType>("all");
  const [counts, setCounts] = useState({ all: 0, vendors: 0, clients: 0 });
  const [countsLoading, setCountsLoading] = useState(true);
  const [subject, setSubject] = useState("");
  const [bodyHtml, setBodyHtml] = useState("");
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [sending, setSending] = useState(false);
  const [result, setResult] = useState<SendResult | null>(null);
  const editorRef = useRef<HTMLDivElement | null>(null);

  const [selectedRecipients, setSelectedRecipients] = useState<EmailRecipient[]>([]);
  const [pickerRole, setPickerRole] = useState<PickerRole>("vendor");
  const [pickerQ, setPickerQ] = useState("");
  const [appliedPickerQ, setAppliedPickerQ] = useState("");
  const [pickerPage, setPickerPage] = useState(1);
  const [pickerItems, setPickerItems] = useState<EmailRecipient[]>([]);
  const [pickerMeta, setPickerMeta] = useState({
    page: 1,
    limit: 12,
    total: 0,
    pages: 1,
  });
  const [pickerLoading, setPickerLoading] = useState(false);
  const [pickerError, setPickerError] = useState("");
  const [pickerTick, setPickerTick] = useState(0);

  const loadCounts = useCallback(async () => {
    setCountsLoading(true);
    try {
      const data = await adminApi<RecipientsResponse>(
        "/emails/recipients?role=vendor&limit=1"
      );
      setCounts(data.counts);
    } catch {
      // Counts are non-critical; the send endpoint resolves real recipients.
    } finally {
      setCountsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadCounts();
  }, [loadCounts]);

  useEffect(() => {
    const timer = setTimeout(() => {
      setAppliedPickerQ(pickerQ.trim());
      setPickerPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [pickerQ]);

  useEffect(() => {
    if (recipientType !== "selected") return;
    let active = true;
    setPickerLoading(true);
    setPickerError("");
    const params = new URLSearchParams({
      role: pickerRole,
      page: String(pickerPage),
      limit: "12",
    });
    if (appliedPickerQ) params.set("q", appliedPickerQ);
    adminApi<RecipientsResponse>(`/emails/recipients?${params.toString()}`)
      .then((data) => {
        if (!active) return;
        setPickerItems(data.items || []);
        setPickerMeta(data.meta || { page: 1, limit: 12, total: 0, pages: 1 });
        setCounts(data.counts);
      })
      .catch((err: any) => {
        if (active) setPickerError(err?.message || "Could not load users.");
      })
      .finally(() => {
        if (active) setPickerLoading(false);
      });
    return () => {
      active = false;
    };
  }, [recipientType, pickerRole, pickerPage, appliedPickerQ, pickerTick]);

  const selectedKeys = useMemo(
    () => new Set(selectedRecipients.map((r) => r.email.toLowerCase())),
    [selectedRecipients]
  );

  const audienceCount =
    recipientType === "all"
      ? counts.all
      : recipientType === "vendors"
        ? counts.vendors
        : recipientType === "clients"
          ? counts.clients
          : selectedRecipients.length;

  const overLimit = audienceCount > MAX_RECIPIENTS;

  const toggleRecipient = (item: EmailRecipient) => {
    if (!isValidEmail(item.email)) return;
    const key = item.email.toLowerCase();
    setSelectedRecipients((previous) =>
      previous.some((entry) => entry.email.toLowerCase() === key)
        ? previous.filter((entry) => entry.email.toLowerCase() !== key)
        : [...previous, item]
    );
  };

  const removeSelected = (email: string) => {
    const key = email.toLowerCase();
    setSelectedRecipients((previous) =>
      previous.filter((entry) => entry.email.toLowerCase() !== key)
    );
  };

  const syncEditor = () => {
    const editor = editorRef.current;
    if (!editor) return;
    setBodyHtml(editor.innerHTML);
  };

  const runCommand = (command: string, value?: string) => {
    const editor = editorRef.current;
    if (!editor) return;
    editor.focus();
    document.execCommand(command, false, value);
    syncEditor();
  };

  const insertBodyToken = (token: string) => {
    const editor = editorRef.current;
    if (!editor) return;
    editor.focus();
    document.execCommand("insertText", false, token);
    syncEditor();
  };

  const insertLink = () => {
    const editor = editorRef.current;
    if (!editor) return;
    const raw = window.prompt("Link URL (https://…)");
    if (!raw) return;
    const url = /^https?:\/\//i.test(raw.trim()) ? raw.trim() : `https://${raw.trim()}`;
    runCommand("createLink", url);
  };

  const appendSubjectToken = (token: string) => {
    setSubject((previous) => `${previous}${previous && !previous.endsWith(" ") ? " " : ""}${token}`);
  };

  const openConfirmation = () => {
    const cleanSubject = subject.replace(/[\r\n]+/g, " ").trim();
    if (!cleanSubject) {
      toast.error("Add a subject line.");
      return;
    }
    if (!htmlToText(bodyHtml)) {
      toast.error("Write a message before sending.");
      return;
    }
    if (recipientType === "selected" && selectedRecipients.length === 0) {
      toast.error("Select at least one recipient.");
      return;
    }
    if (audienceCount === 0) {
      toast.error(
        recipientType === "selected"
          ? "Select at least one recipient."
          : "There are no users in this audience yet."
      );
      return;
    }
    if (overLimit) {
      toast.error(`You can send to at most ${MAX_RECIPIENTS} recipients at once.`);
      return;
    }
    setConfirmOpen(true);
  };

  const sendNow = async () => {
    if (sending) return;
    setSending(true);
    try {
      const payload = await adminApi<SendResult>(
        "/emails/send",
        jsonRequest("POST", {
          recipientType,
          selectedEmails:
            recipientType === "selected"
              ? selectedRecipients.map((recipient) => recipient.email)
              : [],
          subject: subject.trim(),
          html: bodyHtml,
        })
      );
      setResult(payload);
      setConfirmOpen(false);
      setSubject("");
      setBodyHtml("");
      if (editorRef.current) editorRef.current.innerHTML = "";
      if (payload.failed > 0) {
        toast.warning(
          `Sent ${payload.sent} of ${payload.total} emails. ${payload.failed} failed.`
        );
      } else {
        toast.success(
          `Email sent to ${payload.sent} recipient${payload.sent === 1 ? "" : "s"}.`
        );
      }
    } catch (err: any) {
      toast.error(err?.message || "Could not send this email.");
    } finally {
      setSending(false);
    }
  };

  const previewDoc = useMemo(() => buildPreviewDocument(bodyHtml), [bodyHtml]);
  const previewSubject = useMemo(
    () =>
      applyTemplateText(
        subject.trim() || "Your subject line",
        SAMPLE_RECIPIENT
      ),
    [subject]
  );
  const bodyTextPreview = useMemo(() => htmlToText(bodyHtml), [bodyHtml]);

  const audienceLabel =
    recipientType === "selected"
      ? `${selectedRecipients.length} selected recipient${selectedRecipients.length === 1 ? "" : "s"}`
      : `${audienceCount} recipient${audienceCount === 1 ? "" : "s"}`;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <div className="mb-2 flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
            <span className="h-1.5 w-1.5 rounded-full bg-[#98ae79]" />
            Email studio
          </div>
          <h1 className="font-display text-[2rem] font-normal leading-tight tracking-[-0.015em] text-foreground sm:text-[2.5rem]">
            Send a custom email
          </h1>
          <p className="mt-1.5 max-w-2xl text-sm leading-6 text-muted-foreground">
            Choose an audience, write your message, personalize it with{" "}
            <code className="rounded bg-muted px-1 py-0.5 text-[11px]">{"{{name}}"}</code>{" "}
            and{" "}
            <code className="rounded bg-muted px-1 py-0.5 text-[11px]">{"{{email}}"}</code>
            , then preview and send.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            loadCounts();
            setPickerTick((value) => value + 1);
          }}
          className="inline-flex items-center justify-center gap-1.5 self-start rounded-xl border border-border bg-card px-3 py-2 text-xs font-semibold text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground lg:self-auto"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${countsLoading ? "animate-spin" : ""}`} />
          Refresh audiences
        </button>
      </div>

      {result && (
        <Card className="overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border/70 px-5 py-4">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-secondary text-primary">
                <Send className="h-4 w-4" />
              </div>
              <div>
                <div className="text-sm font-semibold text-foreground">
                  Last send: {result.sent} of {result.total} delivered
                </div>
                <div className="text-[11px] text-muted-foreground">
                  {result.failed > 0
                    ? `${result.failed} recipient${result.failed === 1 ? "" : "s"} could not be reached.`
                    : "Every recipient was handled successfully."}
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setResult(null)}
              className="rounded-lg p-1.5 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
              aria-label="Dismiss send result"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          {result.failures.length > 0 && (
            <div className="max-h-44 overflow-y-auto px-5 py-3">
              <div className="mb-2 text-[10px] font-semibold uppercase tracking-[0.1em] text-muted-foreground">
                Failed deliveries
              </div>
              <div className="space-y-1.5">
                {result.failures.map((failure) => (
                  <div
                    key={failure.email}
                    className="flex flex-wrap items-baseline justify-between gap-2 rounded-lg bg-[#fbeae4] px-3 py-2 text-[11px] text-[#8f4130]"
                  >
                    <span className="font-semibold">{failure.email}</span>
                    <span>{failure.error}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </Card>
      )}

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1.45fr)_minmax(0,1fr)]">
        <div className="space-y-5">
          <Card className="overflow-hidden">
            <div className="border-b border-border/70 px-5 py-4 sm:px-6">
              <h2 className="text-sm font-semibold text-foreground">Audience</h2>
              <p className="mt-0.5 text-xs text-muted-foreground">
                Who should receive this email? Duplicate email addresses are only sent once.
              </p>
            </div>
            <div className="grid gap-2.5 p-4 sm:grid-cols-2 sm:p-5">
              {AUDIENCES.map(({ id, label, description, icon: Icon }) => {
                const active = recipientType === id;
                const count =
                  id === "all"
                    ? counts.all
                    : id === "vendors"
                      ? counts.vendors
                      : id === "clients"
                        ? counts.clients
                        : selectedRecipients.length;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setRecipientType(id)}
                    className={`flex items-start gap-3 rounded-xl border p-3.5 text-left transition-colors ${
                      active
                        ? "border-primary/45 bg-secondary/70"
                        : "border-border bg-card hover:bg-secondary/35"
                    }`}
                  >
                    <span
                      className={`mt-0.5 flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-lg ${
                        active
                          ? "bg-primary text-primary-foreground"
                          : "bg-secondary text-primary"
                      }`}
                    >
                      <Icon className="h-4 w-4" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-foreground">{label}</span>
                        <span className="rounded-full bg-card px-2 py-0.5 text-[10px] font-semibold tabular-nums text-muted-foreground">
                          {countsLoading && id !== "selected" ? "…" : count}
                        </span>
                      </span>
                      <span className="mt-1 block text-[11px] leading-4 text-muted-foreground">
                        {description}
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>

            {recipientType === "selected" && (
              <div className="border-t border-border/70 p-4 sm:p-5">
                {selectedRecipients.length > 0 && (
                  <div className="mb-4">
                    <div className="mb-2 flex items-center justify-between gap-2">
                      <span className="text-[10px] font-semibold uppercase tracking-[0.1em] text-muted-foreground">
                        Selected ({selectedRecipients.length})
                      </span>
                      <button
                        type="button"
                        onClick={() => setSelectedRecipients([])}
                        className="text-[11px] font-semibold text-muted-foreground transition-colors hover:text-[#9a4330]"
                      >
                        Clear all
                      </button>
                    </div>
                    <div className="flex max-h-28 flex-wrap gap-1.5 overflow-y-auto">
                      {selectedRecipients.map((recipient) => (
                        <span
                          key={recipient.email}
                          className="inline-flex max-w-full items-center gap-1.5 rounded-full border border-border bg-secondary/60 py-1 pl-2.5 pr-1 text-[11px] text-foreground"
                        >
                          <span className="truncate">{recipient.email}</span>
                          <button
                            type="button"
                            onClick={() => removeSelected(recipient.email)}
                            className="rounded-full p-0.5 text-muted-foreground hover:bg-card hover:text-foreground"
                            aria-label={`Remove ${recipient.email}`}
                          >
                            <X className="h-3 w-3" />
                          </button>
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                <div className="overflow-hidden rounded-xl border border-border">
                  <div className="flex flex-col gap-2.5 border-b border-border/70 bg-muted/30 p-3 sm:flex-row sm:items-center sm:justify-between">
                    <div className="flex rounded-lg border border-border bg-card p-0.5">
                      <button
                        type="button"
                        onClick={() => {
                          setPickerRole("vendor");
                          setPickerPage(1);
                        }}
                        className={`flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-[11px] font-semibold transition-colors ${
                          pickerRole === "vendor"
                            ? "bg-primary text-primary-foreground"
                            : "text-muted-foreground hover:text-foreground"
                        }`}
                      >
                        <Building2 className="h-3 w-3" /> Vendors
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setPickerRole("client");
                          setPickerPage(1);
                        }}
                        className={`flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-[11px] font-semibold transition-colors ${
                          pickerRole === "client"
                            ? "bg-primary text-primary-foreground"
                            : "text-muted-foreground hover:text-foreground"
                        }`}
                      >
                        <UserRound className="h-3 w-3" /> Clients
                      </button>
                    </div>
                    <div className="relative w-full sm:max-w-[220px]">
                      <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
                      <input
                        value={pickerQ}
                        onChange={(event) => setPickerQ(event.target.value)}
                        placeholder="Search name or email…"
                        className={`${inputClass} py-1.5 pl-9 text-xs`}
                      />
                    </div>
                  </div>

                  {pickerError && (
                    <div className="border-b border-[#f0c9bc] bg-[#fbeae4] px-4 py-2.5 text-xs text-[#8f4130]">
                      {pickerError}
                    </div>
                  )}

                  {pickerLoading ? (
                    <div className="flex items-center justify-center gap-2 py-10 text-xs text-muted-foreground">
                      <Spinner className="h-3.5 w-3.5" /> Loading {pickerRole}s…
                    </div>
                  ) : pickerItems.length === 0 ? (
                    <EmptyState
                      icon={<Users className="h-5 w-5" />}
                      title={`No ${pickerRole}s found`}
                      hint={
                        appliedPickerQ
                          ? "Try a different search term."
                          : `${pickerRole === "vendor" ? "Vendor" : "Client"} accounts will appear here once they sign up.`
                      }
                    />
                  ) : (
                    <div className="max-h-72 divide-y divide-border/60 overflow-y-auto">
                      {pickerItems.map((item) => {
                        const key = item.email.toLowerCase();
                        const checked = selectedKeys.has(key);
                        const valid = isValidEmail(item.email);
                        return (
                          <label
                            key={`${item.role}-${item.id}`}
                            className={`flex cursor-pointer items-center gap-3 px-4 py-2.5 transition-colors hover:bg-secondary/30 ${
                              valid ? "" : "cursor-not-allowed opacity-60"
                            }`}
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              disabled={!valid}
                              onChange={() => toggleRecipient(item)}
                              className="h-4 w-4 shrink-0 accent-primary"
                            />
                            <span className="min-w-0 flex-1">
                              <span className="block truncate text-xs font-semibold text-foreground">
                                {item.name || "Unnamed user"}
                              </span>
                              <span className="block truncate text-[11px] text-muted-foreground">
                                {item.email || "No email address"}
                              </span>
                            </span>
                            {!valid && <Badge tone="amber">No email</Badge>}
                          </label>
                        );
                      })}
                    </div>
                  )}

                  {!pickerLoading && pickerMeta.total > 0 && (
                    <div className="flex items-center justify-between gap-2 border-t border-border/70 px-3 py-2 text-[11px] text-muted-foreground">
                      <span>
                        Page {pickerMeta.page} of {Math.max(1, pickerMeta.pages)} ·{" "}
                        {pickerMeta.total} account{pickerMeta.total === 1 ? "" : "s"}
                      </span>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          disabled={pickerPage <= 1}
                          onClick={() => setPickerPage((p) => Math.max(1, p - 1))}
                          className="rounded-md border border-border p-1 transition-colors hover:bg-secondary disabled:cursor-not-allowed disabled:opacity-40"
                          aria-label="Previous page"
                        >
                          <ChevronLeft className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={pickerPage >= pickerMeta.pages}
                          onClick={() =>
                            setPickerPage((p) => Math.min(pickerMeta.pages, p + 1))
                          }
                          className="rounded-md border border-border p-1 transition-colors hover:bg-secondary disabled:cursor-not-allowed disabled:opacity-40"
                          aria-label="Next page"
                        >
                          <ChevronRight className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}
          </Card>

          <Card className="overflow-hidden">
            <div className="border-b border-border/70 px-5 py-4 sm:px-6">
              <h2 className="text-sm font-semibold text-foreground">Message</h2>
              <p className="mt-0.5 text-xs text-muted-foreground">
                Use placeholders to personalize each recipient&rsquo;s copy.
              </p>
            </div>
            <div className="space-y-4 p-4 sm:p-5">
              <div>
                <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
                  <label htmlFor="email-subject" className={`${labelClass} mb-0`}>
                    Subject line
                  </label>
                  <span className="text-[10px] text-muted-foreground">
                    {subject.length}/200
                  </span>
                </div>
                <input
                  id="email-subject"
                  value={subject}
                  onChange={(event) => setSubject(event.target.value.slice(0, 200))}
                  placeholder="A little update from ifieware"
                  className={inputClass}
                  maxLength={200}
                />
                <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[10px] text-muted-foreground">
                  <span>Insert:</span>
                  {["{{name}}", "{{email}}"].map((token) => (
                    <button
                      key={token}
                      type="button"
                      onClick={() => appendSubjectToken(token)}
                      className="rounded-md border border-border bg-muted/50 px-1.5 py-0.5 font-mono text-[10px] text-foreground transition-colors hover:bg-secondary"
                    >
                      {token}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className={`${labelClass}`}>Body</div>
                <div className="overflow-hidden rounded-xl border border-border bg-input-background">
                  <div className="flex flex-wrap items-center gap-0.5 border-b border-border bg-muted/40 px-2 py-1.5">
                    <ToolbarButton label="Bold" onClick={() => runCommand("bold")}>
                      <Bold className="h-3.5 w-3.5" />
                    </ToolbarButton>
                    <ToolbarButton label="Italic" onClick={() => runCommand("italic")}>
                      <Italic className="h-3.5 w-3.5" />
                    </ToolbarButton>
                    <ToolbarButton
                      label="Underline"
                      onClick={() => runCommand("underline")}
                    >
                      <Underline className="h-3.5 w-3.5" />
                    </ToolbarButton>
                    <span className="mx-1 h-4 w-px bg-border" />
                    <ToolbarButton
                      label="Heading"
                      onClick={() => runCommand("formatBlock", "<h2>")}
                    >
                      <Heading2 className="h-3.5 w-3.5" />
                    </ToolbarButton>
                    <ToolbarButton
                      label="Paragraph"
                      onClick={() => runCommand("formatBlock", "<p>")}
                    >
                      <Pilcrow className="h-3.5 w-3.5" />
                    </ToolbarButton>
                    <ToolbarButton
                      label="Bullet list"
                      onClick={() => runCommand("insertUnorderedList")}
                    >
                      <List className="h-3.5 w-3.5" />
                    </ToolbarButton>
                    <ToolbarButton
                      label="Numbered list"
                      onClick={() => runCommand("insertOrderedList")}
                    >
                      <ListOrdered className="h-3.5 w-3.5" />
                    </ToolbarButton>
                    <span className="mx-1 h-4 w-px bg-border" />
                    <ToolbarButton label="Insert link" onClick={insertLink}>
                      <Link2 className="h-3.5 w-3.5" />
                    </ToolbarButton>
                    <ToolbarButton
                      label="Clear formatting"
                      onClick={() => runCommand("removeFormat")}
                    >
                      <Eraser className="h-3.5 w-3.5" />
                    </ToolbarButton>
                    <span className="mx-1 h-4 w-px bg-border" />
                    {["{{name}}", "{{email}}"].map((token) => (
                      <button
                        key={token}
                        type="button"
                        title={`Insert ${token}`}
                        onMouseDown={(event) => event.preventDefault()}
                        onClick={() => insertBodyToken(token)}
                        className="rounded-md px-1.5 py-1 font-mono text-[10px] text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
                      >
                        {token}
                      </button>
                    ))}
                  </div>
                  <div
                    ref={editorRef}
                    contentEditable
                    suppressContentEditableWarning
                    role="textbox"
                    aria-multiline="true"
                    aria-label="Email body"
                    data-placeholder="Hi {{name}},&#10;&#10;Write your message here…"
                    onInput={syncEditor}
                    onBlur={syncEditor}
                    className="email-editor px-4 py-3.5"
                  />
                </div>
                <div className="mt-1.5 flex items-center justify-between text-[10px] text-muted-foreground">
                  <span>Formatting is preserved in the email. Links open in the recipient&rsquo;s browser.</span>
                  <span>{bodyTextPreview.length} characters of text</span>
                </div>
              </div>
            </div>
            <div className="flex flex-col gap-2.5 border-t border-border/70 bg-muted/25 px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
              <div className="text-xs text-muted-foreground">
                {overLimit ? (
                  <span className="font-medium text-[#9a4330]">
                    {audienceCount} recipients exceeds the {MAX_RECIPIENTS}-recipient limit per send.
                    Choose specific users instead.
                  </span>
                ) : (
                  <>
                    Sending to <span className="font-semibold text-foreground">{audienceLabel}</span>
                  </>
                )}
              </div>
              <button
                type="button"
                onClick={openConfirmation}
                disabled={overLimit || sending}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-xs font-semibold text-primary-foreground transition-colors hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <Send className="h-3.5 w-3.5" />
                Review &amp; send
              </button>
            </div>
          </Card>
        </div>

        <div className="space-y-4 xl:sticky xl:top-24 xl:self-start">
          <Card className="overflow-hidden">
            <div className="flex items-center justify-between gap-3 border-b border-border/70 px-4 py-3.5">
              <div>
                <div className="text-xs font-semibold text-foreground">Live preview</div>
                <div className="text-[10px] text-muted-foreground">
                  Placeholders shown with sample data
                </div>
              </div>
              <Badge tone="green">Email</Badge>
            </div>
            <div className="border-b border-border/70 bg-muted/25 px-4 py-3">
              <div className="text-[9px] font-semibold uppercase tracking-[0.1em] text-muted-foreground">
                Subject
              </div>
              <div className="mt-1 truncate text-xs font-semibold text-foreground">
                {previewSubject}
              </div>
            </div>
            <div className="bg-[#f4f6ed] p-2">
              <iframe
                title="Email preview"
                sandbox=""
                srcDoc={previewDoc}
                className="h-[420px] w-full rounded-lg border border-border/70 bg-white"
              />
            </div>
          </Card>

          <Card className="p-4">
            <div className="flex items-start gap-2.5">
              <div className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-lg bg-secondary text-primary">
                <Mail className="h-4 w-4" />
              </div>
              <div className="text-[11px] leading-5 text-muted-foreground">
                <div className="font-semibold text-foreground">How placeholders work</div>
                <p className="mt-1">
                  <code className="rounded bg-muted px-1 py-0.5 font-mono text-[10px] text-foreground">
                    {"{{name}}"}
                  </code>{" "}
                  becomes each recipient&rsquo;s account name and{" "}
                  <code className="rounded bg-muted px-1 py-0.5 font-mono text-[10px] text-foreground">
                    {"{{email}}"}
                  </code>{" "}
                  becomes their email address. Emails are wrapped in the ifieware
                  layout automatically.
                </p>
              </div>
            </div>
          </Card>
        </div>
      </div>

      <Modal
        open={confirmOpen}
        onClose={() => {
          if (!sending) setConfirmOpen(false);
        }}
        size="md"
        title="Send this email?"
        subtitle="This will send a real email through Cloudflare Email Service."
      >
        <div className="space-y-4 p-5 sm:p-6">
          <div className="grid grid-cols-2 gap-3">
            <div className="rounded-xl border border-border/70 bg-muted/35 px-3.5 py-3">
              <div className="text-[9px] font-semibold uppercase tracking-[0.1em] text-muted-foreground">
                Recipients
              </div>
              <div className="mt-1 text-sm font-semibold text-foreground">
                {audienceLabel}
              </div>
            </div>
            <div className="rounded-xl border border-border/70 bg-muted/35 px-3.5 py-3">
              <div className="text-[9px] font-semibold uppercase tracking-[0.1em] text-muted-foreground">
                Audience
              </div>
              <div className="mt-1 text-sm font-semibold capitalize text-foreground">
                {AUDIENCES.find((audience) => audience.id === recipientType)?.label}
              </div>
            </div>
          </div>
          <div className="rounded-xl border border-border/70 px-4 py-3">
            <div className="text-[9px] font-semibold uppercase tracking-[0.1em] text-muted-foreground">
              Subject
            </div>
            <div className="mt-1 text-sm font-semibold text-foreground">
              {applyTemplateText(subject.trim(), SAMPLE_RECIPIENT)}
            </div>
          </div>
          <div className="rounded-xl border border-border/70 px-4 py-3">
            <div className="text-[9px] font-semibold uppercase tracking-[0.1em] text-muted-foreground">
              Message preview
            </div>
            <p className="mt-1.5 line-clamp-4 text-xs leading-5 text-muted-foreground">
              {applyTemplateText(bodyTextPreview, SAMPLE_RECIPIENT)}
            </p>
          </div>
          <div className="rounded-xl border border-[#f0d9ab] bg-[#fbf1dd] px-3.5 py-3 text-[11px] leading-5 text-[#7d5120]">
            Sending cannot be undone. Double-check the audience, subject and message
            before continuing.
          </div>
          <div className="flex justify-end gap-2 border-t border-border/70 pt-4">
            <button
              type="button"
              onClick={() => setConfirmOpen(false)}
              disabled={sending}
              className="rounded-xl border border-border px-4 py-2.5 text-xs font-semibold text-muted-foreground transition-colors hover:bg-secondary disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={sendNow}
              disabled={sending}
              className="inline-flex items-center gap-1.5 rounded-xl bg-primary px-4 py-2.5 text-xs font-semibold text-primary-foreground transition-colors hover:bg-primary/90 disabled:opacity-50"
            >
              {sending ? <Spinner className="h-3.5 w-3.5" /> : <Send className="h-3.5 w-3.5" />}
              {sending ? "Sending…" : `Send to ${audienceCount}`}
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
