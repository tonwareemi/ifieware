"use client";

import * as React from "react";
import { Input } from "./ui/input";
import { cn } from "./ui/utils";
import { COUNTRIES, flagEmoji, detectCountry, matchDial } from "./countries";

interface PhoneInputProps
  extends Omit<
    React.InputHTMLAttributes<HTMLInputElement>,
    "value" | "onChange" | "type"
  > {
  value?: string;
  onChange?: (value: string) => void;
}

export function PhoneInput({
  value = "",
  onChange,
  className,
  ...inputProps
}: PhoneInputProps) {
  const parsed = React.useMemo(() => {
    const digits = value.replace(/\D/g, "");
    return digits ? matchDial(digits) : { country: null, local: "" };
  }, [value]);

  const country = parsed.country ?? detectCountry();

  const handleSelectCountry = (code: string) => {
    const selected = COUNTRIES.find((c) => c.code === code);
    if (!selected) return;
    onChange?.(`+${selected.dial}${parsed.local}`);
  };

  const handleLocalChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const local = e.target.value.replace(/[^\d ]/g, "").replace(/\s/g, "");
    onChange?.(`+${country.dial}${local}`);
  };

  return (
    <div className={cn("flex gap-2", className)}>
      <select
        aria-label="Country code"
        value={country.code}
        onChange={(e) => handleSelectCountry(e.target.value)}
        className="border-input bg-input-background dark:bg-input/30 flex h-9 w-[116px] shrink-0 cursor-pointer items-center justify-between rounded-md border px-3 text-sm outline-none transition-[color,box-shadow] focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50"
      >
        {COUNTRIES.map((c) => (
          <option key={c.code} value={c.code}>
            {flagEmoji(c.code)} +{c.dial} {c.name}
          </option>
        ))}
      </select>
      <Input
        type="tel"
        {...inputProps}
        className={cn("flex-1 min-w-0", inputProps.className)}
        value={parsed.local}
        onChange={handleLocalChange}
      />
    </div>
  );
}
