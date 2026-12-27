export const normalizeId = (id) => id == null ? "" : String(id);
export const sameId = (left, right) => Boolean(normalizeId(left)) && normalizeId(left) === normalizeId(right);
