import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import { MongoMemoryReplSet } from 'mongodb-memory-server';
import Customer from '../src/models/Customer.js';
import ProfileCard from '../src/models/ProfileCard.js';
import Location from '../src/models/Location.js';
import Genre from '../src/models/Genre.js';
import Cinema from '../src/models/Cinema.js';
import Swipe from '../src/models/Swipe.js';
import CineMeetReport from '../src/models/CineMeetReport.js';
import * as cineMeet from '../src/services/cineMeet.service.js';
import * as customerService from '../src/services/customer.service.js';
import app from '../src/app.js';

test('Discover compares Profile locations and keeps address-only matches honest', async (t) => {
  const replica = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
  await mongoose.connect(replica.getUri(), { dbName: 'cinemeet_profile_location_test' });
  const oldSecret = process.env.JWT_SECRET;
  process.env.JWT_SECRET = 'cinemeet-profile-location-test-secret';
  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  t.after(async () => {
    await new Promise((resolve) => server.close(resolve));
    await mongoose.disconnect();
    await replica.stop();
    if (oldSecret === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = oldSecret;
  });

  const people = await Customer.create([
    { email: 'profile-me@test.local', passwordHash: 'test', role: 'CUSTOMER', fullName: 'Me' },
    { email: 'profile-near@test.local', passwordHash: 'test', role: 'CUSTOMER', fullName: 'Near' },
    { email: 'profile-far@test.local', passwordHash: 'test', role: 'CUSTOMER', fullName: 'Far' },
    { email: 'profile-area@test.local', passwordHash: 'test', role: 'CUSTOMER', fullName: 'Same district' },
    { email: 'profile-missing@test.local', passwordHash: 'test', role: 'CUSTOMER', fullName: 'Missing' },
  ]);
  const [me, near, far, areaOnly, missing] = people;
  const genre = await Genre.create({ name: 'Hành Động' });
  const [myAddress, nearbyAddress, farAddress, areaAddress, cinemaAddress] = await Location.create([
    { address: 'Địa chỉ của tôi', district: 'Thủ Đức', city: 'TP.HCM',
      country: 'Vietnam', latitude: 11.02, longitude: 106.67 },
    { address: 'Địa chỉ gần', district: 'Thủ Đức', city: 'TP.HCM',
      country: 'Vietnam', latitude: 11.025, longitude: 106.675 },
    { address: 'Địa chỉ xa', district: 'Quận 1', city: 'TP.HCM',
      country: 'Vietnam', latitude: 11.14, longitude: 106.67 },
    { address: 'Chỉ có địa chỉ', district: 'Thủ Đức', city: 'TP.HCM', country: 'Vietnam' },
    { address: 'Rạp thử nghiệm', district: 'Thủ Đức', city: 'TP.HCM',
      latitude: 11.02, longitude: 106.67 },
  ]);
  const cinema = await Cinema.create({ name: 'Rạp thử nghiệm', city: 'TP.HCM',
    address: 'Rạp thử nghiệm', location: cinemaAddress._id });
  const profiles = await ProfileCard.create(people.map((person) => ({ ownerCustomer: person._id,
    cineMeetEnabled: true, isVisibleToCustomer: true, age: 24, favoriteGenres: [genre._id] })));
  await Promise.all(people.map((person, index) => Customer.updateOne({ _id: person._id }, {
    $set: { profileCard: profiles[index]._id, favoriteGenres: [genre._id],
      ...(index < 4 ? { currentLocation: [myAddress, nearbyAddress, farAddress, areaAddress][index]._id } : {}) },
  })));

  const token = jwt.sign({ sub: me.email, role: 'CUSTOMER' }, process.env.JWT_SECRET);
  const response = await fetch(`http://127.0.0.1:${server.address().port}/api/cinemeet/discover`,
    { headers: { Authorization: `Bearer ${token}` } });
  assert.equal(response.status, 200);
  const apiProfiles = await response.json();
  assert.deepEqual(new Set(apiProfiles.map((profile) => profile.customerId)),
    new Set([near._id.toString(), areaOnly._id.toString()]));
  const areaProfile = apiProfiles.find((profile) => profile.customerId === areaOnly._id.toString());
  assert.equal(areaProfile.distanceKm, null);
  assert.equal(areaProfile.distanceLabel, 'Cùng quận/huyện');
  for (const profile of apiProfiles) {
    for (const privateField of ['latitude', 'longitude', 'point', 'address', 'sessionId']) {
      assert.equal(privateField in profile, false);
    }
  }
  await Location.updateOne({ _id: farAddress._id }, { $set: { district: 'Thủ Đức' } });
  assert.equal((await cineMeet.discover(me.email)).some((profile) =>
    profile.customerId === far._id.toString()), false);
  await Location.updateOne({ _id: farAddress._id }, { $set: { district: 'Quận 1' } });

  await ProfileCard.updateOne({ ownerCustomer: near._id }, { $set: { isVisibleToCustomer: false } });
  assert.deepEqual((await cineMeet.discover(me.email)).map((profile) => profile.customerId),
    [areaOnly._id.toString()]);
  await ProfileCard.updateOne({ ownerCustomer: near._id },
    { $set: { isVisibleToCustomer: true, age: 17 } });
  assert.deepEqual((await cineMeet.discover(me.email)).map((profile) => profile.customerId),
    [areaOnly._id.toString()]);
  await ProfileCard.updateOne({ ownerCustomer: near._id }, { $set: { age: 24 } });
  await CineMeetReport.create({ reporter: near._id, reportedUser: me._id,
    targetType: 'USER', reason: 'SPAM' });
  assert.deepEqual((await cineMeet.discover(me.email)).map((profile) => profile.customerId),
    [areaOnly._id.toString()]);
  await CineMeetReport.deleteMany({});
  await Swipe.create({ swiper: me._id, target: near._id, direction: 'RIGHT' });
  assert.deepEqual((await cineMeet.discover(me.email)).map((profile) => profile.customerId),
    [areaOnly._id.toString()]);
  await Swipe.deleteMany({});

  await customerService.updateCustomerProfile(me.email, { currentLocation: {
    address: 'Địa chỉ mới', district: 'Thủ Đức', city: 'TP.HCM', country: 'Vietnam',
  } });
  const updatedAddress = await Location.findById(myAddress._id);
  assert.equal(updatedAddress.latitude, 0);
  assert.equal(updatedAddress.longitude, 0);
  const afterEdit = await cineMeet.discover(me.email);
  assert.equal(afterEdit.length, 2);
  assert.ok(afterEdit.every((profile) => profile.distanceLabel === 'Cùng quận/huyện'));
  assert.equal((await Cinema.findById(cinema._id)).location.toString(), cinemaAddress._id.toString());
  assert.equal((await Location.findById(cinemaAddress._id)).address, 'Rạp thử nghiệm');
  const sharedCinema = await Cinema.create({ name: 'Rạp chung vị trí cũ', city: 'TP.HCM',
    address: 'Địa chỉ mới', location: myAddress._id });
  await customerService.updateCustomerProfile(me.email, { currentLocation: {
    address: 'Địa chỉ riêng', district: 'Thủ Đức', city: 'TP.HCM', country: 'Vietnam',
  } });
  assert.notEqual((await Customer.findById(me._id)).currentLocation.toString(), myAddress._id.toString());
  assert.equal((await Location.findById(sharedCinema.location)).address, 'Địa chỉ mới');

  await Customer.updateOne({ _id: me._id }, { $unset: { currentLocation: '' } });
  await assert.rejects(cineMeet.discover(me.email), /cập nhật.*Profile/);
  assert.deepEqual(await cineMeet.discover(missing.email).catch((error) => error.statusCode), 409);
});
