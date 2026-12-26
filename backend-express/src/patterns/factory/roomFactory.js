import Room from '../../models/Room.js';
import Seat from '../../models/Seat.js';
import { RoomStatus, RoomType, SeatStatus, SeatType } from '../../constants/enums.js';

export const LAYOUT_PRESETS = {
  STANDARD_8X10: {
    rows: 8,
    cols: 10,
    aisleCols: [5],
    defaultRoomType: RoomType.STANDARD_2D,
    getSeatType: (rowIndex) => {
      if (rowIndex === 7) return SeatType.COUPLE;
      if (rowIndex === 6) return SeatType.VIP;
      return SeatType.STANDARD;
    },
  },
  VIP_10X12: {
    rows: 10,
    cols: 12,
    aisleCols: [3, 10],
    defaultRoomType: RoomType.PREMIUM_3D,
    getSeatType: (rowIndex) => {
      if (rowIndex === 9) return SeatType.COUPLE;
      if (rowIndex >= 3 && rowIndex <= 8) return SeatType.VIP;
      return SeatType.STANDARD;
    },
  },
  IMAX_12X14: {
    rows: 12,
    cols: 14,
    aisleCols: [4, 11],
    defaultRoomType: RoomType.IMAX,
    getSeatType: (rowIndex) => {
      if (rowIndex >= 10) return SeatType.COUPLE;
      if (rowIndex >= 3 && rowIndex <= 9) return SeatType.VIP;
      return SeatType.STANDARD;
    },
  },
};

export class DefaultRoomFactory {
  generateLayout(roomId, layoutPreset = 'STANDARD_8X10') {
    const presetKey = LAYOUT_PRESETS[layoutPreset] ? layoutPreset : 'STANDARD_8X10';
    const preset = LAYOUT_PRESETS[presetKey];
    const layoutSeats = [];
    const seatDocs = [];

    for (let rowIndex = 0; rowIndex < preset.rows; rowIndex++) {
      const row = this.toRowLabel(rowIndex);
      for (let col = 1; col <= preset.cols; col++) {
        const isAisle = preset.aisleCols.includes(col) && rowIndex < preset.rows - 1;
        const type = isAisle ? 'AISLE' : preset.getSeatType(rowIndex);
        const seatCode = isAisle ? '' : `${row}${col}`;

        layoutSeats.push({ seatCode, row, col, type });

        if (!isAisle) {
          seatDocs.push(
            new Seat({
              room: roomId,
              rowLabel: row,
              columnNumber: col,
              seatType: type,
              status: SeatStatus.AVAILABLE,
            })
          );
        }
      }
    }

    return {
      layoutPreset: presetKey,
      layoutSeats,
      seatDocs,
      seatCount: seatDocs.length,
      defaultRoomType: preset.defaultRoomType,
    };
  }

  createRoom(request, cinemaId) {
    const presetKey = LAYOUT_PRESETS[request.layoutPreset] ? request.layoutPreset : 'STANDARD_8X10';
    const room = new Room({
      name: request.name,
      roomCode: request.roomCode,
      layoutPreset: presetKey,
      seatCount: 0,
      roomType: request.roomType || LAYOUT_PRESETS[presetKey].defaultRoomType,
      status: request.status || RoomStatus.ACTIVE,
      cinema: cinemaId,
    });

    const generated = this.generateLayout(room._id, presetKey);
    room.seats = generated.layoutSeats;
    room.seatCount = generated.seatCount;
    return { room, seats: generated.seatDocs };
  }

  createSeats(roomId, seatCount, roomType) {
    const resolvedType = this.resolveRoomType(roomType);
    const columnsPerRow = this.getColumnsPerRow(resolvedType);
    const totalRows = Math.ceil(seatCount / columnsPerRow);
    const seats = [];

    for (let index = 0; index < seatCount; index++) {
      const rowIndex = Math.floor(index / columnsPerRow);
      const columnNumber = (index % columnsPerRow) + 1;

      seats.push(
        new Seat({
          room: roomId,
          rowLabel: this.toRowLabel(rowIndex),
          columnNumber,
          seatType: this.resolveSeatType(
            resolvedType,
            rowIndex,
            columnNumber,
            columnsPerRow,
            totalRows
          ),
          status: SeatStatus.AVAILABLE,
        })
      );
    }

    return seats;
  }

  resolveRoomType(roomType) {
    return roomType || RoomType.STANDARD_2D;
  }

  getColumnsPerRow(roomType) {
    switch (roomType) {
      case RoomType.IMAX:
        return 12;
      case RoomType.COUPLE_ROOM:
        return 8;
      default:
        return 10;
    }
  }

  resolveSeatType(roomType, rowIndex, columnNumber, columnsPerRow, totalRows) {
    if (roomType === RoomType.COUPLE_ROOM) {
      return SeatType.COUPLE;
    }

    if (roomType === RoomType.IMAX) {
      const middleRows =
        rowIndex >= Math.max(1, Math.floor(totalRows / 3)) &&
        rowIndex <= Math.max(1, Math.floor((totalRows * 2) / 3));
      const centerColumns = columnNumber > 2 && columnNumber <= columnsPerRow - 2;
      return middleRows && centerColumns ? SeatType.VIP : SeatType.STANDARD;
    }

    if (roomType === RoomType.PREMIUM_3D) {
      const firstVipRow = Math.max(1, Math.floor(totalRows / 2) - 1);
      const lastVipRow = Math.min(totalRows - 1, firstVipRow + 1);
      return rowIndex >= firstVipRow && rowIndex <= lastVipRow
        ? SeatType.VIP
        : SeatType.STANDARD;
    }

    return SeatType.STANDARD;
  }

  toRowLabel(rowIndex) {
    let label = '';
    let current = rowIndex;
    do {
      label = String.fromCharCode(65 + (current % 26)) + label;
      current = Math.floor(current / 26) - 1;
    } while (current >= 0);
    return label;
  }
}

export const roomFactory = new DefaultRoomFactory();