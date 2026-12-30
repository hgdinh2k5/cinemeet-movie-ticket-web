import api from "../api/axiosConfig";

export const getBookingOverview = (params) =>
  api.get("/admin/bookings/overview", { params });

export const getBookingsByMovie = (params) =>
  api.get("/admin/bookings/by-movie", { params });

export const getBookingTrend = (params) =>
  api.get("/admin/bookings/trend", { params });

export const getAllBookings = (params) =>
  api.get("/admin/bookings", { params });
