import { describe, expect, it } from "vitest";
import { SIGNUP_CREDIT_CENTS, centsToPesoInput, formatPeso, formatPesoShort, parsePesoToCents } from "@/lib/money";

describe("money", () => {
  it("starts every customer with ₱10,000.00", () => {
    expect(SIGNUP_CREDIT_CENTS).toBe(1_000_000);
    expect(formatPeso(SIGNUP_CREDIT_CENTS)).toBe("₱10,000.00");
  });

  it("formats centavos", () => {
    expect(formatPeso(0)).toBe("₱0.00");
    expect(formatPeso(16050)).toBe("₱160.50");
    expect(formatPesoShort(16000)).toBe("₱160");
    expect(formatPesoShort(16050)).toBe("₱160.50");
  });

  it("rejects non-integer centavos", () => {
    expect(() => formatPeso(1.5)).toThrow(RangeError);
  });

  it("parses typed peso amounts", () => {
    expect(parsePesoToCents("160")).toBe(16000);
    expect(parsePesoToCents("1,250.5")).toBe(125050);
    expect(parsePesoToCents("₱99.95")).toBe(9995);
    expect(parsePesoToCents(" 0.05 ")).toBe(5);
  });

  it("rejects invalid peso amounts", () => {
    for (const bad of ["", "-5", "1.234", "abc", "1e3", "12.", ".5"]) {
      expect(parsePesoToCents(bad), bad).toBeNull();
    }
  });

  it("turns centavos back into editable peso text", () => {
    expect(centsToPesoInput(16000)).toBe("160");
    expect(centsToPesoInput(16050)).toBe("160.50");
    expect(centsToPesoInput(5)).toBe("0.05");
    expect(parsePesoToCents(centsToPesoInput(123456))).toBe(123456);
  });
});
