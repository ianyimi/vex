import type { TelemetryHostKind } from "./types";

const LOOPBACK_IPV4_PATTERN = /^127\.\d{1,3}\.\d{1,3}\.\d{1,3}$/;

function stripPort(host: string): string {
  if (host.startsWith("[")) {
    const closeBracket = host.indexOf("]");
    return closeBracket === -1 ? host.slice(1) : host.slice(1, closeBracket);
  }
  const lastColon = host.lastIndexOf(":");
  if (lastColon === -1) return host;
  const afterColon = host.slice(lastColon + 1);
  return /^\d+$/.test(afterColon) ? host.slice(0, lastColon) : host;
}

/**
 * Buckets a `Host` header value into a {@link TelemetryHostKind}, never the
 * domain itself.
 * @param props.host The raw `Host` header value, or `null` when unavailable.
 * @returns `"localhost"` for loopback hosts, `"vercelPreview"` for
 *   `*.vercel.app`, `"custom"` for anything else, `"unknown"` for a missing host.
 */
export function resolveHostKind(props: { host: string | null }): TelemetryHostKind {
  if (!props.host) return "unknown";
  const hostname = stripPort(props.host).toLowerCase();
  if (!hostname) return "unknown";
  if (
    hostname === "localhost" ||
    hostname === "::1" ||
    LOOPBACK_IPV4_PATTERN.test(hostname) ||
    hostname.endsWith(".local")
  ) {
    return "localhost";
  }
  if (hostname.endsWith(".vercel.app")) return "vercelPreview";
  return "custom";
}
