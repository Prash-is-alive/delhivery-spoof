// Views return HTML strings. Escape every dynamic value with esc().
import { escapeHtml as esc, lower, relativeDateTime } from "./format.js";
import { isLocal } from "./config.js";

const ICONS = {
  arrowUp: `<svg class="sign-arrow" viewBox="0 0 30 36" aria-hidden="true"><path d="M15 2 2 16h8v18h10V16h8z" fill="currentColor"/></svg>`,
  close: `<svg viewBox="0 0 12 12" aria-hidden="true"><path d="M1 1l10 10M11 1L1 11" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>`,
  alert: `<svg class="notice-icon" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10" fill="currentColor"/><path d="M12 7v6" stroke="var(--bg)" stroke-width="2.4" stroke-linecap="round"/><circle cx="12" cy="17" r="1.4" fill="var(--bg)"/></svg>`,
  truck: `
    <svg class="truck" viewBox="0 0 46 30" aria-hidden="true">
      <rect x="1" y="3" width="28" height="19" rx="2" fill="#fff" stroke="#1E2327" stroke-width="2"/>
      <path d="M29 9h8l6 6v7H29z" fill="#F2B705" stroke="#1E2327" stroke-width="2" stroke-linejoin="round"/>
      <path d="M32 11h4l3 3.5h-7z" fill="#1E2327"/>
      <circle cx="9" cy="24" r="4" fill="#1E2327" stroke="#fff" stroke-width="1.5"/>
      <circle cx="36" cy="24" r="4" fill="#1E2327" stroke="#fff" stroke-width="1.5"/>
    </svg>`,
};

const gantry = (signClass, content) => `
  <div class="gantry">
    <div class="sign ${signClass}">${content}</div>
    <div class="gantry-posts" aria-hidden="true"></div>
  </div>`;

const emptyRoad = `<div class="track track--bare" aria-hidden="true"><div class="road"></div></div>`;

/* Screen states */

export const emptyView = () => `
  <section class="hero" aria-labelledby="empty-title">
    ${gantry("sign--prompt", `
      <h1 class="sign-headline sign-headline--prompt" id="empty-title">Where's my parcel?</h1>
      <p class="sign-lead">Enter the waybill number from your order confirmation to see when it arrives and every scan along the way.</p>
    `)}
    ${emptyRoad}
  </section>`;

export const loadingView = (awb) => `
  <section class="hero is-loading" aria-busy="true">
    <p class="visually-hidden" role="status">Looking up ${esc(awb)}</p>
    ${gantry("sign--skeleton", `
      <div class="sign-dest"><span class="sk sk--arrow"></span><span class="sk sk--city"></span></div>
      <div class="sign-eta"><span class="sk sk--date"></span><span class="sk sk--slot"></span></div>
    `)}
    ${emptyRoad}
  </section>`;

export const notFoundView = (awb) => `
  <div class="notice">
    ${ICONS.alert}
    <div>
      <h2>No shipment found for ${esc(awb)}</h2>
      <p>Check the waybill number on your order confirmation and try again. New shipments can take a few hours to appear.</p>
    </div>
  </div>`;

export function errorView(error) {
  const messages = {
    config: [
      "Tracking isn't set up yet",
      "This site needs a tracking proxy. Deploy <code>proxy/worker.js</code> and set <code>PROXY_URL</code> in <code>js/config.js</code>.",
    ],
    network: isLocal
      ? ["Can't reach the local server", "Run <code>node proxy/server.js</code> in the project folder, open <code>http://localhost:8787</code>, then try again."]
      : ["Can't reach the tracking service", "Check your connection and try again. If it keeps failing, the proxy may be down."],
    invalid: ["That waybill number isn't valid", esc(error.message || "Waybill numbers are 8 to 20 digits.")],
    http: ["The tracking service didn't respond", `It returned an error (${esc(error.status)}). Wait a minute and try again.`],
  };
  const [title, text] = messages[error.kind] || messages.http;
  return `
    <div class="notice" role="alert">
      ${ICONS.alert}
      <div>
        <h2>${title}</h2>
        <p>${text}</p>
        <button class="btn btn--secondary" type="button" data-action="retry">Try again</button>
      </div>
    </div>`;
}

/* Recent searches */

export const recentItemView = (item, isCurrent) => `
  <li class="${isCurrent ? "is-current" : ""}" data-awb="${esc(item.awb)}">
    <button class="chip-open" type="button" data-action="open" aria-label="Track ${esc(item.awb)}">
      <span class="chip-awb">${esc(item.awb)}</span>
      ${item.summary ? `<span class="chip-sub">${esc(item.summary)}</span>` : ""}
    </button>
    <button class="chip-remove" type="button" data-action="remove" aria-label="Remove ${esc(item.awb)} from recent searches">
      ${ICONS.close}
    </button>
  </li>`;

