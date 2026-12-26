import api from "../api/axiosConfig";

export const getPosBranchShowtimes = () => api.get("/staff/pos/showtimes");
export const checkinPosTicket = (bookingId) => api.post("/staff/pos/checkin", { bookingId });
export const getPosFnbOrders = () => api.get("/staff/pos/fnb-orders");
export const deliverPosFnbOrder = (bookingId) => api.post("/staff/pos/deliver-fnb", { bookingId });
export const createPosWalkInBooking = (payload) => api.post("/staff/pos/walk-in-booking", payload);
