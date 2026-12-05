import "server-only";
import QRCode from "qrcode";

/** The link a table's QR code opens. */
export function tableUrl(origin: string, token: string): string {
  return `${origin.replace(/\/+$/, "")}/t/${token}`;
}

/** A QR code as an SVG string, rendered on the server. */
export function qrSvg(text: string): Promise<string> {
  return QRCode.toString(text, { type: "svg", margin: 1, errorCorrectionLevel: "M" });
}
