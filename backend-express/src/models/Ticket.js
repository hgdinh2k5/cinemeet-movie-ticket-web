import mongoose from 'mongoose';
import { TicketStatus } from '../constants/enums.js';

const ticketSchema = new mongoose.Schema(
  {
    ticketCode: {
      type: String,
      unique: true,
      sparse: true,
    },
    confirmationCode: {
      type: String,
    },
    qrCode: {
      type: String,
    },
    issuedAt: {
      type: Date,
    },
    status: {
      type: String,
      enum: Object.values(TicketStatus),
      default: TicketStatus.PENDING,
    },
    booking: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Booking',
    },
    customer: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
    },
    showtime: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Showtime',
    },
    seat: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Seat',
    },
    checkedByStaff: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
    },
  },
  {
    toJSON: {
      virtuals: true,
      transform: (_, ret) => {
        ret.id = ret._id.toString();
        delete ret.__v;
        return ret;
      },
    },
    toObject: { virtuals: true },
  }
);

ticketSchema.index({ showtime: 1, seat: 1 }, {
  unique: true,
  partialFilterExpression: { status: { $in: [
    TicketStatus.PENDING, TicketStatus.CONFIRMED, TicketStatus.ISSUED, TicketStatus.USED,
  ] } },
  name: 'one_active_ticket_per_showtime_seat',
});

const Ticket = mongoose.model('Ticket', ticketSchema);
export default Ticket;
