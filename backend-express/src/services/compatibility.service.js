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

export const calculateScore = (sourceCtx, targetCtx) => {
  const signals = [
    { weight: 3, a: extractGenreIds(sourceCtx.customer, sourceCtx.profileCard, sourceCtx.histories),
      b: extractGenreIds(targetCtx.customer, targetCtx.profileCard, targetCtx.histories) },
    { weight: 2, a: extractCinemaIds(sourceCtx.customer, sourceCtx.profileCard, sourceCtx.histories),
      b: extractCinemaIds(targetCtx.customer, targetCtx.profileCard, targetCtx.histories) },
    { weight: 1, a: extractMovieHistoryIds(sourceCtx.histories),
      b: extractMovieHistoryIds(targetCtx.histories) },
  ].filter((signal) => signal.a.size && signal.b.size);
  const totalWeight = signals.reduce((sum, signal) => sum + signal.weight, 0);
  if (!totalWeight) return null;
  const weightedScore = signals.reduce((sum, signal) =>
    sum + jaccardPercentage(signal.a, signal.b) * signal.weight, 0);
  return Math.round(weightedScore / totalWeight * 100) / 100;
};
