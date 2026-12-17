import type { Service } from "../types";

// Legacy settings may contain plain service names. Normalize both shapes into
// the priced service model used throughout the app.
export function normalizeServiceList(input: unknown): Service[] {
  if (!Array.isArray(input)) return [];
  const seen = new Set<string>();
  const services: Service[] = [];

  input.forEach((entry, index) => {
    const record =
      entry && typeof entry === "object"
        ? (entry as { id?: unknown; name?: unknown; price?: unknown })
        : null;
    const name = String(
      typeof entry === "string" ? entry : record?.name ?? "",
    )
      .trim()
      .slice(0, 80);
    if (!name) return;

    const key = name.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);

    const rawPrice = record ? Number(record.price) : 0;
    const price = Number.isFinite(rawPrice)
      ? Math.max(0, Math.round(rawPrice * 100) / 100)
      : 0;

    services.push({
      id: record?.id ? String(record.id) : `service-${index}`,
      name,
      price,
    });
  });

  return services.slice(0, 12);
}

export function formatMoney(amount: number, currency = "NGN") {
  const code = (currency || "NGN").toUpperCase();
  try {
    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency: code,
    }).format(Number.isFinite(amount) ? amount : 0);
  } catch {
    return `${code} ${(Number.isFinite(amount) ? amount : 0).toFixed(2)}`;
  }
}


