import authStorage from "../utils/authStorage.js";
import { Navigate } from "react-router-dom";

function readStoredUser() {
  try {
    return JSON.parse(authStorage.getItem("user") || "null");
  } catch {
    return null;
  }
}

export default function ProtectedRoute({ children, requiredRole }) {
  const token = authStorage.getItem("token");
  const user = readStoredUser();

  if (!token || !user) {
    return <Navigate to="/login" replace />;
  }

  if (requiredRole && user.role !== requiredRole) {
    return <Navigate to="/" replace />;
  }

  return children;
}
