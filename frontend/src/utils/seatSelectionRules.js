export function findOrphanSeats(seats, selectedIds = [], unavailableIds = []) {
  const selected = new Set(Array.from(selectedIds, String));
  const unavailable = new Set(Array.from(unavailableIds, String));
  const rows = new Map();
  const idOf = seat => String(seat.id ?? seat._id);
  for (const seat of seats) {
    const row = String(seat.rowLabel);
    if (!rows.has(row)) rows.set(row, []);
    rows.get(row).push(seat);
  }
  const isFree = seat => seat && !selected.has(idOf(seat)) && !unavailable.has(idOf(seat)) &&
    (!seat.status || seat.status === "AVAILABLE");
  const orphans = [];
  for (const row of rows.values()) {
    row.sort((a, b) => a.columnNumber - b.columnNumber);
    for (let i = 0; i < row.length; i++) {
      const seat = row[i];
      if (!isFree(seat)) continue;
      const left = i > 0 && row[i - 1].columnNumber === seat.columnNumber - 1 ? row[i - 1] : null;
      const right = i + 1 < row.length && row[i + 1].columnNumber === seat.columnNumber + 1 ? row[i + 1] : null;
      if (!isFree(left) && !isFree(right) &&
          ((left && selected.has(idOf(left))) || (right && selected.has(idOf(right))))) {
        orphans.push(String(seat.rowLabel) + seat.columnNumber);
      }
    }
  }
  return orphans;
}
