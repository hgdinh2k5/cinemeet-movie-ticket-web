import 'dotenv/config';
import mongoose from 'mongoose';
import MovieDate from '../src/models/MovieDate.js';
import Ticket from '../src/models/Ticket.js';

if (!process.env.MONGODB_URI) {
  console.error('MONGODB_URI is required for the read-only index preflight');
  process.exitCode = 1;
} else {
  try {
    await mongoose.connect(process.env.MONGODB_URI, { autoIndex: false });
    const [proposedDates, activeTickets] = await Promise.all([
      MovieDate.aggregate([
        { $match: { status: 'PROPOSED' } },
        { $group: { _id: '$match', count: { $sum: 1 } } },
        { $match: { count: { $gt: 1 } } },
        { $count: 'total' },
      ]),
      Ticket.aggregate([
        { $match: { status: { $in: ['PENDING', 'CONFIRMED', 'ISSUED', 'USED'] } } },
        { $group: { _id: { showtime: '$showtime', seat: '$seat' }, count: { $sum: 1 } } },
        { $match: { count: { $gt: 1 } } },
        { $count: 'total' },
      ]),
    ]);
    const dateConflicts = proposedDates[0]?.total || 0;
    const ticketConflicts = activeTickets[0]?.total || 0;
    console.log(`Duplicate PROPOSED invitation groups: ${dateConflicts}`);
    console.log(`Duplicate active ticket seat groups: ${ticketConflicts}`);
    if (dateConflicts || ticketConflicts) process.exitCode = 1;
  } catch (error) {
    console.error(`Preflight failed: ${error.message}`);
    process.exitCode = 1;
  } finally {
    await mongoose.disconnect();
  }
}
