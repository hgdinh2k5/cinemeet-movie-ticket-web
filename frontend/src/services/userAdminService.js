import api from "../api/axiosConfig";

export const getAllUsers = (params = {}) => api.get("/admin/customers", { params });
export const getUserById = (id) => api.get(`/admin/customers/${id}`);
export const blockUser = (id) => api.put(`/admin/customers/${id}/block`);
export const unblockUser = (id) => api.put(`/admin/customers/${id}/unblock`);