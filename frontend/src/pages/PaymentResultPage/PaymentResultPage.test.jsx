// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { BrowserRouter } from "react-router-dom";
import { getCineMeetPaymentStatus } from "../../services/cinemeetService";
import PaymentResultPage from "./PaymentResultPage";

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
