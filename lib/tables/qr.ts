import "server-only";
import QRCode from "qrcode";

/**
 * The site's origin for QR links. From AUTH_URL when set (deployed), keeping only its origin: Auth.js
 * allows a path there ("…/api/auth"), which would break every printed code. Otherwise this request's
 * host, over http when it names a port or localhost (a dev machine), else https.
 */
export function siteOrigin(authUrl: string | undefined, host: string | null, proto: string | null): string {
  if (authUrl) return new URL(authUrl).origin;
  const h = host ?? "localhost:3000";
  const scheme = proto ?? (h.startsWith("localhost") || /:\d+$/.test(h) ? "http" : "https");
  return `${scheme}://${h}`;
}

/** The link a table's QR code opens. */
export function tableUrl(origin: string, token: string): string {
  return `${origin.replace(/\/+$/, "")}/t/${token}`;
}

/** A QR code as an SVG string, rendered on the server. */
export function qrSvg(text: string): Promise<string> {
  return QRCode.toString(text, { type: "svg", margin: 1, errorCorrectionLevel: "M" });
}
