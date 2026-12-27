import { normalizeId } from "./cineMeetIds";

export const parseSeatLabel = (label = "") => {
  const match = String(label).match(/^([A-Za-z]+)(\d+)$/);
  return { row: match?.[1] ?? "Khác", column: Number(match?.[2] ?? 0) };
};

export const buildSeatRows = (seats = []) => {
  const rows = new Map();
  seats.forEach((seat) => {
    const parsed = parseSeatLabel(seat.label);
    if (!rows.has(parsed.row)) rows.set(parsed.row, []);
    rows.get(parsed.row).push({ ...seat, rowLabel: parsed.row, columnNumber: parsed.column });
  });
  return [...rows.entries()]
    .sort(([a], [b]) => a.localeCompare(b, "vi", { numeric: true }))
    .map(([rowLabel, rowSeats]) => ({ rowLabel,
      seats: rowSeats.sort((a, b) => a.columnNumber - b.columnNumber) }));
};

export const findAdjacentSeatIds = (anchorSeat, seats = [], members = []) => {
  if (!anchorSeat) return new Set();
  const occupiedIds = new Set(members.map((member) => normalizeId(member.seatId)).filter(Boolean));
  const anchor = parseSeatLabel(anchorSeat.label);
  return new Set(seats.filter((seat) => {
    const current = parseSeatLabel(seat.label);
    return current.row === anchor.row && Math.abs(current.column - anchor.column) === 1 &&
      seat.available && !occupiedIds.has(normalizeId(seat.id));
  }).map((seat) => normalizeId(seat.id)));
};
