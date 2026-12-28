const rowToIndex = (rowLabel = '') => {
  let value = 0;
  for (const ch of String(rowLabel).toUpperCase()) {
    const code = ch.charCodeAt(0);
    if (code >= 65 && code <= 90) {
      value = value * 26 + (code - 64);
    }
  }
  return value;
};

const groupByRow = (seats = []) => {
  const rowMap = new Map();
  for (const seat of seats) {
    const row = String(seat.rowLabel || '').toUpperCase();
    if (!rowMap.has(row)) rowMap.set(row, []);
    rowMap.get(row).push(seat);
  }
  for (const list of rowMap.values()) {
    list.sort((a, b) => a.columnNumber - b.columnNumber);
  }
  return rowMap;
};

const findBestContiguousGroup = (seats, count, preferredType = null) => {
  const rowMap = groupByRow(seats);
  const rowNames = [...rowMap.keys()].sort((a, b) => rowToIndex(a) - rowToIndex(b));
  if (rowNames.length === 0) return null;

  const centerRowIdx = (rowNames.length - 1) / 2;
  let best = null;

  rowNames.forEach((rowName, rIdx) => {
    const rowSeats = rowMap.get(rowName);
    const maxCol = rowSeats[rowSeats.length - 1]?.columnNumber || 1;
    const minCol = rowSeats[0]?.columnNumber || 1;
    const centerCol = (minCol + maxCol) / 2;

    for (let i = 0; i <= rowSeats.length - count; i += 1) {
      const slice = rowSeats.slice(i, i + count);
      // Verify all seats are available AND contiguous
      let ok = true;
      for (let j = 0; j < slice.length; j += 1) {
        if (!slice[j].isAvailable) {
          ok = false;
          break;
        }
        if (j > 0 && slice[j].columnNumber !== slice[j - 1].columnNumber + 1) {
          ok = false;
          break;
        }
      }
      if (!ok) continue;

      const avgCol = slice.reduce((sum, s) => sum + s.columnNumber, 0) / count;
      const rowDist = Math.abs(rIdx - centerRowIdx);
      const colDist = Math.abs(avgCol - centerCol);
      let typePenalty = 0;
      if (preferredType) {
        typePenalty = slice.every((s) => s.seatType === preferredType) ? 0 : 1.5;
      } else if (slice.some((s) => s.seatType === 'COUPLE') && count !== 2) {
        typePenalty = 0.8;
      }

      const distanceScore = rowDist * 1.4 + colDist + typePenalty;
      if (!best || distanceScore < best.distanceScore) {
        best = { seats: slice, distanceScore };
      }
    }
  });

  return best ? best.seats : null;
};

export const pickOrValidateSeats = ({
  inventorySeats = [],
  requestedSeatLabels = [],
  ticketCount = 1,
  preferredSeatType = null,
}) => {
  const safeCount = Math.max(1, Math.min(10, Number(ticketCount) || 1));
  const seatByLabel = new Map(
    inventorySeats.map((s) => [String(s.label).toUpperCase().replace(/\s+/g, ''), s])
  );

  // Mode 1: Customer specified explicit seat labels (e.g. ["C4", "C5"])
  if (Array.isArray(requestedSeatLabels) && requestedSeatLabels.length > 0) {
    const normalizedLabels = requestedSeatLabels.map((l) => String(l).toUpperCase().replace(/\s+/g, ''));
    const valid = [];
    const notFound = [];
    const unavailable = [];

    for (const label of normalizedLabels) {
      const seat = seatByLabel.get(label);
      if (!seat) {
        notFound.push(label);
      } else if (!seat.isAvailable) {
        unavailable.push(label);
      } else {
        valid.push(seat);
      }
    }

    if (notFound.length > 0 || unavailable.length > 0) {
      const suggestion = findBestContiguousGroup(inventorySeats, normalizedLabels.length, preferredSeatType);
      return {
        ok: false,
        reason: unavailable.length > 0 ? 'SEAT_CONFLICT' : 'SEAT_NOT_FOUND',
        notFound,
        unavailable,
        suggestedSeats: suggestion || [],
      };
    }

    return {
      ok: true,
      seats: valid.map((s) => ({
        id: s.id,
        rowLabel: s.rowLabel,
        columnNumber: s.columnNumber,
        label: s.label,
        seatType: s.seatType,
      })),
      isAutoSelectedSeats: false,
    };
  }

  // Mode 2: Auto-pick best contiguous seats closest to center of room
  const contiguous = findBestContiguousGroup(inventorySeats, safeCount, preferredSeatType);
  if (contiguous && contiguous.length === safeCount) {
    return {
      ok: true,
      seats: contiguous.map((s) => ({
        id: s.id,
        rowLabel: s.rowLabel,
        columnNumber: s.columnNumber,
        label: s.label,
        seatType: s.seatType,
      })),
      isAutoSelectedSeats: true,
    };
  }

  // Fallback: pick nearest available seats even if split across rows
  const allAvailable = inventorySeats
    .filter((s) => s.isAvailable)
    .sort((a, b) => {
      const rowDiff = rowToIndex(a.rowLabel) - rowToIndex(b.rowLabel);
      return rowDiff !== 0 ? rowDiff : a.columnNumber - b.columnNumber;
    });

  if (allAvailable.length < safeCount) {
    return {
      ok: false,
      reason: 'NOT_ENOUGH_SEATS',
      availableCount: allAvailable.length,
      requestedCount: safeCount,
    };
  }

  const picked = allAvailable.slice(0, safeCount);
  return {
    ok: true,
    seats: picked.map((s) => ({
      id: s.id,
      rowLabel: s.rowLabel,
      columnNumber: s.columnNumber,
      label: s.label,
      seatType: s.seatType,
    })),
    isAutoSelectedSeats: true,
    isSplitRows: true,
  };
};
