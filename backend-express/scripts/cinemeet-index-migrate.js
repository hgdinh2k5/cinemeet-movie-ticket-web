import 'dotenv/config';
import mongoose from 'mongoose';
import MovieDate from '../src/models/MovieDate.js';
import Ticket from '../src/models/Ticket.js';
import Match from '../src/models/Match.js';
import CineMeetSeatLock from '../src/models/CineMeetSeatLock.js';
import CineMeetPaymentAttempt from '../src/models/CineMeetPaymentAttempt.js';
import CineMeetLocation from '../src/models/CineMeetLocation.js';
import CineMeetLocationConsent from '../src/models/CineMeetLocationConsent.js';

if (!process.env.MONGODB_URI || !process.argv.includes('--apply')) {
  console.error('Set MONGODB_URI and pass --apply to create CineMeet indexes');
  process.exitCode = 1;
} else {
  try {
    await mongoose.connect(process.env.MONGODB_URI, { autoIndex: false });
    const [proposedDates, activeTickets] = await Promise.all([
      MovieDate.aggregate([
        { $match: { status: 'PROPOSED' } },
        { $group: { _id: '$match', count: { $sum: 1 } } },
        { $match: { count: { $gt: 1 } } },
        { $limit: 1 },
      ]),
      Ticket.aggregate([
        { $match: { status: { $in: ['PENDING', 'CONFIRMED', 'ISSUED', 'USED'] } } },
        { $group: { _id: { showtime: '$showtime', seat: '$seat' }, count: { $sum: 1 } } },
        { $match: { count: { $gt: 1 } } },
        { $limit: 1 },
      ]),
    ]);
    if (proposedDates.length || activeTickets.length) {
      throw new Error('Resolve duplicate proposed invitations or active tickets before migration');
    }
    for (const model of [MovieDate, Ticket, Match, CineMeetSeatLock,
      CineMeetPaymentAttempt, CineMeetLocation, CineMeetLocationConsent]) {
      await model.createIndexes();
      console.log(`Indexes ready: ${model.collection.name}`);
    }
  } catch (error) {
    console.error(`Index migration failed: ${error.message}`);
    process.exitCode = 1;
  } finally {
    await mongoose.disconnect();
  }
}
