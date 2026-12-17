import { useEffect, useState } from "react";
import { AlertCircle, BadgeCheck, Check, Loader2, Landmark } from "lucide-react";
import type { PayoutSettings } from "../types";
import { API } from "../lib/api";

export function PayoutSettingsCard({
  userId,
  payout,
  onSaved,
}: {
  userId: string;
  payout?: PayoutSettings;
  onSaved: (payout: PayoutSettings) => void;
}) {
  const [banks, setBanks] = useState<{ code: string; name: string }[]>([]);
  const [banksError, setBanksError] = useState("");
  const [loadingBanks, setLoadingBanks] = useState(true);
  const [bankCode, setBankCode] = useState(payout?.bankCode || "");
  const [accountNumber, setAccountNumber] = useState(
    payout?.accountNumber || "",
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    if (payout?.bankCode) setBankCode(payout.bankCode);
    if (payout?.accountNumber) setAccountNumber(payout.accountNumber);
  }, [payout?.bankCode, payout?.accountNumber]);

  useEffect(() => {
    let cancelled = false;
    fetch(API("/payments/banks"))
      .then(async (r) => {
        const data = await r.json();
        if (!r.ok) throw new Error(data.error || "Could not load banks");
        return data;
      })
      .then((data) => {
        if (!cancelled) setBanks(Array.isArray(data) ? data : []);
      })
      .catch((e) => {
        if (!cancelled) setBanksError(e.message || "Could not load banks");
      })
      .finally(() => {
        if (!cancelled) setLoadingBanks(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const handleSave = async () => {
    setError("");
    setSaved(false);
    const cleanAccount = accountNumber.replace(/\s+/g, "");
    if (!bankCode) {
      setError("Select your bank.");
      return;
    }
    if (!/^\d{10}$/.test(cleanAccount)) {
      setError("Enter a valid 10-digit account number.");
      return;
    }
    setSaving(true);
    try {
      const bank = banks.find((b) => b.code === bankCode);
      const res = await fetch(API(`/payments/payout/${userId}`), {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          bankCode,
          bankName: bank?.name || "",
          accountNumber: cleanAccount,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Could not verify payout account");
      }
      onSaved(data.payout);
      setSaved(true);
      setTimeout(() => setSaved(false), 2000);
    } catch (e: any) {
      setError(e.message || "Could not save payout account.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="bg-card rounded-2xl border border-border p-6">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2
            className="text-base font-semibold text-foreground"
            style={{ fontFamily: "'DM Sans', sans-serif" }}
          >
            Payout bank account
          </h2>
          <p className="text-xs text-muted-foreground mt-1 leading-5">
            When you verify a client code in the appointment details, the full
            booking amount is transferred automatically to this bank account.
          </p>
        </div>
        {payout?.recipientCode && (
          <span className="inline-flex items-center gap-1 rounded-full bg-[#edf3e4] px-2.5 py-1 text-[11px] font-semibold text-[#4d6b3f] flex-shrink-0">
            <BadgeCheck className="w-3 h-3" /> Verified
          </span>
        )}
      </div>

      {payout?.recipientCode && (
        <div className="mt-4 rounded-xl border border-border bg-secondary/30 px-4 py-3 text-xs">
          <div className="flex items-center gap-2 font-semibold text-foreground">
            <Landmark className="w-3.5 h-3.5 text-primary" />
            {payout.bankName || "Bank"} · {payout.accountNumber}
          </div>
          <div className="mt-1 text-muted-foreground">
            {payout.accountName}
          </div>
        </div>
      )}

      {banksError && (
        <div className="mt-4 flex items-start gap-2 rounded-xl border border-[#e8c9bd] bg-[#fbeee8] px-3 py-2.5 text-xs leading-5 text-[#8d3f2c]">
          <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5" />
          <span>{banksError}</span>
        </div>
      )}

      <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">
            Bank
          </label>
          <select
            value={bankCode}
            onChange={(e) => setBankCode(e.target.value)}
            disabled={loadingBanks || !!banksError}
            className="w-full mt-1.5 px-3 py-2 rounded-lg border border-border bg-input-background text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary disabled:opacity-60"
          >
            <option value="">
              {loadingBanks ? "Loading banks…" : "Select bank"}
            </option>
            {banks.map((bank) => (
              <option key={bank.code} value={bank.code}>
                {bank.name}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">
            Account number
          </label>
          <input
            value={accountNumber}
            onChange={(e) =>
              setAccountNumber(e.target.value.replace(/[^\d]/g, "").slice(0, 10))
            }
            inputMode="numeric"
            placeholder="0123456789"
            className="w-full mt-1.5 px-3 py-2 rounded-lg border border-border bg-input-background text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary"
          />
        </div>
      </div>

      <p className="text-[11px] text-muted-foreground mt-2 leading-5">
        We verify the account name with Paystack before saving. Paystack
        transfer fees are already covered by the client at checkout.
      </p>

      {error && (
        <div className="flex items-start gap-2 mt-3 text-xs text-[#b4553f]">
          <AlertCircle className="w-3.5 h-3.5 mt-0.5 flex-shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <div className="mt-4 flex justify-end">
        <button
          type="button"
          onClick={handleSave}
          disabled={saving || loadingBanks || !!banksError}
          className="flex items-center gap-1.5 px-4 py-2 rounded-lg bg-primary text-primary-foreground text-xs font-semibold hover:bg-primary/90 transition-colors disabled:opacity-60"
        >
          {saving ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
          ) : saved ? (
            <Check className="w-3.5 h-3.5" />
          ) : null}
          {saving ? "Verifying…" : saved ? "Saved!" : "Verify & save account"}
        </button>
      </div>
    </div>
  );
}
