import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import {
  Building2,
  Mail,
  Pencil,
  Phone,
  RefreshCw,
  Search,
  UserRound,
  Users,
} from "lucide-react";
import { adminApi, jsonRequest } from "../../lib/adminAuth";
import type { ClientListItem, VendorListItem } from "./types";
import VendorEditor from "./VendorEditor";
import {
  Badge,
  Card,
  EmptyState,
  Modal,
  Pagination,
  Spinner,
  formatDate,
  formatDateTime,
  inputClass,
  labelClass,
  money,
} from "./ui";

function initials(name: string) {
  return (
    (name || "?")
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase())
      .join("") || "?"
  );
}

function ClientEditor({
  client,
  onClose,
  onSaved,
}: {
  client: ClientListItem | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [form, setForm] = useState({ name: "", email: "", phone: "", picture: "" });
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (client) {
      setForm({
        name: client.name || "",
        email: client.email || "",
        phone: client.phone || "",
        picture: client.picture || "",
      });
    }
  }, [client]);

  const save = async () => {
    if (!client || busy) return;
    setBusy(true);
    try {
      await adminApi(
        `/clients/${encodeURIComponent(client.id)}`,
        jsonRequest("PATCH", form),
      );
      toast.success("Client record saved.");
      onSaved();
      onClose();
    } catch (err: any) {
      toast.error(err?.message || "Could not save client.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open={!!client}
      onClose={onClose}
      size="md"
      title={client?.name || "Client record"}
      subtitle="Edit the details stored for this client account."
    >
      {client && (
        <div className="space-y-5 p-5 sm:p-6">
          <div className="grid grid-cols-3 gap-2">
            {[
              { label: "Appointments", value: String(client.stats.appointments) },
              { label: "Paid", value: String(client.stats.paidCount) },
              { label: "Total spent", value: money(client.stats.totalSpent) },
            ].map((item) => (
              <div key={item.label} className="rounded-xl border border-border/70 bg-muted/35 px-3 py-2.5">
                <div className="text-[9px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">
                  {item.label}
                </div>
                <div className="mt-1 truncate text-sm font-semibold tabular-nums text-foreground">
                  {item.value}
                </div>
              </div>
            ))}
          </div>

          <div className="space-y-4">
            <div>
              <label className={labelClass}>Full name</label>
              <input
                value={form.name}
                onChange={(event) => setForm((f) => ({ ...f, name: event.target.value }))}
                className={inputClass}
                maxLength={100}
              />
            </div>
            <div>
              <label className={labelClass}>Email address</label>
              <input
                type="email"
                value={form.email}
                onChange={(event) => setForm((f) => ({ ...f, email: event.target.value }))}
                className={inputClass}
              />
            </div>
            <div>
              <label className={labelClass}>Phone number</label>
              <input
                value={form.phone}
                onChange={(event) => setForm((f) => ({ ...f, phone: event.target.value }))}
                className={inputClass}
                maxLength={40}
                placeholder="+234…"
              />
            </div>
            <div>
              <label className={labelClass}>Profile picture URL</label>
              <input
                value={form.picture}
                onChange={(event) => setForm((f) => ({ ...f, picture: event.target.value }))}
                className={inputClass}
                placeholder="https://…"
              />
            </div>
            <div className="rounded-xl border border-border/70 bg-muted/30 px-3.5 py-3 text-[11px] leading-5 text-muted-foreground">
              <div>
                Firebase UID: <span className="font-mono text-foreground">{client.id}</span>
              </div>
              <div>
                Created {formatDate(client.createdAt)} · Last updated {formatDateTime(client.updatedAt)}
              </div>
              <div>Last appointment: {client.stats.lastAppointment?.replace("T", " · ") || "—"}</div>
            </div>
          </div>

          <div className="flex justify-end gap-2 border-t border-border/70 pt-4">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-border px-4 py-2.5 text-xs font-semibold text-muted-foreground transition-colors hover:bg-secondary"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={save}
              disabled={busy}
              className="inline-flex items-center gap-1.5 rounded-xl bg-primary px-4 py-2.5 text-xs font-semibold text-primary-foreground transition-colors hover:bg-primary/90 disabled:opacity-50"
            >
              {busy && <Spinner className="h-3.5 w-3.5" />}
              Save client
            </button>
          </div>
        </div>
      )}
    </Modal>
  );
}

export default function UsersSection() {
  const [role, setRole] = useState<"vendor" | "client">("vendor");
  const [q, setQ] = useState("");
  const [appliedQ, setAppliedQ] = useState("");
  const [page, setPage] = useState(1);
  const [tick, setTick] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [vendors, setVendors] = useState<VendorListItem[]>([]);
  const [clients, setClients] = useState<ClientListItem[]>([]);
  const [meta, setMeta] = useState({ page: 1, limit: 25, total: 0, pages: 1 });
  const [editingVendor, setEditingVendor] = useState<string | null>(null);
  const [editingClient, setEditingClient] = useState<ClientListItem | null>(null);

  useEffect(() => {
    const timer = setTimeout(() => {
      setAppliedQ(q.trim());
      setPage(1);
    }, 350);
    return () => clearTimeout(timer);
  }, [q]);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const params = new URLSearchParams({
        role,
        page: String(page),
        limit: "25",
      });
      if (appliedQ) params.set("q", appliedQ);
      const data = await adminApi(`/users?${params.toString()}`);
      if (role === "vendor") setVendors(data.items || []);
      else setClients(data.items || []);
      setMeta(data.meta || { page: 1, limit: 25, total: 0, pages: 1 });
    } catch (err: any) {
      setError(err?.message || "Could not load users.");
    } finally {
      setLoading(false);
    }
  }, [role, page, appliedQ, tick]);

  useEffect(() => {
    load();
  }, [load]);

  const changeRole = (next: "vendor" | "client") => {
    if (next === role) return;
    setRole(next);
    setPage(1);
    setQ("");
    setAppliedQ("");
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <div className="mb-2 flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
            <span className="h-1.5 w-1.5 rounded-full bg-[#98ae79]" />
            User management
          </div>
          <h1 className="font-display text-[2rem] font-normal leading-tight tracking-[-0.015em] text-foreground sm:text-[2.5rem]">
            Every vendor and client record
          </h1>
          <p className="mt-1.5 max-w-2xl text-sm leading-6 text-muted-foreground">
            Search accounts, inspect their activity, and edit profile details,
            booking rules, services, notifications, availability and payout info.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setTick((value) => value + 1)}
          className="inline-flex items-center justify-center gap-1.5 self-start rounded-xl border border-border bg-card px-3 py-2 text-xs font-semibold text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground lg:self-auto"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} /> Refresh
        </button>
      </div>

      <Card className="overflow-hidden">
        <div className="flex flex-col gap-3 border-b border-border/70 p-4 sm:flex-row sm:items-center sm:justify-between sm:px-5">
          <div className="flex rounded-xl border border-border bg-muted/40 p-1">
            <button
              type="button"
              onClick={() => changeRole("vendor")}
              className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                role === "vendor"
                  ? "bg-primary text-primary-foreground"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <Building2 className="h-3.5 w-3.5" /> Vendors
            </button>
            <button
              type="button"
              onClick={() => changeRole("client")}
              className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                role === "client"
                  ? "bg-primary text-primary-foreground"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <UserRound className="h-3.5 w-3.5" /> Clients
            </button>
          </div>

          <div className="relative w-full sm:max-w-xs">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
            <input
              value={q}
              onChange={(event) => setQ(event.target.value)}
              placeholder={role === "vendor" ? "Search name, email, phone, UID…" : "Search clients…"}
              className={`${inputClass} pl-9`}
            />
          </div>
        </div>

        {error && (
          <div className="border-b border-[#f0c9bc] bg-[#fbeae4] px-5 py-3 text-xs text-[#8f4130]">
            {error}
          </div>
        )}

        {loading ? (
          <div className="flex items-center justify-center gap-2 py-20 text-sm text-muted-foreground">
            <Spinner /> Loading {role === "vendor" ? "vendors" : "clients"}…
          </div>
        ) : role === "vendor" ? (
          vendors.length === 0 ? (
            <EmptyState
              icon={<Users className="h-5 w-5" />}
              title="No vendors found"
              hint={appliedQ ? "Try a different search term." : "Vendor accounts will appear here after sign-up."}
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[980px] text-left text-sm">
                <thead>
                  <tr className="border-b border-border/70 bg-muted/30 text-[10px] uppercase tracking-[0.1em] text-muted-foreground">
                    <th className="px-5 py-3 font-semibold">Vendor</th>
                    <th className="px-3 py-3 font-semibold">Contact</th>
                    <th className="px-3 py-3 font-semibold">Booking setup</th>
                    <th className="px-3 py-3 text-right font-semibold">Bookings</th>
                    <th className="px-3 py-3 text-right font-semibold">Net volume</th>
                    <th className="px-3 py-3 text-right font-semibold">Site profit</th>
                    <th className="px-5 py-3 text-right font-semibold">Edit</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/60">
                  {vendors.map((vendor) => (
                    <tr key={vendor.id} className="transition-colors hover:bg-secondary/25">
                      <td className="px-5 py-3.5">
                        <div className="flex items-center gap-3">
                          <div className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-full bg-secondary text-[11px] font-bold text-primary">
                            {initials(vendor.username)}
                          </div>
                          <div className="min-w-0">
                            <div className="truncate font-semibold text-foreground">{vendor.username}</div>
                            <div className="font-mono text-[10px] text-muted-foreground">
                              {vendor.id.length > 20 ? `${vendor.id.slice(0, 18)}…` : vendor.id}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="px-3 py-3.5 text-xs">
                        <div className="flex items-center gap-1.5 text-foreground">
                          <Mail className="h-3 w-3 text-muted-foreground" /> {vendor.email || "—"}
                        </div>
                        <div className="mt-1 flex items-center gap-1.5 text-muted-foreground">
                          <Phone className="h-3 w-3" /> {vendor.phoneNumber || "No phone"}
                        </div>
                      </td>
                      <td className="px-3 py-3.5">
                        <div className="flex flex-wrap gap-1.5">
                          <Badge tone={vendor.settingsSummary.bookingMode === "booking" ? "blue" : "neutral"}>
                            {vendor.settingsSummary.bookingMode}
                          </Badge>
                          <Badge tone={vendor.settingsSummary.paymentsEnabled ? "green" : "neutral"}>
                            {vendor.settingsSummary.paymentsEnabled
                              ? `Payments on · ${money(vendor.settingsSummary.paymentAmount)}`
                              : "Payments off"}
                          </Badge>
                          <Badge tone={vendor.settingsSummary.payoutVerified ? "green" : "amber"}>
                            {vendor.settingsSummary.payoutVerified ? "Payout verified" : "Payout unverified"}
                          </Badge>
                        </div>
                        <div className="mt-1.5 text-[10px] text-muted-foreground">
                          {vendor.settingsSummary.servicesCount} service
                          {vendor.settingsSummary.servicesCount === 1 ? "" : "s"}
                          {vendor.settingsSummary.payoutBankName
                            ? ` · ${vendor.settingsSummary.payoutBankName}`
                            : ""}
                        </div>
                      </td>
                      <td className="px-3 py-3.5 text-right tabular-nums text-muted-foreground">
                        <div className="font-semibold text-foreground">{vendor.stats.appointments}</div>
                        <div className="text-[10px]">{vendor.stats.paidCount} paid</div>
                      </td>
                      <td className="px-3 py-3.5 text-right tabular-nums text-foreground">
                        <div className="font-semibold">{money(vendor.stats.netVolume)}</div>
                        {vendor.stats.pendingPayouts > 0 && (
                          <div className="text-[10px] text-muted-foreground">
                            {money(vendor.stats.pendingPayouts)} held
                          </div>
                        )}
                      </td>
                      <td className="px-3 py-3.5 text-right font-semibold tabular-nums text-primary">
                        {money(vendor.stats.netProfit)}
                      </td>
                      <td className="px-5 py-3.5 text-right">
                        <button
                          type="button"
                          onClick={() => setEditingVendor(vendor.id)}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-border px-3 py-1.5 text-xs font-semibold text-foreground transition-colors hover:border-primary/40 hover:bg-secondary"
                        >
                          <Pencil className="h-3 w-3" /> Edit
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        ) : clients.length === 0 ? (
          <EmptyState
            icon={<UserRound className="h-5 w-5" />}
            title="No clients found"
            hint={appliedQ ? "Try a different search term." : "Clients who sign in with Google will appear here."}
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[820px] text-left text-sm">
              <thead>
                <tr className="border-b border-border/70 bg-muted/30 text-[10px] uppercase tracking-[0.1em] text-muted-foreground">
                  <th className="px-5 py-3 font-semibold">Client</th>
                  <th className="px-3 py-3 font-semibold">Contact</th>
                  <th className="px-3 py-3 text-right font-semibold">Appointments</th>
                  <th className="px-3 py-3 text-right font-semibold">Total spent</th>
                  <th className="px-3 py-3 font-semibold">Last appointment</th>
                  <th className="px-5 py-3 text-right font-semibold">Edit</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/60">
                {clients.map((client) => (
                  <tr key={client.id} className="transition-colors hover:bg-secondary/25">
                    <td className="px-5 py-3.5">
                      <div className="flex items-center gap-3">
                        <div className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-full bg-secondary text-[11px] font-bold text-primary">
                          {initials(client.name)}
                        </div>
                        <div className="min-w-0">
                          <div className="truncate font-semibold text-foreground">{client.name || "Unnamed client"}</div>
                          <div className="font-mono text-[10px] text-muted-foreground">
                            {client.id.length > 20 ? `${client.id.slice(0, 18)}…` : client.id}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="px-3 py-3.5 text-xs">
                      <div className="flex items-center gap-1.5 text-foreground">
                        <Mail className="h-3 w-3 text-muted-foreground" /> {client.email || "—"}
                      </div>
                      <div className="mt-1 flex items-center gap-1.5 text-muted-foreground">
                        <Phone className="h-3 w-3" /> {client.phone || "No phone"}
                      </div>
                    </td>
                    <td className="px-3 py-3.5 text-right tabular-nums">
                      <div className="font-semibold text-foreground">{client.stats.appointments}</div>
                      <div className="text-[10px] text-muted-foreground">{client.stats.paidCount} paid</div>
                    </td>
                    <td className="px-3 py-3.5 text-right font-semibold tabular-nums text-foreground">
                      {money(client.stats.totalSpent)}
                    </td>
                    <td className="px-3 py-3.5 text-xs text-muted-foreground">
                      {client.stats.lastAppointment
                        ? client.stats.lastAppointment.replace("T", " · ")
                        : "—"}
                    </td>
                    <td className="px-5 py-3.5 text-right">
                      <button
                        type="button"
                        onClick={() => setEditingClient(client)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-border px-3 py-1.5 text-xs font-semibold text-foreground transition-colors hover:border-primary/40 hover:bg-secondary"
                      >
                        <Pencil className="h-3 w-3" /> Edit
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {!loading && !error && (
          <Pagination
            page={meta.page}
            pages={meta.pages}
            total={meta.total}
            onPage={(next) => setPage(next)}
          />
        )}
      </Card>

      <VendorEditor
        open={!!editingVendor}
        vendorId={editingVendor}
        onClose={() => setEditingVendor(null)}
        onSaved={() => setTick((value) => value + 1)}
      />
      <ClientEditor
        client={editingClient}
        onClose={() => setEditingClient(null)}
        onSaved={() => setTick((value) => value + 1)}
      />
    </div>
  );
}
