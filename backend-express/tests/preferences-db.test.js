import test from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import Customer from '../src/models/Customer.js';
import ProfileCard from '../src/models/ProfileCard.js';
import Genre from '../src/models/Genre.js';
import Movie from '../src/models/Movie.js';
import Showtime from '../src/models/Showtime.js';
import Booking from '../src/models/Booking.js';
import { getPreferences, savePreferences, skipSurvey, recordInteraction } from '../src/services/preference.service.js';
import { getRecommendations } from '../src/services/recommendation.service.js';

test('onboarding, manual preferences and recommendations with booking history', async t => {
  const server = await MongoMemoryServer.create();
  t.after(async () => { await mongoose.disconnect(); await server.stop(); });
  await mongoose.connect(server.getUri());
  const genre = await Genre.create({ name: 'Hành động' });
  const other = await Genre.create({ name: 'Hài' });
  const customer = await Customer.create({ email: 'test@example.test', passwordHash: 'test', role: 'CUSTOMER', preferenceSurveyStatus: 'PENDING' });
  const profile = await ProfileCard.create({ ownerCustomer: customer._id });
  customer.profileCard = profile._id;
  await customer.save();
  assert.equal((await getPreferences(customer.email)).status, 'PENDING');
  assert.equal((await skipSurvey(customer.email)).status, 'SKIPPED');
  const saved = await savePreferences(customer.email, { genreIds: [String(genre._id)] });
  assert.equal(saved.status, 'COMPLETED');
  const [first, second] = await Movie.create([
    { title: 'A', status: 'NOW_SHOWING', genres: [genre._id] },
    { title: 'B', status: 'NOW_SHOWING', genres: [other._id] }
  ]);
  const ids = () => new mongoose.Types.ObjectId();
  const shows = await Showtime.create([first, second].map(movie => ({
    movie: movie._id, cinema: ids(), room: ids(), basePrice: 100,
    startTime: new Date(Date.now() + 86400000), endTime: new Date(Date.now() + 93600000)
  })));
  await Booking.create({ customer: customer._id, showtime: shows[1]._id, status: 'CONFIRMED' });
  await recordInteraction(customer.email, String(second._id), 'DETAIL');
  assert.deepEqual((await getPreferences(customer.email)).genreIds, [String(genre._id)]);
  const ranked = await getRecommendations(customer.email);
  assert.equal(ranked[0].id, String(first._id));
  assert.equal(ranked.length, 2);
  assert.equal((await getRecommendations()).length, 2);
});
