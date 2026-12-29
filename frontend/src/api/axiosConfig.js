import authStorage from "../utils/authStorage.js";
import axios from "axios";

const api = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL || "http://localhost:8081/api",
});

api.interceptors.request.use((config) => {
  const token = authStorage.getItem("token");

  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }

  return config;
});
api.interceptors.response.use(
  response => response,
  error => {
    const requestUrl = error.config?.url || "";
    const isAuthRequest = requestUrl.includes("/auth/login") || requestUrl.includes("/auth/register");
    const token = authStorage.getItem("token");
    const isCurrentSession = Boolean(token && error.config?.headers?.Authorization === `Bearer ${token}`);

    if (error.response?.status === 401 && isCurrentSession && !isAuthRequest) {
      authStorage.removeItem("token");
      authStorage.removeItem("user");

      if (window.location.pathname !== "/login") {
        window.location.assign("/login");
      }
    }

    return Promise.reject(error);
  }
);
export default api;
