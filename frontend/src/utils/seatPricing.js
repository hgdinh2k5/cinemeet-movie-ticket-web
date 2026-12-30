export const DEFAULT_SEAT_SURCHARGES = Object.freeze({
  STANDARD: 0,
  VIP: 20000,
  COUPLE: 40000,
});

export function normalizeSeatType(seatType) {
  const raw = String(seatType || "STANDARD").trim().toUpperCase();
  if (raw === "SWEETBOX") return "COUPLE";
  if (raw === "REGULAR") return "STANDARD";
  return raw;
}

export function normalizeSeatSurcharges(surcharges) {
  if (!surcharges || typeof surcharges !== "object") {
    return { ...DEFAULT_SEAT_SURCHARGES };
  }
  const parse = (val, fallback) => {
    const n = Number(val);
    return Number.isFinite(n) && n >= 0 ? Math.round(n) : fallback;
  };
  return {
    STANDARD: parse(surcharges.STANDARD, DEFAULT_SEAT_SURCHARGES.STANDARD),
    VIP: parse(surcharges.VIP, DEFAULT_SEAT_SURCHARGES.VIP),
    COUPLE: parse(surcharges.COUPLE ?? surcharges.SWEETBOX, DEFAULT_SEAT_SURCHARGES.COUPLE),
  };
}

export function getSeatPrice(showtime, seat) {
  if (seat && typeof seat.price === "number" && Number.isFinite(seat.price)) {
    return seat.price;
  }
  const base = Math.max(0, Number(showtime?.basePrice) || 0);
  const surcharges = normalizeSeatSurcharges(showtime?.seatSurcharges);
  const type = normalizeSeatType(typeof seat === "string" ? seat : seat?.seatType || seat?.type);
  if (type === "VIP") return base + surcharges.VIP;
  if (type === "COUPLE") return base + surcharges.COUPLE;
  return base + surcharges.STANDARD;
}

export function calculateSeatsTotal(showtime, seats = []) {
  return (seats || []).reduce((sum, seat) => sum + getSeatPrice(showtime, seat), 0);
}
