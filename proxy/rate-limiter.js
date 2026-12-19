import { DurableObject } from "cloudflare:workers";

// One instance per visitor IP, so its count is exact (unlike the approximate
// built-in rate-limit binding). Counts reset if Cloudflare evicts the instance,
// which only makes the limit more lenient.
export class RateLimiter extends DurableObject {
  windowStart = 0;
  count = 0;

  /** Returns true while the caller is within `limit` requests per `periodMs`. */
  check(limit, periodMs) {
    const now = Date.now();
    if (now - this.windowStart >= periodMs) {
      this.windowStart = now;
      this.count = 0;
    }
    this.count += 1;
    return this.count <= limit;
  }
}
