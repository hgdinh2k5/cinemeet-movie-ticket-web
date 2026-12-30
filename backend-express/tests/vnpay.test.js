import test from 'node:test';
import assert from 'node:assert/strict';
import { createPaymentUrl, verifyPayment } from '../src/services/vnpay.service.js';

test('VNPay signature accepts the generated URL and rejects tampered amount', () => {
  const previous = process.env.VNPAY_HASH_SECRET;
  process.env.VNPAY_HASH_SECRET = 'test-only-secret';
  try {
    const url = createPaymentUrl({ headers: {}, socket: { remoteAddress: '127.0.0.1' } },
      120000, 'CineMeet test', 'CM_test', 'http://localhost/return');
    const params = Object.fromEntries(new URL(url).searchParams);
    assert.equal(verifyPayment(params), true);
    assert.equal(verifyPayment({ ...params, vnp_Amount: '1' }), false);
    assert.equal(verifyPayment({ ...params, vnp_SecureHash: '' }), false);
  } finally {
    if (previous === undefined) delete process.env.VNPAY_HASH_SECRET;
    else process.env.VNPAY_HASH_SECRET = previous;
  }
});
