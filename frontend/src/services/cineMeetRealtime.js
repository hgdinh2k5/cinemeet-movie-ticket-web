import authStorage from "../utils/authStorage.js";
import { io } from "socket.io-client";

const socketUrl = import.meta.env.VITE_CINEMEET_SOCKET_URL || `${window.location.protocol}//${window.location.hostname}:8081`;

class CineMeetRealtime {
  constructor() {
    this.handlers = new Map();
    this.connectionListeners = new Set();
    this.connected = false;
    this.socket = io(socketUrl, {
      autoConnect: false,
      reconnection: true,
      auth: (callback) => callback({ token: authStorage.getItem("token") }),
    });
    this.socket.on("connect", () => {
      this.connected = true;
      this.notifyConnection();
      for (const destination of this.handlers.keys()) this.join(destination);
    });
    this.socket.on("disconnect", () => {
      this.connected = false;
      this.notifyConnection();
    });
    this.socket.on("connect_error", () => {
      this.connected = false;
      this.notifyConnection();
    });
    this.socket.on("cinemeet_event", (event) => {
      const payload = event?.payload;
      if (!payload) return;
      const matchId = payload.matchId;
      const groupId = payload.groupId || (event.type?.startsWith("GROUP_") ? payload.id : null);
      for (const [destination, listeners] of this.handlers) {
        if (destination === `/topic/cinemeet/matches/${matchId}` ||
            destination === `/topic/cinemeet/groups/${groupId}`) {
          listeners.forEach((listener) => listener(event));
        }
      }
    });
  }

  room(destination) {
    const match = destination.match(/^\/topic\/cinemeet\/(matches|groups)\/([a-f\d]{24})$/i);
    if (!match) return null;
    return { event: match[1] === "matches" ? "match" : "group", id: match[2] };
  }

  join(destination) {
    const room = this.room(destination);
    if (this.connected && room) this.socket.emit(`join_${room.event}`, room.id);
  }

  subscribe(destination, handler) {
    if (!this.room(destination)) return () => {};
    if (!this.handlers.has(destination)) this.handlers.set(destination, new Set());
    const listeners = this.handlers.get(destination);
    listeners.add(handler);
    if (listeners.size === 1) this.join(destination);
    this.connect();
    return () => {
      listeners.delete(handler);
      if (listeners.size === 0) {
        this.handlers.delete(destination);
        const room = this.room(destination);
        if (this.connected && room) this.socket.emit(`leave_${room.event}`, room.id);
      }
      this.disconnectIfUnused();
    };
  }

  connect() {
    if (!this.socket.connected) this.socket.connect();
  }

  disconnectIfUnused() {
    if (this.handlers.size === 0 && this.connectionListeners.size === 0) this.socket.disconnect();
  }

  onConnectionChange(listener) {
    this.connectionListeners.add(listener);
    listener(this.connected);
    this.connect();
    return () => {
      this.connectionListeners.delete(listener);
      this.disconnectIfUnused();
    };
  }

  notifyConnection() {
    this.connectionListeners.forEach((listener) => listener(this.connected));
  }
}

export const cineMeetRealtime = new CineMeetRealtime();
