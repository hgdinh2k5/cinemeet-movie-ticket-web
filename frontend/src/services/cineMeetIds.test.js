import { describe, expect, it } from "vitest";
import { normalizeId, sameId } from "./cineMeetIds";
import { buildSeatRows, findAdjacentSeatIds } from "./cineMeetSeats";

describe("CineMeet ObjectId handling", () => {
  const a = "64b000000000000000000001";
  const b = "64b000000000000000000002";

  it("preserves IDs as strings and compares only nonempty IDs", () => {
    expect(normalizeId(a)).toBe(a);
    expect(sameId(a, a)).toBe(true);
    expect(sameId(a, b)).toBe(false);
    expect(sameId(undefined, null)).toBe(false);
  });

  it("recommends the adjacent available seat without converting its ID", () => {
    const seats = [
      { id: a, label: "A1", available: false },
      { id: b, label: "A2", available: true },
      { id: "64b000000000000000000003", label: "B1", available: true },
    ];
    expect(buildSeatRows(seats).map((row) => row.rowLabel)).toEqual(["A", "B"]);
    expect([...findAdjacentSeatIds(seats[0], seats, [{ seatId: a }])]).toEqual([b]);
    expect([...findAdjacentSeatIds(seats[0], seats, [{ seatId: b }])]).toEqual([]);
  });
});
