// Views return HTML strings. Escape every dynamic value with esc().
import { escapeHtml as esc, lower, relativeDateTime } from "./format.js";
import { isLocal } from "./config.js";

const ICONS = {
  arrowUp: `<svg viewBox="0 0 30 36" aria-hidden="true"><path d="M15 2 2 16h8v18h10V16h8z" fill="#fff"/></svg>`,
  close: `<svg viewBox="0 0 12 12" aria-hidden="true"><path d="M1 1l10 10M11 1L1 11" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>`,
  truck: (x) => `
    <svg class="truck" style="--x:${x}%" viewBox="0 0 46 30" aria-hidden="true">
      <rect x="1" y="3" width="28" height="19" rx="2" fill="#fff" stroke="#2B3036" stroke-width="2"/>
      <path d="M29 9h8l6 6v7H29z" fill="#F2B705" stroke="#2B3036" stroke-width="2" stroke-linejoin="round"/>
      <path d="M32 11h4l3 3.5h-7z" fill="#2B3036"/>
      <circle cx="9" cy="24" r="4" fill="#2B3036" stroke="#fff" stroke-width="1.5"/>
      <circle cx="36" cy="24" r="4" fill="#2B3036" stroke="#fff" stroke-width="1.5"/>
    </svg>`,
};

export const emptyView = () => `
  <div class="empty">
    <div class="track track--plain"><div class="road"></div></div>
    <h2>Where's your parcel?</h2>
    <p>Enter the waybill number from your order confirmation to see the delivery date and every scan along the way.</p>
  </div>`;

export const loadingView = (awb) => `
  <div class="empty is-loading">
    <div class="track track--plain"><div class="road"></div></div>
    <h2>Looking up ${esc(awb)}</h2>
    <p>Checking the latest scans for this waybill.</p>
  </div>`;

export const notFoundView = (awb) => `
  <div class="notice">
    <h2>No shipment found for ${esc(awb)}</h2>
    <p>Check the waybill number on your order confirmation and try again. New shipments can take a few hours to appear.</p>
  </div>`;

export function errorView(error) {
  const messages = {
    config: [
      "Tracking isn't set up yet",
      "This site needs a tracking proxy. Deploy <code>proxy/worker.js</code> and set <code>PROXY_URL</code> in <code>js/config.js</code>.",
    ],
    network: isLocal
      ? ["Can't reach the local server", "Run <code>node proxy/server.js</code> in the project folder, open <code>http://localhost:8787</code>, then try again."]
      : ["Can't reach the tracking proxy", "Check your connection and try again. If it keeps failing, the proxy may be down."],
    invalid: ["That waybill number isn't valid", esc(error.message || "Waybill numbers are 8 to 20 digits.")],
    http: ["The tracking service didn't respond", `It returned an error (${esc(error.status)}). Wait a minute and try again.`],
  };
  const [title, text] = messages[error.kind] || messages.http;
  return `
    <div class="notice" role="alert">
      <h2>${title}</h2>
      <p>${text}</p>
      <button class="btn-primary" type="button" data-action="retry">Try again</button>
    </div>`;
}

export const recentItemView = (item, isCurrent) => `
  <li class="${isCurrent ? "is-current" : ""}" data-awb="${esc(item.awb)}">
    <button class="chip-open" type="button" data-action="open" aria-label="Track ${esc(item.awb)}">
      <span class="chip-awb">${esc(item.awb)}</span>
      ${item.summary ? `<span class="chip-sub">${esc(item.summary)}</span>` : ""}
    </button>
    <button class="chip-remove" type="button" data-action="remove" aria-label="Remove ${esc(item.awb)} from recent searches" title="Remove">
      ${ICONS.close}
    </button>
  </li>`;

function heroView({ destination, headline, status }) {
  const instruction = status.instruction && lower(status.instruction) !== lower(status.word) ? status.instruction : "";
  const time = status.updatedAt
    ? `<time datetime="${esc(status.updatedAtRaw)}">${esc(relativeDateTime(status.updatedAt))}</time>`
    : "";
  const detail = [esc(instruction), time].filter(Boolean).join(", ");

  return `
    <section class="hero" aria-label="Delivery estimate">
      <div class="sign ${status.tone === "alert" ? "sign--alert" : ""}">
        <div class="sign-dest">
          ${ICONS.arrowUp}
          <div>${esc(destination.name)}${destination.detail ? `<small>${esc(destination.detail)}</small>` : ""}</div>
        </div>
        <div class="sign-rule"></div>
        <p class="sign-kicker">${esc(headline.kicker)}</p>
        <p class="sign-date">${esc(headline.date)}</p>
        ${headline.slot ? `<p class="sign-slot">${esc(headline.slot)}</p>` : ""}
      </div>
      <p class="status-line"><strong>${esc(status.word)}.</strong> ${detail ? `${detail}.` : ""}</p>
    </section>`;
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
      <div class="${classes.join(" ")}" style="--x:${stop.x}%; --i:${i}">
        <span class="milestone ${isDestination ? "milestone--dest" : ""}"></span>
        <span class="stop-label"><b>${esc(stop.name)}</b><span>${esc(stop.note)}</span></span>
      </div>`;
  }).join("");

  return `
    <section class="journey" aria-labelledby="journey-title">
      <h2 class="section-title" id="journey-title">Journey</h2>
      <div class="track" role="img" aria-label="${esc(description)}">
        <div class="road">
          <div class="road-done" style="width:${truckX}%"></div>
          ${ICONS.truck(truckX)}
        </div>
        ${stopsHtml}
      </div>
    </section>`;
}

function timelineView(groups) {
  if (!groups.length) {
    return `<p class="event-meta">No scans recorded yet. Updates appear once the courier scans the parcel.</p>`;
  }
  return groups.map((group) => `
    <div class="timeline-group">
      <h3>${esc(group.title)}${group.date ? ` <span>${esc(group.date)}</span>` : ""}</h3>
      <ol class="timeline">
        ${group.events.map((event) => `
          <li class="event ${event.isLatest ? "event--latest" : ""}">
            <span class="milestone" aria-hidden="true"></span>
            <div class="event-body">
              <p class="event-title">${esc(event.title)}</p>
              ${event.meta ? `<p class="event-meta">${esc(event.meta)}</p>` : ""}
              ${event.isLatest ? `<span class="tag">Latest update</span>` : ""}
            </div>
          </li>`).join("")}
      </ol>
    </div>`).join("");
}

function detailsView(details, raw) {
  const rows = details.map((row) => `
    <div class="details-row">
      <dt>${esc(row.label)}</dt>
      <dd>${esc(row.value)}${row.copyable
        ? `<button class="copy-btn" type="button" data-action="copy" data-value="${esc(row.value)}">Copy</button>`
        : ""}</dd>
    </div>`).join("");

  return `
    <section class="details" aria-labelledby="details-title">
      <h2 class="section-title" id="details-title">Shipment details</h2>
      <dl>${rows}</dl>
      <details class="raw">
        <summary>Show raw response</summary>
        <pre>${esc(JSON.stringify(raw, null, 2))}</pre>
      </details>
    </section>`;
}

export const shipmentView = (model, raw) => `
  <div class="result-grid is-entering">
    ${heroView(model)}
    ${journeyView(model.journey)}
    <section class="updates" aria-labelledby="updates-title">
      <h2 class="section-title" id="updates-title">Updates</h2>
      ${timelineView(model.timeline)}
    </section>
    ${detailsView(model.details, raw)}
  </div>`;
