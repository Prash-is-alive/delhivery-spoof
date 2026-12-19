import { API_BASE, isProxyMissing } from "./config.js";

/** kind: "config" | "network" | "invalid" | "http" */
export class TrackingError extends Error {
  constructor(kind, info = {}) {
    super(info.message || kind);
    this.kind = kind;
    this.status = info.status;
  }
}

/** Resolves to { shipment, raw }; shipment is null when the waybill isn't found. */
export async function fetchShipment(awb, signal) {
  if (isProxyMissing) throw new TrackingError("config");

  let response;
  try {
    response = await fetch(`${API_BASE}/api/track?wbn=${encodeURIComponent(awb)}`, {
      signal,
      headers: { Accept: "application/json" },
    });
  } catch (err) {
    if (err.name === "AbortError") throw err;
    throw new TrackingError("network");
  }

  const body = await response.json().catch(() => null);

  if (response.status === 400) throw new TrackingError("invalid", { message: body?.message });
  if (!response.ok) throw new TrackingError("http", { status: response.status });

  const shipment = Array.isArray(body?.data) ? body.data[0] ?? null : null;
  return { shipment, raw: body };
}
