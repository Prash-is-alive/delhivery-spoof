import { RECENT_SEARCHES_KEY, RECENT_SEARCHES_MAX } from "./config.js";

export function getRecentSearches() {
  try {
    const list = JSON.parse(localStorage.getItem(RECENT_SEARCHES_KEY));
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

function save(list) {
  try {
    localStorage.setItem(RECENT_SEARCHES_KEY, JSON.stringify(list.slice(0, RECENT_SEARCHES_MAX)));
  } catch {
    // Storage unavailable (e.g. private mode): searches simply aren't remembered.
  }
}

export function addRecentSearch(awb, summary) {
  const rest = getRecentSearches().filter((item) => item.awb !== awb);
  save([{ awb, summary, savedAt: Date.now() }, ...rest]);
}

export function removeRecentSearch(awb) {
  save(getRecentSearches().filter((item) => item.awb !== awb));
}

export function clearRecentSearches() {
  save([]);
}
