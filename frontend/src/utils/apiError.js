export function getApiErrorMessage(error, fallback = "Đã xảy ra lỗi") {
  const data = error?.response?.data;
  if (!data) return fallback;
  if (typeof data === "string") return data.trim() || fallback;
  for (const candidate of [data.message, data.detail, data.error]) {
    if (typeof candidate === "string" && candidate.trim()) {
      return candidate;
    }
  }
  return fallback;
}
