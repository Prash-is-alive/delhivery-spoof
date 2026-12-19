import { AWB_PATTERN } from "./js/config.js";
import { fetchShipment } from "./js/api.js";
import { getRecentSearches, addRecentSearch, removeRecentSearch, clearRecentSearches } from "./js/storage.js";
import { toShipmentModel } from "./js/shipment.js";
import { initThemeToggle } from "./js/theme.js";
import { emptyView, loadingView, notFoundView, errorView, shipmentView, recentItemView, applyLayoutVars } from "./js/views.js";

const el = {
  form: document.querySelector("#search-form"),
  input: document.querySelector("#awb-input"),
  hint: document.querySelector("#awb-hint"),
  submit: document.querySelector("#search-submit"),
  recent: document.querySelector("#recent"),
  recentList: document.querySelector("#recent-list"),
  clearRecent: document.querySelector("#recent-clear"),
  themeToggle: document.querySelector("#theme-toggle"),
  trackAnother: document.querySelector("#track-another"),
  result: document.querySelector("#result"),
};

const prefersReducedMotion = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

const state = {
  currentAwb: null,
  request: null,
};

function validateAwb(value) {
  if (!value) return "Enter a waybill number to track.";
  if (!/^\d+$/.test(value)) return "Waybill numbers contain digits only.";
  if (!AWB_PATTERN.test(value)) return "Waybill numbers are 8 to 20 digits long.";
  return "";
}

function showInputError(message) {
  el.input.setAttribute("aria-invalid", "true");
  el.hint.textContent = message;
  el.input.focus();
}

function clearInputError() {
  el.input.removeAttribute("aria-invalid");
  el.hint.textContent = "";
}

function setBusy(isBusy) {
  el.submit.disabled = isBusy;
  el.submit.textContent = isBusy ? "Tracking" : "Track";
  el.result.toggleAttribute("aria-busy", isBusy);
}

el.form.addEventListener("submit", (event) => {
  event.preventDefault();
  const awb = el.input.value.replace(/\s+/g, "");
  const error = validateAwb(awb);
  if (error) return showInputError(error);
  track(awb);
});

el.input.addEventListener("input", () => {
  if (el.input.hasAttribute("aria-invalid")) clearInputError();
});

async function track(awb) {
  clearInputError();
  el.input.value = awb;
  state.currentAwb = awb;
  updateUrl(awb);

  state.request?.abort();
  state.request = new AbortController();

  setBusy(true);
  el.result.innerHTML = loadingView(awb);

  try {
    const { shipment } = await fetchShipment(awb, state.request.signal);
    if (!shipment) {
      el.result.innerHTML = notFoundView(awb);
      return;
    }
    const model = toShipmentModel(shipment);
    el.result.innerHTML = shipmentView(model);
    applyLayoutVars(el.result);
    document.title = `${model.status.word}: ${model.awb}`;
    addRecentSearch(awb, model.summary);
  } catch (error) {
    if (error.name === "AbortError") return;
    el.result.innerHTML = errorView(error);
  } finally {
    setBusy(false);
    renderRecentSearches();
  }
}

function updateUrl(awb) {
  const url = new URL(location.href);
  url.searchParams.set("awb", awb);
  history.replaceState(null, "", url);
}

function renderRecentSearches() {
  const items = getRecentSearches();
  el.recent.hidden = items.length === 0;
  el.recentList.innerHTML = items.map((item) => recentItemView(item, item.awb === state.currentAwb)).join("");
}

function removeWithAnimation(listItem, awb) {
  const finish = () => {
    removeRecentSearch(awb);
    renderRecentSearches();
    (el.recentList.querySelector("[data-action='remove']") || el.input).focus();
  };
  if (prefersReducedMotion()) return finish();
  listItem.classList.add("is-leaving");
  setTimeout(finish, 180);
}

el.recentList.addEventListener("click", (event) => {
  const button = event.target.closest("[data-action]");
  if (!button) return;
  const listItem = button.closest("li");
  const awb = listItem.dataset.awb;

  if (button.dataset.action === "open") track(awb);
  if (button.dataset.action === "remove") removeWithAnimation(listItem, awb);
});

el.trackAnother.addEventListener("click", () => {
  window.scrollTo({ top: 0, behavior: prefersReducedMotion() ? "auto" : "smooth" });
  el.input.focus({ preventScroll: true });
  el.input.select();
});

el.clearRecent.addEventListener("click", () => {
  clearRecentSearches();
  renderRecentSearches();
  el.input.focus();
});

async function copyToClipboard(button) {
  try {
    await navigator.clipboard.writeText(button.dataset.value);
    button.textContent = "Copied";
    button.classList.add("is-done");
  } catch {
    button.textContent = "Copy failed";
  }
  setTimeout(() => {
    button.textContent = "Copy";
    button.classList.remove("is-done");
  }, 1600);
}

el.result.addEventListener("click", (event) => {
  const button = event.target.closest("[data-action]");
  if (!button) return;
  if (button.dataset.action === "copy") copyToClipboard(button);
  if (button.dataset.action === "retry" && state.currentAwb) track(state.currentAwb);
});

function init() {
  initThemeToggle(el.themeToggle);
  renderRecentSearches();
  const awbFromUrl = new URLSearchParams(location.search).get("awb");
  if (awbFromUrl && AWB_PATTERN.test(awbFromUrl)) {
    track(awbFromUrl);
  } else {
    el.result.innerHTML = emptyView();
    el.input.focus();
  }
}

init();
