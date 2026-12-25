// Maps the raw API response to the data the views render. No DOM access.
import {
  lower, sentenceCase, parsePlace, placeShortName, parseTimestamp,
  parseDeliveryDate, shortDate, clockTime, relativeDateTime, capitalize,
} from "./format.js";

const STATUSES = {
  MANIFESTED:       { word: "Booked", tone: "go" },
  PENDING:          { word: "Waiting for pickup", tone: "go" },
  PICKED_UP:        { word: "Picked up", tone: "go" },
  IN_TRANSIT:       { word: "In transit", tone: "go" },
  DISPATCHED:       { word: "Out for delivery", tone: "go" },
  OUT_FOR_DELIVERY: { word: "Out for delivery", tone: "go" },
  DELIVERED:        { word: "Delivered", tone: "done" },
  UNDELIVERED:      { word: "Delivery attempt failed", tone: "alert" },
  RTO:              { word: "Returning to seller", tone: "alert" },
  RETURNED:         { word: "Returned to seller", tone: "alert" },
  LOST:             { word: "Marked as lost", tone: "alert" },
};

const isReturnFlow = (shipment) => lower(shipment.currentFlow) === "reverse";

function describeStatus(shipment) {
  const code = shipment.status?.status;
  const known = STATUSES[code];
  // For return pickups, "instructions" ("Out for pickup") is more precise than hqStatus ("Dispatched").
  const fallback = isReturnFlow(shipment) ? shipment.status?.instructions : shipment.hqStatus;
  return {
    code,
    word: known?.word || sentenceCase(fallback || code) || "Status unknown",
    tone: known?.tone || "go",
    instruction: sentenceCase(shipment.status?.instructions),
    updatedAt: parseTimestamp(shipment.status?.statusDateTime),
    updatedAtRaw: shipment.status?.statusDateTime || "",
  };
}

/** All scans in time order (oldest first), each tagged with its tracking-state index. */
function collectScans(states) {
  const scans = states.flatMap((state, stateIndex) =>
    (state.scans || []).map((scan) => ({ ...scan, stateIndex })),
  );
  const allDated = scans.length > 0 && scans.every((s) => parseTimestamp(s.scanDateTime));
  if (allDated) scans.sort((a, b) => parseTimestamp(a.scanDateTime) - parseTimestamp(b.scanDateTime));
  return scans;
}

function toEvent(scan, isLatest) {
  const [remark] = String(scan.scanNslRemark || scan.scan || "Scan recorded").split("|");
  const place = parsePlace(scan.scannedLocation);
  const time = parseTimestamp(scan.scanDateTime);
  const location = place ? [place.name, place.region].filter(Boolean).join(", ") : scan.cityLocation || "";
  return {
    title: remark.trim(),
    meta: [location, time && relativeDateTime(time)].filter(Boolean).join(", "),
    isLatest,
  };
}

/** Timeline grouped by tracking state, newest group and newest scan first. */
function buildTimeline(states, scans) {
  const latest = scans[scans.length - 1];
  return states
    .map((state, index) => ({
      title: sentenceCase(state.label) || "Updates",
      date: state.date || "",
      events: scans
        .filter((scan) => scan.stateIndex === index)
        .reverse()
        .map((scan) => toEvent(scan, scan === latest)),
    }))
    .filter((group) => group.events.length > 0)
    .reverse();
}

