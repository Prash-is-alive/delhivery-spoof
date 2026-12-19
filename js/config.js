// URL of the deployed Cloudflare Worker (see README). Not used on localhost.
export const PROXY_URL = "https://parcel-tracker-proxy.5zg2p96mc7.workers.dev";

export const RECENT_SEARCHES_KEY = "parcel-tracker.recent.v1";
export const THEME_KEY = "parcel-tracker.theme";
export const DEFAULT_THEME = "dark";
export const RECENT_SEARCHES_MAX = 8;

export const AWB_PATTERN = /^\d{8,20}$/;

export const isLocal = ["localhost", "127.0.0.1"].includes(location.hostname);

export const API_BASE = isLocal ? "" : PROXY_URL.replace(/\/$/, "");

export const isProxyMissing = !isLocal && PROXY_URL.includes("REPLACE-WITH");
