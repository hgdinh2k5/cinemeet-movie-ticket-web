import api from "../api/axiosConfig";

export const discoverProfiles = () => api.get("/cinemeet/discover");
export const swipeLeft = (targetCustomerId) => api.post("/cinemeet/swipe/left", { targetCustomerId });
export const swipeRight = (targetCustomerId) => api.post("/cinemeet/swipe/right", { targetCustomerId });
export const getMatches = () => api.get("/cinemeet/matches");
export const getLikedProfiles = () => api.get("/cinemeet/likes");
export const blockMatch = (matchId) => api.post(`/cinemeet/matches/${matchId}/block`);
export const closeMatch = (matchId) => api.post(`/cinemeet/matches/${matchId}/close`);
export const getMatchMessages = (matchId, beforeId, limit = 50) =>
  api.get(`/cinemeet/matches/${matchId}/messages`, { params: { beforeId, limit } });
export const sendMatchMessage = (matchId, content) =>
  api.post(`/cinemeet/matches/${matchId}/messages`, { content });
export const getCineMeetShowtimes = () => api.get("/cinemeet/showtimes");
export const getMatchInvitations = (matchId) =>
  api.get(`/cinemeet/matches/${matchId}/movie-dates`);
export const createMovieInvitation = (matchId, showtimeId, movieId) =>
  api.post(`/cinemeet/matches/${matchId}/movie-dates`, { showtimeId, movieId });
export const acceptMovieInvitation = (matchId, invitationId) =>
  api.put(`/cinemeet/matches/${matchId}/movie-dates/${invitationId}/respond?accept=true`);
export const rejectMovieInvitation = (matchId, invitationId) =>
  api.put(`/cinemeet/matches/${matchId}/movie-dates/${invitationId}/respond?accept=false`);
export const cancelMovieInvitation = (matchId, invitationId) =>
  api.post(`/cinemeet/matches/${matchId}/movie-dates/${invitationId}/cancel`);
export const getMyCineMeetGroups = () => api.get("/cinemeet/groups");
export const getCineMeetGroupForMatch = (matchId) =>
  api.get(`/cinemeet/group-bookings/match/${matchId}`); // Assuming we need to add this to backend
export const selectGroupSeat = (groupId, seatId) =>
  api.post(`/cinemeet/group-bookings/${groupId}/seats/${seatId}`);
export const resetGroupSeats = (groupId) => api.post(`/cinemeet/group-bookings/${groupId}/seats/reset`);
export const getGroupVNPayUrl = (groupId) =>
  api.post(`/cinemeet/group-bookings/${groupId}/payment/vnpay-url`);
export const getCineMeetPaymentStatus = (txnRef) =>
  api.get(`/cinemeet/group-bookings/payment-attempts/${encodeURIComponent(txnRef)}`);
export const cancelCineMeetGroup = (groupId) =>
  api.delete(`/cinemeet/group-bookings/${groupId}`);
export const getGroupSeats = (groupId) =>
  api.get(`/cinemeet/group-bookings/${groupId}/seats`);
export const createCineMeetReport = (payload) => api.post("/cinemeet/reports", payload);
export const getMyCineMeetReports = () => api.get("/cinemeet/reports");
