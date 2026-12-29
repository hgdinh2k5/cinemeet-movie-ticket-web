import authStorage from "../utils/authStorage.js";
import api from "../api/axiosConfig";
export const getPreferences = () => api.get("/preferences/me");
export const savePreferences = data => api.put("/preferences/me", data);
export const skipPreferences = () => api.post("/preferences/skip");
export const getRecommendations = () => api.get("/recommendations/me");
export const getPopularRecommendations = () => api.get("/recommendations/popular");
export const recordMovieInteraction = (movieId, kind = "DETAIL") => api.post("/preferences/interactions", { movieId, kind });
export const recordMovieSearch = movieIds => api.post("/preferences/interactions", { movieIds, kind: "SEARCH" });
export function storeLogin(user) {
  authStorage.setItem("token", user.token);
  authStorage.setItem("user", JSON.stringify({ id: user.id, fullName: user.fullName, email: user.email, phoneNumber: user.phoneNumber, role: user.role }));
}

