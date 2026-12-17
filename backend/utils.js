export function toPlain(doc) {
  if (!doc) return doc;
  const obj = typeof doc.toObject === "function" ? doc.toObject() : doc;
  delete obj._id;
  delete obj.__v;
  delete obj.createdAt;
  delete obj.updatedAt;
  return obj;
}

export function toPlainArray(docs) {
  return (docs || []).map(toPlain);
}

// Settings may contain legacy service strings from before prices existed.
// Normalize them into stable { id, name, price } objects.
export function normalizeServices(services) {
  if (!Array.isArray(services)) return [];
  const seen = new Set();
  const seenIds = new Set();
  const normalized = [];

  services.forEach((service, index) => {
    const isString = typeof service === "string";
    const name = String(
      isString ? service : service?.name ?? "",
    )
      .trim()
      .slice(0, 80);
    if (!name) return;

    const key = name.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);

    const rawPrice = isString ? 0 : Number(service?.price);
    const price = Number.isFinite(rawPrice)
      ? Math.max(0, Math.round(rawPrice * 100) / 100)
      : 0;

    let id = String(!isString && service?.id ? service.id : `service-${index}`)
      .trim()
      .slice(0, 100);
    if (!id || seenIds.has(id)) {
      const base = `service-${index}`;
      id = base;
      let suffix = 1;
      while (seenIds.has(id)) {
        id = `${base}-${suffix}`;
        suffix += 1;
      }
    }
    seenIds.add(id);

    normalized.push({ id, name, price });
  });

  return normalized.slice(0, 12);
}

export function sanitizeVendorAppointment(doc) {
  const obj = toPlain(doc);
  if (obj?.payment) {
    delete obj.payment.codeHash;
    delete obj.payment.codeEncrypted;
  }
  return obj;
}

export function sanitizeVendorAppointments(docs) {
  return (docs || []).map(sanitizeVendorAppointment);
}
