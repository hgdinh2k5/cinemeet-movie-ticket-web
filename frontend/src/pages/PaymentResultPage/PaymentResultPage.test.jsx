// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { BrowserRouter } from "react-router-dom";
import { getBookingDetail } from "../../services/bookingUserService";
import { getCineMeetPaymentStatus } from "../../services/cinemeetService";
import PaymentResultPage from "./PaymentResultPage";

vi.mock("../../services/bookingUserService", () => ({ getBookingDetail: vi.fn() }));
vi.mock("../../services/cinemeetService", () => ({ getCineMeetPaymentStatus: vi.fn() }));

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  window.history.pushState({}, "", "/");
});

it("waits for authenticated status even when the return URL says success", async () => {
  window.history.pushState({}, "", "/cinemeet/payment/result?status=success&txnRef=TESTREF");
  let resolveStatus;
  getCineMeetPaymentStatus.mockReturnValue(new Promise((resolve) => { resolveStatus = resolve; }));
  render(<BrowserRouter><PaymentResultPage /></BrowserRouter>);
  expect(screen.getByText("Đang xác nhận thanh toán")).toBeTruthy();
  expect(screen.queryByText("Thanh toán thành công!")).toBeNull();
  await waitFor(() => expect(getCineMeetPaymentStatus).toHaveBeenCalledWith("TESTREF"));
  resolveStatus({ data: { status: "PAID" } });
  await waitFor(() => expect(screen.getByText("Thanh toán thành công!")).toBeTruthy());
});

it("does not trust success in an ordinary CineMeet checkout query", async () => {
  window.history.pushState({}, "", "/payment/result?status=success&bookingId=own-ticket&source=cinemeet");
  getBookingDetail.mockResolvedValue({ data: { bookingId: "own-ticket", status: "PENDING", seatLabels: ["A1"] } });
  render(<BrowserRouter><PaymentResultPage /></BrowserRouter>);
  await waitFor(() => expect(getBookingDetail).toHaveBeenCalledWith("own-ticket"));
  expect(screen.queryByText("Thanh toán thành công!")).toBeNull();
});

it("shows a confirmed individual ticket with its seat and price", async () => {
  window.history.pushState({}, "", "/payment/result?bookingId=own-ticket&source=cinemeet");
  getBookingDetail.mockResolvedValue({ data: { bookingId: "own-ticket", status: "CONFIRMED", paymentStatus: "PAID",
    movieTitle: "Phim kiểm tra", cinemaName: "Rạp kiểm tra", seatLabels: ["A1"], totalAmount: 120000 } });
  render(<BrowserRouter><PaymentResultPage /></BrowserRouter>);
  await screen.findByText("Thanh toán thành công!");
  expect(screen.getByText("A1")).toBeTruthy();
  expect(screen.getByText("Phim kiểm tra")).toBeTruthy();
  expect(screen.getByText("120.000")).toBeTruthy();
});

it("shows reconciliation rather than a failed payment for a late received payment", async () => {
  window.history.pushState({}, "", "/payment/result?status=success&bookingId=expired-ticket");
  getBookingDetail.mockResolvedValue({ data: { bookingId: "expired-ticket", status: "EXPIRED", paymentStatus: "RECONCILE" } });
  render(<BrowserRouter><PaymentResultPage /></BrowserRouter>);
  await screen.findByText("Cần hỗ trợ xác nhận giao dịch");
  expect(screen.queryByText("Thanh toán thành công!")).toBeNull();
});

it("shows a recoverable error if the ticket belongs to another customer", async () => {
  window.history.pushState({}, "", "/payment/result?status=success&bookingId=other-ticket");
  getBookingDetail.mockRejectedValue({ response: { status: 403 } });
  render(<BrowserRouter><PaymentResultPage /></BrowserRouter>);
  await screen.findByText("Chưa xác minh được giao dịch");
  expect(screen.queryByText("Thanh toán thành công!")).toBeNull();
});
