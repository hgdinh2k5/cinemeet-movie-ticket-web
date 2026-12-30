import test from 'node:test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import mongoose from 'mongoose';
import { MongoMemoryReplSet } from 'mongodb-memory-server';
import Customer from '../src/models/Customer.js';
import Location from '../src/models/Location.js';

const execFileAsync = promisify(execFile);

test('CineMeet demo seed adds five users and stays idempotent', async (t) => {
  const replica = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
  t.after(async () => {
    await mongoose.disconnect();
    await replica.stop();
  });
  const env = { ...process.env, MONGODB_URI: replica.getUri('cinemeet_seed_test'),
    CINEMEET_DEMO_PASSWORD: 'DemoPassword123' };
  const runSeed = (latitude) => execFileAsync(process.execPath, [
    'scripts/seed-cinemeet-demo.js', '--latitude', String(latitude),
    '--longitude', '106.7719',
  ], { cwd: process.cwd(), env });

  const first = await runSeed(10.8506);
  assert.match(first.stdout, /Đã thêm 5 tài khoản; tổng tài khoản demo: 5/);
  assert.match(first.stdout, /Discover demo: 4 hồ sơ gợi ý, không yêu cầu vị trí/);
  await mongoose.connect(env.MONGODB_URI);
  assert.equal(await Customer.countDocuments({ email: /^cinemeet\.demo\./ }), 5);
  assert.equal(await Location.countDocuments(), 0);
  assert.equal((await Customer.distinct('fullName')).length, 5);
  assert.ok(await Customer.exists({ email: 'cinemeet.demo.05@example.test' }));
  const viewer = await Customer.findOne({ email: 'cinemeet.demo.01@example.test' });
  assert.equal(viewer.currentLocation, undefined);
  await mongoose.disconnect();

  const second = await runSeed(10.9);
  assert.match(second.stdout, /Đã thêm 0 tài khoản; tổng tài khoản demo: 5/);
  assert.match(second.stdout, /Discover demo: 4 hồ sơ gợi ý, không yêu cầu vị trí/);
  await mongoose.connect(env.MONGODB_URI);
  assert.equal(await Customer.countDocuments({ email: /^cinemeet\.demo\./ }), 5);
  assert.equal(await Location.countDocuments(), 0);
  const current = await Customer.findById(viewer._id);
  assert.equal(current.currentLocation, undefined);
});
