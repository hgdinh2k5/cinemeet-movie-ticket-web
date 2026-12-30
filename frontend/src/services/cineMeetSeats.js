import { normalizeId } from "./cineMeetIds";

export const parseSeatLabel = (label = "") => {
  const match = String(label).match(/^([A-Za-z]+)(\d+)$/);
  return { row: match?.[1] ?? "Khác", column: Number(match?.[2] ?? 0) };
};

const position = (seat) => {
  const parsed = parseSeatLabel(seat?.label);
  return { row: seat?.rowLabel ?? parsed.row, column: seat?.columnNumber ?? parsed.column };
};

export const areSeatsAdjacent = (left, right) => {
  if (!left || !right) return false;
  const a = position(left);
  const b = position(right);
  return a.row === b.row && Math.abs(a.column - b.column) === 1;
};

export const findPairStartSeatIds = (seats = []) => new Set(seats.filter((seat) =>
  seat.available && seats.some((neighbor) => neighbor.available && areSeatsAdjacent(seat, neighbor)))
  .map((seat) => normalizeId(seat.id)));

export const buildSeatRows = (seats = []) => {
  const rows = new Map();
  seats.forEach((seat) => {
    const parsed = position(seat);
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
  return new Set(seats.filter((seat) => {
    return areSeatsAdjacent(anchorSeat, seat) &&
      seat.available && !occupiedIds.has(normalizeId(seat.id));
  }).map((seat) => normalizeId(seat.id)));
};