/* Shipment */

function signView({ destination, headline, status }) {
  return gantry(status.tone === "alert" ? "sign--alert" : "", `
    <div class="sign-dest">
      ${ICONS.arrowUp}
      <div>
        <p class="sign-city">${esc(destination.name)}</p>
        ${destination.detail ? `<p class="sign-region">${esc(destination.detail)}</p>` : ""}
      </div>
    </div>
    <div class="sign-eta">
      <h1 class="sign-headline">${esc(headline.title)}</h1>
      ${headline.slot ? `<p class="sign-slot">${esc(headline.slot)}</p>` : ""}
    </div>
  `);
}

function journeyView({ stops, truckX }) {
  const description = stops.map((s) => `${s.name} (${lower(s.note)})`).join(", then ");
  const stopsHtml = stops.map((stop, i) => {
    const classes = ["stop"];
    if (i === 0) classes.push("stop--first");
    if (i === stops.length - 1) classes.push("stop--last");
    if (stop.state === "ahead" || stop.state === "destination") classes.push("stop--ahead");
    const isDestination = stop.state.startsWith("destination");
    return `
      <li class="${classes.join(" ")}" data-x="${stop.x}" data-i="${i}">
        <span class="milestone ${isDestination ? "milestone--dest" : ""}" aria-hidden="true"></span>
        <span class="stop-label"><b>${esc(stop.name)}</b><span>${esc(stop.note)}</span></span>
      </li>`;
  }).join("");

  return `
    <div class="track" data-progress="${truckX / 100}">
      <div class="road" role="img" aria-label="Route: ${esc(description)}">
        <div class="road-done"></div>
        <div class="truck-lane">${ICONS.truck}</div>
      </div>
      <ol class="stops">${stopsHtml}</ol>
    </div>`;
}

function statusView(status) {
  const instruction = status.instruction && lower(status.instruction) !== lower(status.word) ? status.instruction : "";
  const time = status.updatedAt
    ? `<time datetime="${esc(status.updatedAtRaw)}">${esc(relativeDateTime(status.updatedAt))}</time>`
    : "";
  const detail = [esc(instruction), time].filter(Boolean).join(", ");
  return `<p class="status"><strong>${esc(status.word)}.</strong> ${detail ? `${detail}.` : ""}</p>`;
}

function timelineView(groups) {
  if (!groups.length) {
    return `<p class="muted">No scans yet. Updates appear once the courier scans the parcel.</p>`;
  }
  return groups.map((group) => `
    <div class="timeline-group">
      <h3>${esc(group.title)}${group.date ? ` <span>${esc(group.date)}</span>` : ""}</h3>
      <ol class="timeline">
        ${group.events.map((event) => `
          <li class="event ${event.isLatest ? "event--latest" : ""}">
            <span class="milestone" aria-hidden="true"></span>
            <div>
              <p class="event-title">${esc(event.title)}${event.isLatest ? `<span class="visually-hidden"> (latest)</span>` : ""}</p>
              ${event.meta ? `<p class="event-meta">${esc(event.meta)}</p>` : ""}
            </div>
          </li>`).join("")}
      </ol>
    </div>`).join("");
}

function detailsView(details) {
  const rows = details.map((row) => `
    <div class="details-row">
      <dt>${esc(row.label)}</dt>
      <dd>
        <span>${esc(row.value)}</span>
        ${row.copyable ? `<button class="copy-btn" type="button" data-action="copy" data-value="${esc(row.value)}">Copy</button>` : ""}
      </dd>
    </div>`).join("");
  return `<dl class="details">${rows}</dl>`;
}

// Inline style attributes are blocked by the Content Security Policy, so position
// values travel as data attributes and are applied here through the CSSOM.
export function applyLayoutVars(root) {
  root.querySelectorAll("[data-x]").forEach((el) => {
    el.style.setProperty("--x", `${Number(el.dataset.x)}%`);
    el.style.setProperty("--i", Number(el.dataset.i));
  });
  root.querySelectorAll("[data-progress]").forEach((el) => {
    el.style.setProperty("--progress", Number(el.dataset.progress));
  });
}

export const shipmentView = (model) => `
  <div class="shipment is-entering">
    <section class="hero" aria-label="Delivery estimate and route">
      ${signView(model)}
      ${journeyView(model.journey)}
    </section>
    ${statusView(model.status)}
    <div class="columns">
      <section aria-labelledby="updates-title">
        <h2 class="section-title" id="updates-title">Updates</h2>
        ${timelineView(model.timeline)}
      </section>
      <section aria-labelledby="details-title">
        <h2 class="section-title" id="details-title">Shipment details</h2>
        ${detailsView(model.details)}
      </section>
    </div>
  </div>`;
