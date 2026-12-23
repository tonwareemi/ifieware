import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import {
  Activity,
  CalendarClock,
  Check,
  CreditCard,
  Landmark,
  Plus,
  Save,
  Settings2,
  Trash2,
  UserRound,
  Wallet,
} from "lucide-react";
import { adminApi, jsonRequest } from "../../lib/adminAuth";
import { API } from "../../lib/api";
import {
  DEFAULT_MIN_NOTICE_DAYS,
  normalizeMinNoticeDays,
} from "../../lib/constants";
import type {
  DayHours,
  ServiceItem,
  VendorDetail,
  VendorSettings,
} from "./types";
import { DAYS } from "./types";
import {
  Badge,
  EmptyState,
  Modal,
  Spinner,
  formatDate,
  formatDateTime,
  inputClass,
  labelClass,
  money,
  paymentStatusMeta,
  payoutStatusMeta,
} from "./ui";

type TabId = "profile" | "settings" | "payout" | "activity";

const TABS: { id: TabId; label: string; icon: typeof UserRound }[] = [
  { id: "profile", label: "Profile", icon: UserRound },
  { id: "settings", label: "Booking & payments", icon: Settings2 },
  { id: "payout", label: "Payout account", icon: Landmark },
  { id: "activity", label: "Financial activity", icon: Activity },
];

function cloneSettings(settings: VendorSettings): VendorSettings {
  return JSON.parse(JSON.stringify(settings));
}

type BankOption = { code: string; name: string };

