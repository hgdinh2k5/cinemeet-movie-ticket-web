import test from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import { MongoMemoryReplSet } from 'mongodb-memory-server';
import Customer from '../src/models/Customer.js';
import ProfileCard from '../src/models/ProfileCard.js';
import Location from '../src/models/Location.js';
import Cinema from '../src/models/Cinema.js';
import '../src/models/Genre.js';
import '../src/models/Movie.js';
import * as cineMeet from '../src/services/cineMeet.service.js';
import { updateCustomerProfile } from '../src/services/customer.service.js';
import { searchAddress } from '../src/services/geocodingProvider.js';

test('Profile geocoding confirmation, privacy, invalidation and provider failures', async (t) => {
  const replica = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
  await mongoose.connect(replica.getUri(), { dbName: 'cinemeet_profile_map_test' });
  const oldFetch = globalThis.fetch;
  const oldEnv = { ...process.env };
  Object.assign(process.env, { JWT_SECRET: 'isolated-map-test', GEOCODING_PROVIDER: 'mapbox',
    GEOCODING_API_KEY: 'test-only-key', MAPBOX_PERMANENT_GEOCODING: 'true' });
  t.after(async () => {
    globalThis.fetch = oldFetch;
    for (const key of ['JWT_SECRET', 'GEOCODING_PROVIDER', 'GEOCODING_API_KEY', 'MAPBOX_PERMANENT_GEOCODING']) {
      if (oldEnv[key] === undefined) delete process.env[key]; else process.env[key] = oldEnv[key];
    }
    await mongoose.disconnect(); await replica.stop();
  });
  const [me, near, far] = await Customer.create(['me', 'near', 'far'].map((name) => ({
    email: `${name}@test.local`, passwordHash: 'test', role: 'CUSTOMER', fullName: name,
  })));
  await ProfileCard.create([me, near, far].map((person) => ({ ownerCustomer: person._id,
    cineMeetEnabled: true, isVisibleToCustomer: true, age: 24 })));
  const address = { address: '12 Nguyễn Huệ', ward: 'Bến Nghé', district: 'Quận 1', city: 'TP.HCM', country: 'Vietnam' };
  let calls = 0;
  let coordinates = [106.67, 11.02];
  globalThis.fetch = async (url) => {
    calls++;
    assert.equal(url.searchParams.get('permanent'), 'true');
    return { ok: true, json: async () => ({ features: [{ id: 'test-place',
      geometry: { coordinates }, properties: { mapbox_id: 'test-place', feature_type: 'address',
        full_address: '12 Nguyễn Huệ, Quận 1, TP.HCM' } }] }) };
  };
  const confirm = async (person, input = address) => {
    const response = await searchAddress(person.email, input);
    await updateCustomerProfile(person.email, { currentLocation: { ...input,
      resolutionToken: response.candidates[0].resolutionToken } });
    return response;
  };
  const resolution = await confirm(me);
  coordinates = [106.675, 11.025]; await confirm(near);
  coordinates = [106.67, 11.14]; await confirm(far);
  const results = await cineMeet.discover(me.email);
  assert.deepEqual(results.map((item) => item.customerId), [near._id.toString()]);
  for (const field of ['latitude', 'longitude', 'point', 'address', 'sessionId', 'placeId']) assert.equal(field in results[0], false);
  assert.equal(calls, 3);
  await updateCustomerProfile(me.email, { profileCard: { bio: 'New bio' } });
  assert.equal(calls, 3);
  assert.equal((await cineMeet.discover(me.email)).length, 1);
  await assert.rejects(updateCustomerProfile(near.email, { currentLocation: { ...address,
    resolutionToken: resolution.candidates[0].resolutionToken } }), /không khớp/);
  await assert.rejects(updateCustomerProfile(me.email, { currentLocation: { ...address,
    address: 'Other', resolutionToken: resolution.candidates[0].resolutionToken } }), /không khớp/);
  const ownLocation = (await Customer.findById(me._id)).currentLocation;
  const cinema = await Cinema.create({ name: 'Shared', city: 'TP.HCM', address: 'Cinema', location: ownLocation });
  await updateCustomerProfile(me.email, { currentLocation: { ...address, address: 'New street',
    latitude: 11.02, longitude: 106.67, geocodeStatus: 'VERIFIED' } });
  assert.equal((await Location.findById(cinema.location)).geocodeStatus, 'VERIFIED');
  await assert.rejects(cineMeet.discover(me.email), /PROFILE_LOCATION_UNVERIFIED/);
  await assert.rejects(searchAddress(me.email, { city: 'TP.HCM' }), /Bổ sung/);
  globalThis.fetch = async () => { throw new Error('timeout'); };
  await assert.rejects(searchAddress(me.email, address), /Bản đồ đang bận/);
  globalThis.fetch = async () => ({ ok: true, json: async () => ({ features: [
    { geometry: { coordinates: [0, 0] }, properties: { feature_type: 'country' } },
  ] }) });
  await assert.rejects(searchAddress(me.email, address), /Không xác định/);
});
