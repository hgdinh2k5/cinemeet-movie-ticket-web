import test from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import { MongoMemoryReplSet } from 'mongodb-memory-server';
import Customer from '../src/models/Customer.js';
import ProfileCard from '../src/models/ProfileCard.js';
import Match from '../src/models/Match.js';
import '../src/models/Genre.js';
import '../src/models/Movie.js';
import * as cineMeet from '../src/services/cineMeet.service.js';
import * as chat from '../src/services/matchChat.service.js';
import { updateCustomerProfile } from '../src/services/customer.service.js';

test('CineMeet works without location, revisits skipped users and respects closed/blocked matches', async t => {
  const replica = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
  t.after(async () => { await mongoose.disconnect(); await replica.stop(); });
  await mongoose.connect(replica.getUri(), { dbName: 'cinemeet_discover_test' });
  const [a, b, c, hidden, disabled] = await Customer.create(['a', 'b', 'c', 'hidden', 'disabled'].map(name => ({
    email: `${name}@test.local`, passwordHash: 'test', role: 'CUSTOMER', fullName: name,
  })));
  await ProfileCard.create([a, b, c, hidden, disabled].map(person => ({ ownerCustomer: person._id,
    cineMeetEnabled: person !== disabled, isVisibleToCustomer: person !== hidden })));
  const ids = async () => (await cineMeet.discover(a.email)).map(p => p.customerId);
  assert.deepEqual(new Set(await ids()), new Set([b.id, c.id]));
  for (const item of await cineMeet.discover(a.email)) {
    for (const field of ['latitude', 'longitude', 'address', 'distanceKm']) assert.equal(field in item, false);
  }
  await cineMeet.swipeLeft(a.email, b.id);
  assert.deepEqual(await ids(), [c.id, b.id]);
  assert.equal((await cineMeet.swipeRight(a.email, b.id)).matched, false);
  assert.deepEqual(await ids(), [c.id]);
  const mutual = await cineMeet.swipeRight(b.email, a.id);
  assert.equal(mutual.matched, true);
  assert.equal((await cineMeet.getMatches(a.email)).length, 1);
  await chat.sendMessage(a.email, mutual.matchId, { content: 'Xin chào' });
  assert.equal((await chat.getMessages(b.email, mutual.matchId))[0].content, 'Xin chào');
  await assert.rejects(chat.sendMessage(c.email, mutual.matchId, { content: 'No' }), /không thuộc/);
  await cineMeet.closeMatch(a.email, mutual.matchId);
  assert.equal((await cineMeet.getMatches(b.email)).length, 0);
  await assert.rejects(chat.sendMessage(b.email, mutual.matchId, { content: 'No' }), /không còn hoạt động/);
  assert.deepEqual(await ids(), [c.id]);
  await cineMeet.swipeRight(a.email, c.id);
  const other = await cineMeet.swipeRight(c.email, a.id);
  await cineMeet.blockMatch(c.email, other.matchId);
  assert.equal((await Match.findById(other.matchId)).status, 'BLOCKED');
  assert.equal((await ids()).length, 0);
  await updateCustomerProfile(a.email, { profileCard: { cineMeetEnabled: false } });
  assert.equal((await ids()).length, 0);
  await updateCustomerProfile(a.email, { profileCard: { cineMeetEnabled: true } });
  assert.equal((await Customer.findById(a._id)).currentLocation, undefined);
});
