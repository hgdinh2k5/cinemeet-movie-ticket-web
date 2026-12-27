// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import ReportModal from "./ReportModal";

vi.mock("../../../services/cinemeetService", () => ({ createCineMeetReport: vi.fn() }));

afterEach(() => {
  cleanup();
  document.body.innerHTML = "";
});

describe("CineMeet report dialog", () => {
  it("focuses the reason, closes with Escape, and restores trigger focus", async () => {
    const trigger = document.createElement("button");
    trigger.textContent = "Báo cáo";
    document.body.append(trigger);
    trigger.focus();
    const onClose = vi.fn();
    const view = render(<ReportModal target={{ type: "USER", userId: "64b000000000000000000001" }} onClose={onClose} />);
    expect(screen.getByRole("dialog").getAttribute("aria-modal")).toBe("true");
    expect(document.activeElement).toBe(screen.getByTestId("cinemeet-report-reason"));
    await userEvent.keyboard("{Escape}");
    expect(onClose).toHaveBeenCalledOnce();
    view.unmount();
    expect(document.activeElement).toBe(trigger);
  });
});
