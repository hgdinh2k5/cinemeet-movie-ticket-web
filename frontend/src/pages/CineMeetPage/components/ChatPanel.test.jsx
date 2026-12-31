// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { act, cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import * as service from "../../../services/cinemeetService";
import ChatPanel from "./ChatPanel";

const subscriptionHandlers = vi.hoisted(() => new Map());

vi.mock("../../../services/cinemeetService", () => ({
  getMatchMessages: vi.fn(), getMatchInvitations: vi.fn(), getCineMeetGroupForMatch: vi.fn(),
  getGroupSeats: vi.fn(), getCineMeetShowtimes: vi.fn(), createMovieInvitation: vi.fn(),
  cancelMovieInvitation: vi.fn(), selectGroupSeat: vi.fn(), sendMatchMessage: vi.fn(),
  acceptMovieInvitation: vi.fn(), rejectMovieInvitation: vi.fn(),
  resetGroupSeats: vi.fn(), getGroupVNPayUrl: vi.fn(), cancelCineMeetGroup: vi.fn(),
}));
vi.mock("../../../services/cineMeetRealtime", () => ({ cineMeetRealtime: {
  subscribe: vi.fn((destination, handler) => {
    subscriptionHandlers.set(destination, handler);
    return () => subscriptionHandlers.delete(destination);
  }),
  onConnectionChange: vi.fn((listener) => { listener(false); return () => {}; }),
} }));

const userId = "64b000000000000000000001";
const peerId = "64b000000000000000000002";
const matchId = "64b000000000000000000003";
const groupId = "64b000000000000000000004";
const seatId = "64b000000000000000000005";
const match = { matchId, peer: { customerId: peerId, name: "Peer" } };

beforeEach(() => {
  sessionStorage.setItem("user", JSON.stringify({ id: userId }));
  service.getMatchMessages.mockResolvedValue({ data: [] });
  service.getMatchInvitations.mockResolvedValue({ data: [] });
  service.getCineMeetGroupForMatch.mockResolvedValue({ data: null });
  service.getGroupSeats.mockResolvedValue({ data: { availableSeats: [] } });
  service.createMovieInvitation.mockResolvedValue({ data: {} });
  service.cancelMovieInvitation.mockResolvedValue({ data: {} });
  service.selectGroupSeat.mockResolvedValue({ data: null });
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  subscriptionHandlers.clear();
  localStorage.clear();
  sessionStorage.clear();
});

it("sends the selected showtime ObjectId without number conversion", async () => {
  const showtimeId = "64b000000000000000000006";
  const movieId = "64b000000000000000000007";
  const cinemaId = "64b000000000000000000010";
  service.getCineMeetShowtimes.mockResolvedValue({ data: [{ id: showtimeId, movieId, cinemaId,
    movieTitle: "Test movie", cinemaName: "Test cinema", startTime: new Date(Date.now() + 3600000).toISOString() }] });
  render(<ChatPanel match={match} onClose={() => {}} />);
  await userEvent.click(screen.getByRole("button", { name: "Rủ đi xem phim" }));
  await userEvent.click(await screen.findByTestId(`cinemeet-cinema-${cinemaId}`));
  await userEvent.click(screen.getByTestId(`cinemeet-movie-${movieId}`));
  expect(screen.getByTestId("cinemeet-invitation-submit").disabled).toBe(true);
  await userEvent.click(screen.getByTestId(`cinemeet-showtime-${showtimeId}`));
  await userEvent.click(screen.getByTestId("cinemeet-invitation-submit"));
  await waitFor(() => expect(service.createMovieInvitation).toHaveBeenCalledWith(matchId, showtimeId, movieId));
});

it("cancels a proposed invitation for its proposer", async () => {
  const invitationId = "64b000000000000000000008";
  service.getMatchInvitations.mockResolvedValue({ data: [{ id: invitationId, matchId,
    proposerId: userId, movieTitle: "Test movie", status: "PROPOSED", proposedAt: new Date().toISOString() }] });
  render(<ChatPanel match={match} onClose={() => {}} />);
  await userEvent.click(await screen.findByRole("button", { name: "Hủy lời mời" }));
  await waitFor(() => expect(service.cancelMovieInvitation).toHaveBeenCalledWith(matchId, invitationId));
});

it("passes the selected seat ObjectId unchanged", async () => {
  service.getCineMeetGroupForMatch.mockResolvedValue({ data: { id: groupId, matchId,
    status: "WAITING", members: [{ customerId: userId, seatId: null, status: "UNPAID" },
      { customerId: peerId, seatId: null, status: "UNPAID" }] } });
  service.getGroupSeats.mockResolvedValue({ data: { availableSeats: [
    { id: seatId, label: "A1", available: true, seatType: "STANDARD" },
    { id: "64b000000000000000000099", label: "A2", available: true, seatType: "STANDARD" },
  ] } });
  render(<ChatPanel match={match} onClose={() => {}} />);
  await userEvent.click(await screen.findByRole("button", { name: /A1 · Chọn ghế này/ }));
  await waitFor(() => expect(service.selectGroupSeat).toHaveBeenCalledWith(groupId, seatId));
});

it("shows a realtime message only once when the event is repeated", async () => {
  render(<ChatPanel match={match} onClose={() => {}} />);
  await waitFor(() => expect(subscriptionHandlers.has(`/topic/cinemeet/matches/${matchId}`)).toBe(true));
  const onEvent = subscriptionHandlers.get(`/topic/cinemeet/matches/${matchId}`);
  const event = { type: "MATCH_MESSAGE_CREATED", payload: {
    id: "64b000000000000000000009", matchId, senderId: peerId,
    senderName: "Peer", content: "Hello", sentAt: new Date().toISOString(),
  } };
  act(() => { onEvent(event); onEvent(event); });
  expect(screen.getAllByText("Hello")).toHaveLength(1);
});
