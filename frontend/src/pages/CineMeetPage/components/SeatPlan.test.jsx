// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import SeatPlan from './SeatPlan';

const seats = [1, 2, 3, 4].map(columnNumber => ({ id: String(columnNumber), label: `A${columnNumber}`,
  rowLabel: 'A', columnNumber, available: true, seatType: 'STANDARD' }));
const makeGroup = (me = {}, companion = {}) => ({ id: 'group', status: 'PROCESSING', members: [
  { customerId: 'me', displayName: 'Tôi', status: 'UNPAID', amount: 120000, ...me },
  { customerId: 'peer', displayName: 'Bạn cùng xem', status: 'UNPAID', amount: 120000, ...companion },
] });
const show = (group, overrides = {}) => {
  const props = { group, seats, currentUserId: 'me', onPay: vi.fn(), onSelect: vi.fn(), ...overrides };
  render(<SeatPlan {...props} />); return props;
};
afterEach(cleanup);

it('allows payment for my selected seat before the companion chooses', async () => {
  const { onPay } = show(makeGroup({ seatId: '1', seatLabel: 'A1' }));
  const button = screen.getByTestId('cinemeet-group-pay');
  expect(button.disabled).toBe(false); await userEvent.click(button); expect(onPay).toHaveBeenCalledOnce();
});

it('resumes my pending payment and locks only my seat changes', () => {
  show(makeGroup({ seatId: '1', seatLabel: 'A1', paymentPending: true }));
  expect(screen.getByTestId('cinemeet-group-pay').textContent).toContain('Tiếp tục thanh toán');
  expect(screen.getByTestId('cinemeet-seat-2').disabled).toBe(true);
});

it('lets me select an adjacent seat while the companion is paying', async () => {
  const { onSelect } = show(makeGroup({}, { seatId: '1', seatLabel: 'A1', paymentPending: true }));
  expect(screen.getByTestId('cinemeet-seat-2').disabled).toBe(false);
  expect(screen.getByTestId('cinemeet-seat-4').disabled).toBe(true);
  await userEvent.click(screen.getByTestId('cinemeet-seat-2')); expect(onSelect).toHaveBeenCalledWith('2');
});

it('does not allow payment after my hold has expired', () => {
  show(makeGroup({ seatId: '1', seatLabel: 'A1', seatHoldExpiresAt: new Date(Date.now() - 1000).toISOString() }));
  expect(screen.getByTestId('cinemeet-group-pay').disabled).toBe(true);
  expect(screen.getByText('Chọn ghế của bạn trước khi thanh toán.')).toBeTruthy();
});

it('does not allow paying or changing an already paid ticket', () => {
  show(makeGroup({ seatId: '1', seatLabel: 'A1', status: 'PAID' }));
  expect(screen.getByTestId('cinemeet-group-pay').disabled).toBe(true);
  expect(screen.getByTestId('cinemeet-seat-2').disabled).toBe(true);
});
