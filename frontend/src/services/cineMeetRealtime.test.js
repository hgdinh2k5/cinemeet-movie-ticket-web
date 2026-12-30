// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";

afterEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  vi.doUnmock("socket.io-client");
  vi.resetModules();
});

it("joins authorized Socket.IO rooms after connect and rejoins after reconnect", async () => {
  const listeners = new Map();
  const socket = { connected: false, on: vi.fn((name, handler) => listeners.set(name, handler)),
    emit: vi.fn(), connect: vi.fn(), disconnect: vi.fn() };
  let options;
  vi.doMock("socket.io-client", () => ({ io: (_url, settings) => {
    options = settings;
    return socket;
  } }));
  sessionStorage.setItem("token", "test-token");
  const { cineMeetRealtime } = await import("./cineMeetRealtime");
  options.auth((value) => expect(value).toEqual({ token: "test-token" }));
  const matchId = "64b000000000000000000001";
  const onEvent = vi.fn();
  const unsubscribe = cineMeetRealtime.subscribe(`/topic/cinemeet/matches/${matchId}`, onEvent);
  expect(socket.connect).toHaveBeenCalledOnce();
  socket.connected = true;
  listeners.get("connect")();
  expect(socket.emit).toHaveBeenCalledWith("join_match", matchId);
  listeners.get("cinemeet_event")({ type: "MATCH_MESSAGE_CREATED",
    payload: { matchId, id: "64b000000000000000000002" } });
  expect(onEvent).toHaveBeenCalledOnce();
  listeners.get("disconnect")();
  socket.connected = true;
  listeners.get("connect")();
  expect(socket.emit).toHaveBeenCalledTimes(2);
  unsubscribe();
  expect(socket.emit).toHaveBeenLastCalledWith("leave_match", matchId);
  expect(socket.disconnect).toHaveBeenCalledOnce();
});
