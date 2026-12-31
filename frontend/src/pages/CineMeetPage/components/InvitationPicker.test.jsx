// @vitest-environment jsdom
import { useState } from "react";
import { afterEach, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import InvitationPicker from "./InvitationPicker";

const showtimes = [
  { id: "a1", cinemaId: "cinema-a", cinemaName: "Rạp Thủ Đức", movieId: "movie-a", movieTitle: "Phim A", roomName: "Phòng 1", startTime: "2030-01-01T16:00:00Z", basePrice: 120000 },
  { id: "a2", cinemaId: "cinema-a", cinemaName: "Rạp Thủ Đức", movieId: "movie-a", movieTitle: "Phim A", roomName: "Phòng 2", startTime: "2030-01-01T16:30:00Z", basePrice: 150000 },
  { id: "a3", cinemaId: "cinema-a", cinemaName: "Rạp Thủ Đức", movieId: "movie-a", movieTitle: "Phim A", roomName: "Phòng 1", startTime: "2030-01-01T17:30:00Z" },
  { id: "b1", cinemaId: "cinema-a", cinemaName: "Rạp Thủ Đức", movieId: "movie-b", movieTitle: "Phim B", roomName: "Phòng 3", startTime: "2030-01-01T16:00:00Z" },
  { id: "c1", cinemaId: "cinema-b", cinemaName: "Rạp Gò Vấp", movieId: "movie-c", movieTitle: "Phim C", roomName: "Phòng 1", startTime: "2030-01-01T16:00:00Z" },
  { id: "a4", cinemaId: "cinema-b", cinemaName: "Rạp Gò Vấp", movieId: "movie-a", movieTitle: "Phim A", roomName: "Phòng 1", startTime: "2030-01-01T16:00:00Z" },
];
function Picker({ submit = vi.fn(), items = showtimes, loading = false, busy = false }) {
  const [selected, setSelected] = useState("");
  return <InvitationPicker showtimes={items} selectedId={selected} onSelect={setSelected}
    onSubmit={() => submit(selected)} onCancel={() => {}} loading={loading} busy={busy} />;
}
const chooseMovieA = async () => {
  await userEvent.click(screen.getByTestId("cinemeet-cinema-cinema-a"));
  await userEvent.click(screen.getByTestId("cinemeet-movie-movie-a"));
};
afterEach(cleanup);

it("requires cinema, movie and an explicit showtime before sending an invitation", async () => {
  const submit = vi.fn(); render(<Picker submit={submit} />);
  expect(screen.getByRole("heading", { name: "Chọn rạp" })).toBeTruthy();
  expect(screen.queryByTestId("cinemeet-invitation-submit")).toBeNull();
  expect(screen.queryByTestId("cinemeet-movie-movie-a")).toBeNull();
  await userEvent.click(screen.getByTestId("cinemeet-cinema-cinema-a"));
  expect(screen.getAllByTestId("cinemeet-movie-movie-a")).toHaveLength(1);
  expect(screen.queryByTestId("cinemeet-movie-movie-c")).toBeNull();
  await userEvent.click(screen.getByTestId("cinemeet-movie-movie-a"));
  expect(screen.getByTestId("cinemeet-invitation-submit").disabled).toBe(true);
  expect(screen.queryByTestId("cinemeet-showtime-b1")).toBeNull();
  expect(screen.queryByTestId("cinemeet-showtime-a4")).toBeNull();
  await userEvent.click(screen.getByTestId("cinemeet-showtime-a2"));
  await userEvent.click(screen.getByTestId("cinemeet-invitation-submit"));
  expect(submit).toHaveBeenCalledWith("a2");
});

it("clears the movie and showtime when a different cinema is selected", async () => {
  render(<Picker />); await chooseMovieA();
  await userEvent.click(screen.getByTestId("cinemeet-showtime-a1"));
  await userEvent.click(screen.getByRole("button", { name: "Chọn rạp", exact: true }));
  await userEvent.click(screen.getByTestId("cinemeet-cinema-cinema-b"));
  expect(screen.queryByTestId("cinemeet-movie-movie-b")).toBeNull();
  await userEvent.click(screen.getByTestId("cinemeet-movie-movie-a"));
  expect(screen.getByTestId("cinemeet-showtime-a4").getAttribute("aria-checked")).toBe("false");
  expect(screen.getByTestId("cinemeet-invitation-submit").disabled).toBe(true);
});

it("clears the showtime when changing movie at the same cinema", async () => {
  render(<Picker />); await chooseMovieA();
  await userEvent.click(screen.getByTestId("cinemeet-showtime-a1"));
  await userEvent.click(screen.getByRole("button", { name: "Quay lại", exact: true }));
  await userEvent.click(screen.getByTestId("cinemeet-movie-movie-b"));
  expect(screen.queryByTestId("cinemeet-showtime-a1")).toBeNull();
  expect(screen.getByTestId("cinemeet-invitation-submit").disabled).toBe(true);
});

it("groups by Vietnam dates and clears selection when changing day", async () => {
  render(<Picker />); await chooseMovieA();
  expect(screen.getByTestId("cinemeet-showtime-a1").textContent).toContain("23:00");
  expect(screen.queryByTestId("cinemeet-showtime-a3")).toBeNull();
  await userEvent.click(screen.getByTestId("cinemeet-showtime-a1"));
  await userEvent.click(screen.getByRole("button", { name: /02\/01/ }));
  expect(screen.getByTestId("cinemeet-showtime-a3").textContent).toContain("00:30");
  expect(screen.queryByTestId("cinemeet-showtime-a1")).toBeNull();
  expect(screen.getByTestId("cinemeet-invitation-submit").disabled).toBe(true);
});

it("supports accent-insensitive cinema searches", async () => {
  render(<Picker />);
  await userEvent.type(screen.getByRole("textbox", { name: "Tìm rạp" }), "thu duc");
  expect(screen.getByTestId("cinemeet-cinema-cinema-a")).toBeTruthy();
  expect(screen.queryByTestId("cinemeet-cinema-cinema-b")).toBeNull();
});

it("shows empty/loading states and prevents selection while busy", async () => {
  const view = render(<Picker items={[]} loading />);
  expect(screen.getByRole("status").textContent).toBe("Đang tải lịch chiếu…");
  view.rerender(<Picker items={[]} />);
  expect(screen.getByText("Hiện chưa có rạp có lịch chiếu khả dụng.")).toBeTruthy();
  view.rerender(<Picker busy />);
  expect(screen.getByTestId("cinemeet-cinema-cinema-a").disabled).toBe(true);
});
