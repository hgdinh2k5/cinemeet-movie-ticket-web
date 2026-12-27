const toRadians = (deg) => (deg * Math.PI) / 180;

const haversine = (lat1, lon1, lat2, lon2) => {
  const earthRadius = 6371;
  const dLat = toRadians(lat2 - lat1);
  const dLon = toRadians(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRadians(lat1)) *
      Math.cos(toRadians(lat2)) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return earthRadius * c;
};

const jaccardPercentage = (setA, setB) => {
  if (setA.size === 0 || setB.size === 0) return 0;
  const union = new Set([...setA, ...setB]);
  if (union.size === 0) return 0;

  let intersectionCount = 0;
  for (const item of setA) {
    if (setB.has(item)) intersectionCount++;
  }
  return (intersectionCount / union.size) * 100;
};

const extractGenreIds = (customer, profileCard, histories = []) => {
  const ids = new Set();
  if (Array.isArray(customer.favoriteGenres)) {
    for (const g of customer.favoriteGenres) {
      if (g) ids.add(g._id ? g._id.toString() : g.toString());
    }
  }
  if (profileCard && Array.isArray(profileCard.favoriteGenres)) {
    for (const g of profileCard.favoriteGenres) {
      if (g) ids.add(g._id ? g._id.toString() : g.toString());
    }
  }
  for (const h of histories) {
    if (h.movie && Array.isArray(h.movie.genres)) {
      for (const g of h.movie.genres) {
        if (g) ids.add(g._id ? g._id.toString() : g.toString());
      }
    }
  }
  return ids;
};

const extractCinemaIds = (customer, profileCard, histories = []) => {
  const ids = new Set();
  if (Array.isArray(customer.frequentCinemas)) {
    for (const c of customer.frequentCinemas) {
      if (c) ids.add(c._id ? c._id.toString() : c.toString());
    }
  }
  for (const h of histories) {
    if (h.cinema) {
      ids.add(h.cinema._id ? h.cinema._id.toString() : h.cinema.toString());
    }
  }
  if (profileCard?.frequentCinema) {
    ids.add(
      profileCard.frequentCinema._id
        ? profileCard.frequentCinema._id.toString()
        : profileCard.frequentCinema.toString()
    );
  }
  return ids;
};

const extractMovieHistoryIds = (histories = []) => {
  const ids = new Set();
  for (const h of histories) {
    if (h.movie) {
      ids.add(h.movie._id ? h.movie._id.toString() : h.movie.toString());
    }
  }
  return ids;
};

export const distanceInKm = (sourceLocation, targetLocation) => {
  if (!sourceLocation || !targetLocation) return 9999;
  return haversine(
    sourceLocation.latitude,
    sourceLocation.longitude,
    targetLocation.latitude,
    targetLocation.longitude
  );
};

const distanceScore = (sourceLocation, targetLocation) => {
  const km = distanceInKm(sourceLocation, targetLocation);
  if (km <= 5) return 100;
  if (km <= 15) return 90;
  if (km <= 30) return 80;
  if (km <= 50) return 65;
  if (km <= 100) return 45;
  return 20;
};

export const calculateScore = (sourceCtx, targetCtx, { distanceScoreOverride } = {}) => {
  const dScore = distanceScoreOverride ?? distanceScore(sourceCtx.location, targetCtx.location); // 40%
  const gScore = jaccardPercentage(
    extractGenreIds(sourceCtx.customer, sourceCtx.profileCard, sourceCtx.histories),
    extractGenreIds(targetCtx.customer, targetCtx.profileCard, targetCtx.histories)
  ); // 30%
  const cScore = jaccardPercentage(
    extractCinemaIds(sourceCtx.customer, sourceCtx.profileCard, sourceCtx.histories),
    extractCinemaIds(targetCtx.customer, targetCtx.profileCard, targetCtx.histories)
  ); // 20%
  const hScore = jaccardPercentage(
    extractMovieHistoryIds(sourceCtx.histories),
    extractMovieHistoryIds(targetCtx.histories)
  ); // 10%

  const raw = dScore * 0.4 + gScore * 0.3 + cScore * 0.2 + hScore * 0.1;
  return Math.round(raw * 100) / 100;
};
