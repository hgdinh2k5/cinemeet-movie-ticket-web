import Room from '../../models/Room.js';
import Seat from '../../models/Seat.js';
import { RoomStatus, RoomType, SeatStatus, SeatType } from '../../constants/enums.js';

export class DefaultRoomFactory {
  createRoom(request, cinemaId) {
    const roomType = this.resolveRoomType(request.roomType);
    const room = new Room({
      name: request.name,
      roomCode: request.roomCode,
      seatCount: request.seatCount,
      roomType,
      status: request.status || RoomStatus.ACTIVE,
      cinema: cinemaId,
    });

    const seats = this.createSeats(room._id, request.seatCount, roomType);
    return { room, seats };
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