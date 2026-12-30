export const addressKey = (value) => JSON.stringify(["address", "ward", "district", "city", "country"].map((key) => value?.[key] ?? ""));