function normalizeBankName(value: string) {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

function matchBankByName(value: string, banks: BankOption[]) {
  const query = normalizeBankName(value);
  if (!query) return null;
  return (
    banks.find((bank) => normalizeBankName(bank.name) === query) || null
  );
}

function Toggle({
  checked,
  onChange,
  label,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  label: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className={`h-5 w-10 flex-shrink-0 rounded-full p-0.5 transition-colors ${
        checked ? "bg-primary" : "bg-switch-background"
      }`}
    >
      <span
        className={`block h-4 w-4 rounded-full bg-white shadow transition-transform ${
          checked ? "translate-x-5" : "translate-x-0"
        }`}
      />
    </button>
  );
}

export default function VendorEditor({
  open,
  vendorId,
  onClose,
  onSaved,
}: {
  open: boolean;
  vendorId: string | null;
  onClose: () => void;
  onSaved?: () => void;
}) {
  const [detail, setDetail] = useState<VendorDetail | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [tab, setTab] = useState<TabId>("profile");

  const [profile, setProfile] = useState({ username: "", email: "", phoneNumber: "" });
  const [settingsDraft, setSettingsDraft] = useState<VendorSettings | null>(null);
  const [payout, setPayout] = useState({
    bankName: "",
    bankCode: "",
    accountNumber: "",
    accountName: "",
  });
  const [newService, setNewService] = useState({ name: "", price: "" });
  const [busy, setBusy] = useState<"profile" | "settings" | "payout" | null>(null);
  const [banks, setBanks] = useState<BankOption[]>([]);
  const [banksLoading, setBanksLoading] = useState(false);
  const [banksError, setBanksError] = useState("");

  const hydrate = useCallback((data: VendorDetail) => {
    setDetail(data);
    setProfile({
      username: data.vendor.username || "",
      email: data.vendor.email || "",
      phoneNumber: data.vendor.phoneNumber || "",
    });
    setSettingsDraft(cloneSettings(data.settings));
    setPayout({
      bankName: data.settings.payout.bankName || "",
      bankCode: data.settings.payout.bankCode || "",
      accountNumber: data.settings.payout.accountNumber || "",
      accountName: data.settings.payout.accountName || "",
    });
  }, []);

  useEffect(() => {
    if (!open || !vendorId) return;
    let cancelled = false;
    setLoading(true);
    setError("");
    setDetail(null);
    setTab("profile");
    adminApi<VendorDetail>(`/vendors/${encodeURIComponent(vendorId)}`)
      .then((data) => {
        if (!cancelled) hydrate(data);
      })
      .catch((err: any) => {
        if (!cancelled) setError(err?.message || "Could not load vendor.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [open, vendorId, hydrate]);

  useEffect(() => {
    if (!open || banks.length > 0) return;
    let cancelled = false;
    setBanksLoading(true);
    setBanksError("");
    fetch(API("/payments/banks"))
      .then(async (response) => {
        const data = await response.json();
        if (!response.ok) {
          throw new Error(data.error || "Could not load banks.");
        }
        return data;
      })
      .then((data) => {
        if (cancelled) return;
        setBanks(
          Array.isArray(data)
            ? data
                .map((bank: any) => ({
                  code: String(bank?.code || ""),
                  name: String(bank?.name || ""),
                }))
                .filter((bank: BankOption) => bank.code && bank.name)
            : [],
        );
      })
      .catch((err: any) => {
        if (!cancelled) {
          setBanksError(err?.message || "Could not load banks.");
        }
      })
      .finally(() => {
        if (!cancelled) setBanksLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [open, banks.length]);

  const handleBankNameChange = (value: string) => {
    const match = matchBankByName(value, banks);
    setPayout((previous) => ({
      ...previous,
      bankName: value,
      bankCode: match ? match.code : banks.length > 0 ? "" : previous.bankCode,
    }));
  };

  useEffect(() => {
    if (banks.length === 0) return;
    setPayout((previous) => {
      const match = matchBankByName(previous.bankName, banks);
      if (!match || match.code === previous.bankCode) return previous;
      return { ...previous, bankCode: match.code };
    });
  }, [banks]);

  const saveProfile = async () => {
    if (!vendorId || busy) return;
    setBusy("profile");
    try {
      const data = await adminApi<{ vendor: VendorDetail["vendor"] }>(
        `/vendors/${encodeURIComponent(vendorId)}`,
        jsonRequest("PATCH", profile),
      );
      setDetail((prev) => (prev ? { ...prev, vendor: data.vendor } : prev));
      toast.success("Vendor profile saved.");
      onSaved?.();
    } catch (err: any) {
      toast.error(err?.message || "Could not save vendor profile.");
    } finally {
      setBusy(null);
    }
  };

  const updateSettings = (patch: Partial<VendorSettings>) => {
    setSettingsDraft((prev) => (prev ? { ...prev, ...patch } : prev));
  };

  const updateDay = (day: string, patch: Partial<DayHours>) => {
    setSettingsDraft((prev) => {
      if (!prev) return prev;
      const current = prev.availability?.[day] || {
        enabled: false,
        start: "09:00",
        end: "17:00",
      };
      return {
        ...prev,
        availability: { ...prev.availability, [day]: { ...current, ...patch } },
      };
    });
  };

  const updateService = (id: string, patch: Partial<ServiceItem>) => {
    setSettingsDraft((prev) =>
      prev
        ? {
            ...prev,
            services: prev.services.map((service) =>
              service.id === id ? { ...service, ...patch } : service,
            ),
          }
        : prev,
    );
  };

  const addService = () => {
    if (!settingsDraft) return;
    const name = newService.name.trim();
    if (!name) {
      toast.error("Enter a service name.");
      return;
    }
    if (settingsDraft.services.length >= 12) {
      toast.error("A vendor can have at most 12 services.");
      return;
    }
    if (settingsDraft.services.some((s) => s.name.toLowerCase() === name.toLowerCase())) {
      toast.error("That service is already listed.");
      return;
    }
    const price = newService.price.trim() === "" ? 0 : Number(newService.price);
    if (!Number.isFinite(price) || price < 0) {
      toast.error("Enter a valid service price.");
      return;
    }
    updateSettings({
      services: [
        ...settingsDraft.services,
        {
          id:
            typeof crypto !== "undefined" && "randomUUID" in crypto
              ? crypto.randomUUID()
              : `service-${Date.now()}`,
          name,
          price: Math.round(price * 100) / 100,
        },
      ],
    });
    setNewService({ name: "", price: "" });
  };

  const saveSettings = async () => {
    if (!vendorId || !settingsDraft || busy) return;
    for (const service of settingsDraft.services) {
      if (!service.name.trim()) {
        toast.error("Each service needs a name.");
        return;
      }
      if (!Number.isFinite(Number(service.price)) || Number(service.price) < 0) {
        toast.error(`Enter a valid price for ${service.name}.`);
        return;
      }
    }
    setBusy("settings");
    try {
      const data = await adminApi<{ settings: VendorSettings }>(
        `/vendors/${encodeURIComponent(vendorId)}/settings`,
        jsonRequest("PUT", {
          bookingMode: settingsDraft.bookingMode,
          minNoticeDays: normalizeMinNoticeDays(settingsDraft.minNoticeDays),
          services: settingsDraft.services.map((service) => ({
            ...service,
            name: service.name.trim(),
            price: Math.round((Number(service.price) || 0) * 100) / 100,
          })),
          notifications: settingsDraft.notifications,
          availability: settingsDraft.availability,
          payments: {
            enabled: settingsDraft.payments.enabled,
            amount: Number(settingsDraft.payments.amount) || 0,
          },
        }),
      );
      setSettingsDraft(cloneSettings(data.settings));
      setDetail((prev) => (prev ? { ...prev, settings: data.settings } : prev));
      toast.success("Booking and payment settings saved.");
      onSaved?.();
    } catch (err: any) {
      toast.error(err?.message || "Could not save settings.");
    } finally {
      setBusy(null);
    }
  };

  const savePayout = async () => {
    if (!vendorId || busy) return;
    setBusy("payout");
    try {
      const data = await adminApi<{
        settings: VendorSettings;
        payoutVerificationReset: boolean;
      }>(
        `/vendors/${encodeURIComponent(vendorId)}/settings`,
        jsonRequest("PUT", { payout }),
      );
      setSettingsDraft(cloneSettings(data.settings));
      setDetail((prev) => (prev ? { ...prev, settings: data.settings } : prev));
      setPayout({
        bankName: data.settings.payout.bankName || "",
        bankCode: data.settings.payout.bankCode || "",
        accountNumber: data.settings.payout.accountNumber || "",
        accountName: data.settings.payout.accountName || "",
      });
      toast.success(
        data.payoutVerificationReset
          ? "Payout details saved. The vendor must re-verify their account before payouts can resume."
          : "Payout details saved.",
      );
      onSaved?.();
    } catch (err: any) {
      toast.error(err?.message || "Could not save payout details.");
    } finally {
      setBusy(null);
    }
  };

  const stats = detail?.stats;

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="xl"
      title={detail?.vendor.username || "Vendor record"}
      subtitle={
        detail ? (
          <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <span>{detail.vendor.email}</span>
            <span className="text-muted-foreground/50">·</span>
            <span className="font-mono text-[11px]">{detail.vendor.id}</span>
          </span>
        ) : (
          "Edit every part of this vendor's account."
        )
      }
    >
      {loading ? (
        <div className="flex items-center justify-center gap-2 py-24 text-sm text-muted-foreground">
          <Spinner /> Loading vendor record…
        </div>
      ) : error ? (
        <div className="p-6">
          <div className="rounded-xl border border-[#f0c9bc] bg-[#fbeae4] px-4 py-3 text-sm text-[#8f4130]">
            {error}
          </div>
        </div>
      ) : !detail || !settingsDraft ? (
        <EmptyState title="Vendor not found" />
      ) : (
        <>
          <div className="sticky top-0 z-10 flex gap-1 overflow-x-auto border-b border-border bg-card px-4 pt-2 sm:px-6">
            {TABS.map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                type="button"
                onClick={() => setTab(id)}
                className={`flex items-center gap-1.5 whitespace-nowrap border-b-2 px-3 py-2.5 text-xs font-semibold transition-colors ${
                  tab === id
                    ? "border-primary text-primary"
                    : "border-transparent text-muted-foreground hover:text-foreground"
                }`}
              >
                <Icon className="h-3.5 w-3.5" /> {label}
              </button>
            ))}
          </div>

          <div className="p-5 sm:p-6">
            {tab === "profile" && (
              <div className="space-y-6">
                {stats && (
                  <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                    {[
                      { label: "Appointments", value: String(stats.appointments) },
                      { label: "Clients", value: String(stats.clients) },
                      { label: "Net volume", value: money(stats.netCollected) },
                      { label: "Fees earned by site", value: money(stats.platformFees) },
                    ].map((item) => (
                      <div key={item.label} className="rounded-xl border border-border/70 bg-muted/35 px-3.5 py-3">
                        <div className="text-[10px] font-semibold uppercase tracking-[0.1em] text-muted-foreground">
                          {item.label}
                        </div>
                        <div className="mt-1 text-base font-semibold tabular-nums text-foreground">
                          {item.value}
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label className={labelClass}>Vendor name</label>
                    <input
                      value={profile.username}
                      onChange={(event) => setProfile((p) => ({ ...p, username: event.target.value }))}
                      className={inputClass}
                      maxLength={80}
                    />
                  </div>
                  <div>
                    <label className={labelClass}>Email address</label>
                    <input
                      type="email"
                      value={profile.email}
                      onChange={(event) => setProfile((p) => ({ ...p, email: event.target.value }))}
                      className={inputClass}
                    />
                  </div>
                  <div>
                    <label className={labelClass}>Phone number</label>
                    <input
                      value={profile.phoneNumber}
                      onChange={(event) => setProfile((p) => ({ ...p, phoneNumber: event.target.value }))}
                      className={inputClass}
                      placeholder="+234…"
                      maxLength={40}
                    />
                  </div>
                  <div>
                    <label className={labelClass}>Firebase UID (read-only)</label>
                    <input value={detail.vendor.id} readOnly className={`${inputClass} bg-muted/60 font-mono text-xs text-muted-foreground`} />
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border/70 pt-4">
                  <div className="text-[11px] text-muted-foreground">
                    Joined {formatDate(detail.vendor.createdAt)} · Last updated{" "}
                    {formatDateTime(detail.vendor.updatedAt)}
                  </div>
                  <button
                    type="button"
                    onClick={saveProfile}
                    disabled={busy !== null}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-primary px-4 py-2.5 text-xs font-semibold text-primary-foreground transition-colors hover:bg-primary/90 disabled:opacity-50"
                  >
                    {busy === "profile" ? <Spinner className="h-3.5 w-3.5" /> : <Save className="h-3.5 w-3.5" />}
                    Save profile
                  </button>
                </div>
              </div>
            )}

            {tab === "settings" && (
              <div className="space-y-6">
                <section>
                  <h3 className="text-sm font-semibold text-foreground">Booking mode</h3>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    Controls what clients see on this vendor&rsquo;s booking page.
                  </p>
                  <div className="mt-3 grid gap-2 sm:grid-cols-2">
                    {(["meeting", "booking"] as const).map((mode) => (
                      <button
                        key={mode}
                        type="button"
                        onClick={() => updateSettings({ bookingMode: mode })}
                        className={`flex items-start justify-between gap-3 rounded-xl border px-4 py-3 text-left transition-colors ${
                          settingsDraft.bookingMode === mode
                            ? "border-primary bg-secondary/60"
                            : "border-border hover:border-primary/40 hover:bg-secondary/20"
                        }`}
                      >
                        <span>
                          <span className={`block text-sm font-semibold capitalize ${settingsDraft.bookingMode === mode ? "text-primary" : "text-foreground"}`}>
                            {mode === "booking" ? "Booking (services menu)" : "Meeting"}
                          </span>
                          <span className="mt-1 block text-[11px] leading-5 text-muted-foreground">
                            {mode === "booking"
                              ? "Clients choose from the vendor's priced services."
                              : "A standard meeting with no service selection."}
                          </span>
                        </span>
                        {settingsDraft.bookingMode === mode && <Check className="mt-0.5 h-4 w-4 flex-shrink-0 text-primary" />}
                      </button>
                    ))}
                  </div>
                </section>

                <section className="border-t border-border/70 pt-5">
                  <h3 className="text-sm font-semibold text-foreground">Booking notice</h3>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    Minimum number of days ahead clients must book so this vendor can plan ahead. Defaults to 2 days; set 0 to allow same-day bookings.
                  </p>
                  <div className="mt-3 max-w-xs">
                    <label className={labelClass}>Days ahead required</label>
                    <input
                      type="number"
                      min={0}
                      max={365}
                      step={1}
                      value={
                        settingsDraft.minNoticeDays ?? DEFAULT_MIN_NOTICE_DAYS
                      }
                      onChange={(event) =>
                        updateSettings({
                          minNoticeDays: normalizeMinNoticeDays(
                            event.target.value,
                            0,
                          ),
                        })
                      }
                      className={inputClass}
                    />
                  </div>
                </section>

                <section className="border-t border-border/70 pt-5">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <h3 className="text-sm font-semibold text-foreground">Services</h3>
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        Up to 12 services. Leave empty to use a single default payment amount.
                      </p>
                    </div>
                    <Badge tone="neutral">{settingsDraft.services.length} / 12</Badge>
                  </div>
                  <div className="mt-3 space-y-2">
                    {settingsDraft.services.length === 0 && (
                      <div className="rounded-xl border border-dashed border-border px-4 py-4 text-center text-xs text-muted-foreground">
                        No services listed for this vendor.
                      </div>
                    )}
                    {settingsDraft.services.map((service) => (
                      <div key={service.id} className="flex flex-col gap-2 rounded-xl border border-border/70 bg-muted/25 px-3 py-2.5 sm:flex-row sm:items-center">
                        <input
                          value={service.name}
                          onChange={(event) => updateService(service.id, { name: event.target.value })}
                          className={`${inputClass} flex-1`}
                          maxLength={80}
                          aria-label="Service name"
                        />
                        <div className="flex items-center gap-1.5 rounded-lg border border-border bg-input-background px-2.5 py-2">
                          <span className="text-[10px] font-semibold text-muted-foreground">NGN</span>
                          <input
                            type="number"
                            min={0}
                            step="0.01"
                            value={Number.isFinite(service.price) ? service.price : 0}
                            onChange={(event) =>
                              updateService(service.id, {
                                price: event.target.value === "" ? 0 : Math.max(0, Number(event.target.value) || 0),
                              })
                            }
                            className="w-24 bg-transparent text-sm font-semibold text-foreground focus:outline-none"
                            aria-label={`Price for ${service.name}`}
                          />
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            updateSettings({
                              services: settingsDraft.services.filter((s) => s.id !== service.id),
                            })
                          }
                          className="self-end rounded-lg p-2 text-muted-foreground transition-colors hover:bg-[#fbeae4] hover:text-[#b4553f] sm:self-auto"
                          aria-label={`Remove ${service.name}`}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                  <div className="mt-3 flex flex-col gap-2 sm:flex-row">
                    <input
                      value={newService.name}
                      onChange={(event) => setNewService((s) => ({ ...s, name: event.target.value }))}
                      placeholder="New service name"
                      className={`${inputClass} flex-1`}
                      maxLength={80}
                    />
                    <div className="flex gap-2">
                      <div className="flex items-center gap-1.5 rounded-lg border border-border bg-input-background px-2.5 py-2">
                        <span className="text-[10px] font-semibold text-muted-foreground">NGN</span>
                        <input
                          type="number"
                          min={0}
                          step="0.01"
                          value={newService.price}
                          onChange={(event) => setNewService((s) => ({ ...s, price: event.target.value }))}
                          placeholder="0.00"
                          className="w-20 bg-transparent text-sm font-semibold text-foreground placeholder:font-normal focus:outline-none"
                        />
                      </div>
                      <button
                        type="button"
                        onClick={addService}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-3 py-2 text-xs font-semibold text-primary-foreground transition-colors hover:bg-primary/90"
                      >
                        <Plus className="h-3.5 w-3.5" /> Add
                      </button>
                    </div>
                  </div>
                </section>

                <section className="border-t border-border/70 pt-5">
                  <div className="flex items-center gap-2">
                    <CreditCard className="h-4 w-4 text-primary" />
                    <h3 className="text-sm font-semibold text-foreground">Payments</h3>
                  </div>
                  <div className="mt-3 grid gap-4 sm:grid-cols-2">
                    <div className="flex items-center justify-between gap-4 rounded-xl border border-border/70 bg-muted/25 px-3.5 py-3">
                      <div>
                        <div className="text-xs font-semibold text-foreground">Require payment</div>
                        <div className="mt-0.5 text-[11px] text-muted-foreground">
                          Collect payment at checkout via Paystack.
                        </div>
                      </div>
                      <Toggle
                        checked={settingsDraft.payments.enabled}
                        onChange={(next) =>
                          updateSettings({
                            payments: { ...settingsDraft.payments, enabled: next },
                          })
                        }
                        label="Require payment"
                      />
                    </div>
                    <div>
                      <label className={labelClass}>Default amount (NGN)</label>
                      <input
                        type="number"
                        min={0}
                        step="0.01"
                        value={settingsDraft.payments.amount}
                        onChange={(event) =>
                          updateSettings({
                            payments: {
                              ...settingsDraft.payments,
                              amount: Math.max(0, Number(event.target.value) || 0),
                            },
                          })
                        }
                        className={inputClass}
                      />
                      <p className="mt-1 text-[11px] text-muted-foreground">
                        Used when no services are configured or the vendor is in meeting mode.
                      </p>
                    </div>
                  </div>
                </section>

                <section className="border-t border-border/70 pt-5">
                  <h3 className="text-sm font-semibold text-foreground">Notifications</h3>
                  <div className="mt-3 grid gap-2 sm:grid-cols-3">
                    {(
                      [
                        ["emailReminders", "Email reminders"],
                        ["reminder24h", "Appointment reminders"],
                        ["whatsappNotifications", "WhatsApp alerts"],
                      ] as const
                    ).map(([key, label]) => (
                      <div key={key} className="flex items-center justify-between gap-3 rounded-xl border border-border/70 px-3.5 py-3">
                        <span className="text-xs font-medium text-foreground">{label}</span>
                        <Toggle
                          checked={!!settingsDraft.notifications[key]}
                          onChange={(next) =>
                            updateSettings({
                              notifications: { ...settingsDraft.notifications, [key]: next },
                            })
                          }
                          label={label}
                        />
                      </div>
                    ))}
                  </div>
                </section>

                <section className="border-t border-border/70 pt-5">
                  <h3 className="text-sm font-semibold text-foreground">Availability</h3>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    Times are in the vendor&rsquo;s local 24-hour format.
                  </p>
                  <div className="mt-3 divide-y divide-border/60 rounded-xl border border-border/70">
                    {DAYS.map((day) => {
                      const value = settingsDraft.availability?.[day] || {
                        enabled: false,
                        start: "09:00",
                        end: "17:00",
                      };
                      return (
                        <div key={day} className="flex flex-wrap items-center gap-3 px-3.5 py-2.5">
                          <span className="w-24 text-xs font-semibold capitalize text-foreground">{day}</span>
                          <Toggle
                            checked={value.enabled}
                            onChange={(next) => updateDay(day, { enabled: next })}
                            label={`${day} availability`}
                          />
                          {value.enabled ? (
                            <div className="ml-auto flex items-center gap-1.5">
                              <input
                                type="time"
                                value={value.start}
                                onChange={(event) => updateDay(day, { start: event.target.value })}
                                className="rounded-lg border border-border bg-input-background px-2 py-1.5 text-xs text-foreground focus:border-primary focus:outline-none"
                              />
                              <span className="text-xs text-muted-foreground">to</span>
                              <input
                                type="time"
                                value={value.end}
                                onChange={(event) => updateDay(day, { end: event.target.value })}
                                className="rounded-lg border border-border bg-input-background px-2 py-1.5 text-xs text-foreground focus:border-primary focus:outline-none"
                              />
                            </div>
                          ) : (
                            <span className="ml-auto text-[11px] text-muted-foreground">Unavailable</span>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </section>

                <div className="flex justify-end border-t border-border/70 pt-4">
                  <button
                    type="button"
                    onClick={saveSettings}
                    disabled={busy !== null}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-primary px-4 py-2.5 text-xs font-semibold text-primary-foreground transition-colors hover:bg-primary/90 disabled:opacity-50"
                  >
                    {busy === "settings" ? <Spinner className="h-3.5 w-3.5" /> : <Save className="h-3.5 w-3.5" />}
                    Save booking & payment settings
                  </button>
                </div>
              </div>
            )}

            {tab === "payout" && (
              <div className="space-y-5">
                <div
                  className={`flex items-start gap-3 rounded-xl border px-4 py-3 text-xs leading-5 ${
                    detail.settings.payout.recipientCode
                      ? "border-[#cddfc3] bg-[#e9f2e3] text-[#356044]"
                      : "border-[#f0d9ab] bg-[#fbf1dd] text-[#94601d]"
                  }`}
                >
                  <Wallet className="mt-0.5 h-4 w-4 flex-shrink-0" />
                  <div>
                    {detail.settings.payout.recipientCode ? (
                      <>
                        <div className="font-semibold">Payout account verified on Paystack</div>
                        <div className="mt-0.5 break-all">
                          Recipient code: <span className="font-mono">{detail.settings.payout.recipientCode}</span>
                          {detail.settings.payout.verifiedAt
                            ? ` · Verified ${formatDateTime(detail.settings.payout.verifiedAt)}`
                            : ""}
                        </div>
                      </>
                    ) : (
                      <>
                        <div className="font-semibold">Payout account is not verified</div>
                        <div className="mt-0.5">
                          Paystack payouts cannot be sent until the vendor verifies their bank account from Settings. Changing bank details here resets any existing verification.
                        </div>
                      </>
                    )}
                  </div>
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label className={labelClass}>Bank name</label>
                    <input
                      value={payout.bankName}
                      onChange={(event) => handleBankNameChange(event.target.value)}
                      className={inputClass}
                      placeholder="e.g. Access Bank"
                      list="admin-payout-bank-list"
                      autoComplete="off"
                    />
                    <datalist id="admin-payout-bank-list">
                      {banks.map((bank) => (
                        <option key={bank.code} value={bank.name} />
                      ))}
                    </datalist>
                    <p className="mt-1.5 text-[11px] leading-5 text-muted-foreground">
                      {banksLoading
                        ? "Loading banks…"
                        : banksError
                          ? "Bank list unavailable. Enter the bank code manually."
                          : banks.length > 0
                            ? "Choose or type a bank name to auto-fill the bank code."
                            : "Enter the bank code manually."}
                    </p>
                  </div>
                  <div>
                    <label className={labelClass}>Bank code</label>
                    <input
                      value={payout.bankCode}
                      onChange={(event) => setPayout((p) => ({ ...p, bankCode: event.target.value }))}
                      className={inputClass}
                      placeholder="e.g. 044"
                    />
                    <p className="mt-1.5 text-[11px] leading-5 text-muted-foreground">
                      Auto-filled from the bank name; editable if needed.
                    </p>
                  </div>
                  <div>
                    <label className={labelClass}>Account number</label>
                    <input
                      value={payout.accountNumber}
                      onChange={(event) => setPayout((p) => ({ ...p, accountNumber: event.target.value }))}
                      className={inputClass}
                      placeholder="0123456789"
                      inputMode="numeric"
                    />
                  </div>
                  <div>
                    <label className={labelClass}>Account name</label>
                    <input
                      value={payout.accountName}
                      onChange={(event) => setPayout((p) => ({ ...p, accountName: event.target.value }))}
                      className={inputClass}
                      placeholder="Account holder name"
                    />
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border/70 pt-4">
                  <div className="flex items-start gap-2 text-[11px] leading-5 text-muted-foreground">
                    <Landmark className="mt-0.5 h-3.5 w-3.5 flex-shrink-0" />
                    Stored for admin oversight. Bank edits clear the existing Paystack recipient so the vendor re-verifies ownership.
                  </div>
                  <button
                    type="button"
                    onClick={savePayout}
                    disabled={busy !== null}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-primary px-4 py-2.5 text-xs font-semibold text-primary-foreground transition-colors hover:bg-primary/90 disabled:opacity-50"
                  >
                    {busy === "payout" ? <Spinner className="h-3.5 w-3.5" /> : <Save className="h-3.5 w-3.5" />}
                    Save payout account
                  </button>
                </div>
              </div>
            )}

            {tab === "activity" && stats && (
              <div className="space-y-5">
                <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                  {[
                    { label: "Gross collected", value: money(stats.grossCollected) },
                    { label: "Refunded", value: money(stats.refundedAmount) },
                    { label: "Net collected", value: money(stats.netCollected) },
                    { label: "Site profit from vendor", value: money(stats.netProfit) },
                    { label: "Vendor paid out", value: money(stats.vendorPayoutCompleted) },
                    { label: "Held for vendor", value: money(stats.vendorPayoutHeld) },
                    { label: "Pending payouts", value: String(stats.pendingPayoutCount) },
                    { label: "Failed payouts", value: String(stats.failedPayoutCount) },
                  ].map((item) => (
                    <div key={item.label} className="rounded-xl border border-border/70 bg-muted/35 px-3.5 py-3">
                      <div className="text-[10px] font-semibold uppercase tracking-[0.1em] text-muted-foreground">
                        {item.label}
                      </div>
                      <div className="mt-1 text-sm font-semibold tabular-nums text-foreground">{item.value}</div>
                    </div>
                  ))}
                </div>

                <div>
                  <div className="mb-2 flex items-center gap-2">
                    <CalendarClock className="h-4 w-4 text-primary" />
                    <h3 className="text-sm font-semibold text-foreground">Recent appointments</h3>
                  </div>
                  {detail.recentAppointments.length === 0 ? (
                    <EmptyState title="No appointments yet" />
                  ) : (
                    <div className="overflow-x-auto rounded-xl border border-border/70">
                      <table className="w-full min-w-[620px] text-left text-xs">
                        <thead>
                          <tr className="border-b border-border/70 bg-muted/40 text-[10px] uppercase tracking-[0.08em] text-muted-foreground">
                            <th className="px-3.5 py-2.5 font-semibold">Booking</th>
                            <th className="px-3 py-2.5 font-semibold">Client</th>
                            <th className="px-3 py-2.5 font-semibold">Payment</th>
                            <th className="px-3 py-2.5 font-semibold">Payout</th>
                            <th className="px-3.5 py-2.5 text-right font-semibold">Amount</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-border/60">
                          {detail.recentAppointments.map((record) => {
                            const payment = paymentStatusMeta(record.payment.status);
                            const payoutMeta = payoutStatusMeta(record.payment.payoutStatus);
                            return (
                              <tr key={record._id}>
                                <td className="px-3.5 py-2.5">
                                  <div className="max-w-[170px] truncate font-semibold text-foreground">{record.title}</div>
                                  <div className="text-muted-foreground">{formatDate(record.date)} · {record.time}</div>
                                </td>
                                <td className="px-3 py-2.5">
                                  <div className="font-medium text-foreground">{record.client}</div>
                                  <div className="text-muted-foreground">{record.email}</div>
                                </td>
                                <td className="px-3 py-2.5"><Badge tone={payment.tone}>{payment.label}</Badge></td>
                                <td className="px-3 py-2.5"><Badge tone={payoutMeta.tone}>{payoutMeta.label}</Badge></td>
                                <td className="px-3.5 py-2.5 text-right font-semibold tabular-nums text-foreground">
                                  {money(record.payment.amount)}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}
                  <p className="mt-2 text-[11px] text-muted-foreground">
                    Showing up to 8 most recent appointments. Use the Payments section for the full ledger and refund/payout actions.
                  </p>
                </div>
              </div>
            )}
          </div>
        </>
      )}
    </Modal>
  );
}