// Stops along the road: first scan, latest scan, next facility, destination.
function buildJourney(shipment, scans, delivered, isReturn) {
  const address = shipment.addressInfo || {};
  const stops = [];
  const addStop = (name, note, state) => {
    if (!name) return;
    if (stops.length && lower(stops.at(-1).name) === lower(name)) return;
    stops.push({ name, note, state });
  };

  if (scans.length) {
    const first = scans[0];
    const last = scans.at(-1);
    addStop(placeShortName(first.scannedLocation) || first.cityLocation, scans.length > 1 ? "Picked up" : "Last scan", "reached");
    if (scans.length > 1) addStop(placeShortName(last.scannedLocation) || last.cityLocation, "Last scan", "reached");

    // Remarks end with the next facility: "Package loaded and moving ... | Greater Thane"
    const nextFacility = String(last.scanNslRemark || "").split("|")[1]?.trim();
    if (!delivered && nextFacility && lower(nextFacility) !== lower(address.city)) {
      addStop(nextFacility, "Next facility", "ahead");
    }
  }

  const destination = address.city
    ? [address.city, address.pincode].filter(Boolean).join(" ")
    : address.pincode ? `PIN ${address.pincode}` : "Your address";
  addStop(destination, isReturn ? "Pickup address" : "Your address", delivered ? "destination-reached" : "destination");

  const count = stops.length;
  stops.forEach((stop, i) => { stop.x = count === 1 ? 100 : (i / (count - 1)) * 100; });

  const reached = stops.filter((s) => s.state === "reached" || s.state === "destination-reached").length;
  let truckX = 4;
  if (delivered) truckX = 100;
  else if (reached > 0) {
    const from = stops[reached - 1];
    const to = stops[reached] || from;
    truckX = from.x + (to.x - from.x) * 0.45;
  }

  return { stops, truckX };
}

function buildHeadline(status, eta, isReturn) {
  if (status.code === "DELIVERED") {
    const at = status.updatedAt;
    return { title: at ? `Delivered ${shortDate(at)}` : "Delivered", slot: at ? `At ${clockTime(at)}` : "" };
  }
  if (status.tone === "alert") {
    return { title: status.word, slot: eta ? `Was due ${eta.label}` : "" };
  }
  const flowNote = isReturn ? "Return shipment" : "";
  // eta.date is null when the API sends free text such as "Pickup Today"
  if (eta && !eta.date) {
    return { title: sentenceCase(eta.label), slot: flowNote || status.word };
  }
  if (eta) {
    const verb = isReturn ? "Pickup" : "Arrives";
    return { title: `${verb} ${eta.label}`, slot: eta.slot ? `In the ${lower(eta.slot)}` : flowNote };
  }
  return { title: status.word, slot: flowNote || "Delivery date not confirmed yet" };
}

function buildDetails(shipment, status, delivered, isReturn) {
  const address = shipment.addressInfo || {};
  const service = [shipment.productType, isReturn && "return pickup", shipment.isInternational && "international"];
  const expected = shipment.deliveryDate || sentenceCase(shipment.deliveryDate_v1);
  return [
    { label: "Waybill", value: shipment.awb, copyable: true },
    shipment.referenceNo && { label: "Order reference", value: shipment.referenceNo },
    { label: isReturn ? "Pickup address" : "Destination", value: [[address.city, address.state].filter(Boolean).join(", "), address.pincode].filter(Boolean).join(" ") },
    !delivered && expected && { label: "Expected", value: expected },
    status.updatedAt && { label: "Last update", value: capitalize(relativeDateTime(status.updatedAt)) },
    { label: "Service", value: service.filter(Boolean).join(", ") },
    typeof shipment.canUpdateAddress === "boolean" && {
      label: "Address changes",
      value: shipment.canUpdateAddress ? "Still allowed" : "No longer allowed",
    },
  ].filter(Boolean);
}

export function toShipmentModel(shipment) {
  const status = describeStatus(shipment);
  const delivered = status.code === "DELIVERED";
  const isReturn = isReturnFlow(shipment);
  const address = shipment.addressInfo || {};
  const eta = parseDeliveryDate(shipment.deliveryDate) ||
    (shipment.deliveryDate_v1 ? { label: shipment.deliveryDate_v1, slot: "" } : null);
  const states = Array.isArray(shipment.trackingStates) ? shipment.trackingStates : [];
  const scans = collectScans(states);

  return {
    awb: shipment.awb,
    status,
    destination: {
      name: address.city || (isReturn ? "Pickup from you" : "Your address"),
      detail: [address.state, address.pincode].filter(Boolean).join(" "),
    },
    headline: buildHeadline(status, eta, isReturn),
    journey: buildJourney(shipment, scans, delivered, isReturn),
    timeline: buildTimeline(states, scans),
    details: buildDetails(shipment, status, delivered, isReturn),
    summary: [address.city || address.pincode, lower(status.word)].filter(Boolean).join(", "),
  };
}
