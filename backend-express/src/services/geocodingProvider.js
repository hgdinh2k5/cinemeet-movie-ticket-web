import jwt from 'jsonwebtoken';
import ApiError from '../utils/apiError.util.js';

export const addressFields = ['address', 'ward', 'district', 'city', 'country'];
export const normalizeAddress = (input) => Object.fromEntries(addressFields.map((key) => {
  const value = String(input?.[key] ?? '').trim().replace(/\s+/g, ' ');
  if (value.length > 200 || /[\x00-\x1f]/.test(value)) throw new ApiError(400, 'Địa chỉ không hợp lệ');
  return [key, value];
}));

const DEFAULT_ENDPOINT = 'https://photon.komoot.io/api/';
const DEFAULT_USER_AGENT = 'CineMeet/1.0 (+https://github.com/hgdinh2k5/cinemeet-movie-ticket-web)';
const ATTRIBUTION = '© OpenStreetMap contributors';
const ATTRIBUTION_URL = 'https://www.openstreetmap.org/copyright';
const cache = new Map();
const inFlight = new Map();
const CACHE_TTL_MS = 24 * 60 * 60 * 1000;
let requestTail = Promise.resolve();
let pendingRequests = 0;
let lastRequestAt = 0;
let hourStartedAt = Date.now();
let hourlyRequests = 0;
let cooldownUntil = 0;

const providerError = (status, code, message) => Object.assign(new ApiError(status, message), { code });
const providerName = () => (process.env.GEOCODING_PROVIDER || 'photon').trim().toLowerCase();
const endpoint = () => new URL(process.env.GEOCODING_URL || DEFAULT_ENDPOINT);
const reverseEndpoint = () => {
  if (process.env.GEOCODING_REVERSE_URL) return new URL(process.env.GEOCODING_REVERSE_URL);
  const url = endpoint();
  url.pathname = url.pathname.replace(/\/api\/?$/, '/reverse');
  return url;
};
const secret = () => {
  if (!process.env.JWT_SECRET?.trim()) throw new ApiError(503, 'Chưa cấu hình xác nhận bản đồ');
  return process.env.JWT_SECRET;
};

export const getGeocodingConfiguration = () => {
  const missingConfiguration = [];
  if (providerName() !== 'photon') missingConfiguration.push('GEOCODING_PROVIDER');
  try {
    if (!['https:', 'http:'].includes(endpoint().protocol)) missingConfiguration.push('GEOCODING_URL');
  } catch { missingConfiguration.push('GEOCODING_URL'); }
  try {
    if (!['https:', 'http:'].includes(reverseEndpoint().protocol)) missingConfiguration.push('GEOCODING_REVERSE_URL');
  } catch { missingConfiguration.push('GEOCODING_REVERSE_URL'); }
  if (!process.env.JWT_SECRET?.trim()) missingConfiguration.push('JWT_SECRET');
  return {
    provider: 'photon',
    reverseAvailable: missingConfiguration.length === 0,
    available: missingConfiguration.length === 0,
    code: missingConfiguration.length ? 'GEOCODING_NOT_CONFIGURED' : 'READY',
    message: missingConfiguration.length
      ? 'Dịch vụ bản đồ chưa sẵn sàng. Bạn vẫn có thể nhập và lưu địa chỉ hồ sơ.'
      : 'Tra cứu địa chỉ miễn phí bằng dữ liệu OpenStreetMap.',
    attribution: ATTRIBUTION,
    attributionUrl: ATTRIBUTION_URL,
    missingConfiguration,
  };
};

const fetchFeatures = async (url) => {
  const cached = cache.get(url.href);
  if (cached && cached.expiresAt > Date.now()) return cached.features;
  if (cached) cache.delete(url.href);
  if (inFlight.has(url.href)) return inFlight.get(url.href);
  if (pendingRequests >= 8) throw providerError(429, 'GEOCODING_BUSY', 'Đang có nhiều lượt tra cứu. Vui lòng thử lại sau.');
  pendingRequests += 1;

  // One backend process serializes requests. The public demo is for occasional
  // manual searches only; use GEOCODING_URL for a self-hosted Photon for regular traffic.
  const job = requestTail.then(async () => {
    const delay = Math.max(0, 1100 - (Date.now() - lastRequestAt));
    if (delay) await new Promise((resolve) => setTimeout(resolve, delay));
    if (Date.now() < cooldownUntil) throw providerError(429, 'GEOCODING_RATE_LIMITED', 'Dịch vụ bản đồ đang giới hạn tra cứu. Vui lòng thử lại sau.');
    if (Date.now() - hourStartedAt >= 3600000) { hourStartedAt = Date.now(); hourlyRequests = 0; }
    if (url.hostname === 'photon.komoot.io' && hourlyRequests >= 60) {
      throw providerError(429, 'GEOCODING_RATE_LIMITED', 'Đã đạt giới hạn tra cứu bản đồ miễn phí trong giờ này. Vui lòng thử lại sau.');
    }
    lastRequestAt = Date.now();
    hourlyRequests += 1;
    try {
      const response = await fetch(url, {
        signal: AbortSignal.timeout(10000),
        headers: { Accept: 'application/json', 'Accept-Language': 'vi,en;q=0.8',
          'User-Agent': process.env.GEOCODING_USER_AGENT || DEFAULT_USER_AGENT },
      });
      if (response.status === 429 || response.status === 403) {
        cooldownUntil = Date.now() + 60000;
        throw providerError(503, 'GEOCODING_RATE_LIMITED', 'Dịch vụ bản đồ đang giới hạn truy cập. Vui lòng thử lại sau.');
      }
      if (!response.ok) throw providerError(502, 'GEOCODING_UPSTREAM_ERROR', 'Dịch vụ bản đồ tạm thời không phản hồi. Vui lòng thử lại sau.');
      const payload = await response.json();
      if (!Array.isArray(payload.features)) throw providerError(502, 'GEOCODING_INVALID_RESPONSE', 'Chưa đọc được kết quả bản đồ. Vui lòng thử lại.');
      const features = payload.features.slice(0, 5);
      if (cache.size >= 500) cache.delete(cache.keys().next().value);
      cache.set(url.href, { features, expiresAt: Date.now() + CACHE_TTL_MS });
      return features;
    } catch (error) {
      if (error instanceof ApiError) throw error;
      if (error.name === 'TimeoutError' || error.name === 'AbortError') {
        throw providerError(504, 'GEOCODING_TIMEOUT', 'Tra cứu bản đồ mất quá nhiều thời gian. Vui lòng thử lại.');
      }
      throw providerError(503, 'GEOCODING_UNAVAILABLE', 'Không kết nối được dịch vụ bản đồ. Vui lòng thử lại sau.');
    }
  });
  requestTail = job.catch(() => {});
  inFlight.set(url.href, job);
  try { return await job; } finally { inFlight.delete(url.href); pendingRequests -= 1; }
};

const precisionFor = (properties) => {
  if (['country', 'state', 'county', 'city'].includes(properties.type)) return null;
  if (properties.type === 'house' || properties.housenumber) return 'address';
  if (properties.type === 'street' || properties.osm_key === 'highway') return 'street';
  if (properties.type === 'locality' ||
      ['neighbourhood', 'neighborhood', 'quarter', 'suburb'].includes(properties.osm_value)) return 'locality';
  // A named building/venue with an actual street address is a concrete place.
  if (properties.street && !['place', 'boundary'].includes(properties.osm_key)) return 'address';
  return null;
};

const formattedAddressFor = (properties) => {
  const street = [properties.housenumber, properties.street].filter(Boolean).join(' ');
  return [...new Set([properties.name, street, properties.locality, properties.district,
    properties.city, properties.county, properties.state, properties.country].filter(Boolean))].join(', ');
};
const signCandidate = (email, address, resolved) => ({
  id: resolved.placeId,
  address,
  formattedAddress: resolved.normalizedAddress,
  precision: resolved.precision,
  preview: { latitude: resolved.latitude, longitude: resolved.longitude },
  attribution: ATTRIBUTION,
  attributionUrl: ATTRIBUTION_URL,
  resolutionToken: jwt.sign({ purpose: 'profile-address', email, address, resolved },
    secret(), { expiresIn: '15m', algorithm: 'HS256' }),
});

export const searchAddress = async (email, input) => {
  const address = normalizeAddress(input);
  if (!address.city || !address.district || (!address.ward && !address.address)) {
    throw new ApiError(400, 'Bổ sung thành phố, quận/huyện và phường/xã hoặc số nhà, đường.');
  }
  const configuration = getGeocodingConfiguration();
  if (!configuration.available) throw providerError(503, configuration.code, configuration.message);
  const query = addressFields.map((key) => address[key]).filter(Boolean).join(', ');
  if (query.length > 512) throw new ApiError(400, 'Địa chỉ quá dài. Hãy rút gọn số nhà và tên đường.');
  const url = endpoint();
  url.search = new URLSearchParams({ q: query, limit: '5', countrycode: 'VN' }).toString();
  for (const layer of ['house', 'street', 'locality']) url.searchParams.append('layer', layer);
  const features = await fetchFeatures(url);
  const seen = new Set();
  const candidates = [];
  for (const feature of features) {
    const properties = feature.properties ?? {};
    const coordinates = feature.geometry?.coordinates;
    const precision = precisionFor(properties);
    if (feature.geometry?.type !== 'Point' || !Array.isArray(coordinates) || coordinates.length !== 2 ||
        !coordinates.every(Number.isFinite) || !precision || String(properties.countrycode).toUpperCase() !== 'VN') continue;
    const [longitude, latitude] = coordinates;
    if (Math.abs(longitude) > 180 || Math.abs(latitude) > 90 || (longitude === 0 && latitude === 0)) continue;
    const placeId = properties.osm_type && properties.osm_id != null
      ? `osm:${properties.osm_type}:${properties.osm_id}` : null;
    if (!placeId || seen.has(placeId)) continue;
    seen.add(placeId);
    const formattedAddress = formattedAddressFor(properties);
    if (!formattedAddress) continue;
    const resolved = { latitude, longitude, placeId, normalizedAddress: formattedAddress,
      precision, geocodeProvider: 'photon' };
    candidates.push(signCandidate(email, address, resolved));
  }
  if (!candidates.length) throw new ApiError(422, 'Chưa tìm được vị trí đủ cụ thể. Hãy kiểm tra hoặc bổ sung số nhà, tên đường và phường/xã.');
  return { status: 'NEEDS_CONFIRMATION', provider: 'photon', attribution: ATTRIBUTION,
    attributionUrl: ATTRIBUTION_URL, candidates };
};

const distanceMeters = (latA, lonA, latB, lonB) => {
  const radians = (value) => value * Math.PI / 180;
  const a = Math.sin(radians(latB - latA) / 2) ** 2 +
    Math.cos(radians(latA)) * Math.cos(radians(latB)) * Math.sin(radians(lonB - lonA) / 2) ** 2;
  return 6371000 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(Math.max(0, 1 - a)));
};

export const resolveMapPoint = async (email, input) => {
  const { latitude, longitude } = input ?? {};
  if (typeof latitude !== 'number' || typeof longitude !== 'number' ||
      !Number.isFinite(latitude) || !Number.isFinite(longitude) ||
      Math.abs(latitude) > 90 || Math.abs(longitude) > 180 || (latitude === 0 && longitude === 0)) {
    throw new ApiError(400, 'Điểm ghim không hợp lệ. Vui lòng chọn lại trên bản đồ.');
  }
  const configuration = getGeocodingConfiguration();
  if (!configuration.available) throw providerError(503, configuration.code, configuration.message);
  const url = reverseEndpoint();
  url.search = new URLSearchParams({ lat: latitude.toFixed(6), lon: longitude.toFixed(6), radius: '0.3',
    limit: '5' }).toString();
  const features = await fetchFeatures(url);
  const nearby = features.map((feature) => {
    const point = feature.geometry?.coordinates;
    const properties = feature.properties ?? {};
    if (feature.geometry?.type !== 'Point' || !Array.isArray(point) || point.length !== 2 ||
        !point.every(Number.isFinite) || Math.abs(point[0]) > 180 || Math.abs(point[1]) > 90 ||
        String(properties.countrycode).toUpperCase() !== 'VN' || !precisionFor(properties) ||
        !properties.osm_type || properties.osm_id == null) return null;
    return { properties, distance: distanceMeters(latitude, longitude, point[1], point[0]) };
  }).filter((item) => item && item.distance <= 300).sort((a, b) => a.distance - b.distance);
  if (!nearby.length) throw new ApiError(422, 'Chưa xác định được địa chỉ gần điểm ghim này. Hãy ghim gần số nhà hoặc tên đường hơn, hoặc tra cứu bằng địa chỉ.');
  const properties = nearby[0].properties;
  const districtIsWard = /^(phường|phuong|xã|xa|thị trấn|thi tran)(?:\s|$)/i.test(properties.district || '');
  const address = normalizeAddress({
    address: [properties.housenumber, properties.street].filter(Boolean).join(' ') || properties.name || '',
    ward: properties.locality || (districtIsWard ? properties.district : ''),
    district: properties.county || (!districtIsWard ? properties.district : '') ||
      (properties.state && properties.city !== properties.state ? properties.city : '') || '',
    city: properties.state || properties.city || '',
    country: 'Vietnam',
  });
  const typedAddress = normalizeAddress(input.address);
  const areaName = (value) => value.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd').replace(/^(thanh pho|tinh|tp\.?|quan|huyen|thi xa)\s+/, '').trim();
  if (typedAddress.address && typedAddress.city && areaName(typedAddress.city) === areaName(address.city) &&
      (!typedAddress.district || !address.district || areaName(typedAddress.district) === areaName(address.district))) {
    // Keep a user-entered house number when the pin stays in the same area.
    address.address = typedAddress.address;
  }
  const resolved = {
    // Save the exact user-selected pin, not the centre of the nearest OSM road.
    latitude: Number(latitude.toFixed(6)), longitude: Number(longitude.toFixed(6)),
    placeId: `osm:${properties.osm_type}:${properties.osm_id}`,
    normalizedAddress: formattedAddressFor(properties), precision: 'map-pin', geocodeProvider: 'photon',
  };
  if (!resolved.normalizedAddress) throw new ApiError(422, 'Chưa đọc được địa chỉ tại điểm ghim. Vui lòng chọn lại.');
  return { status: 'NEEDS_CONFIRMATION', provider: 'photon', candidate: signCandidate(email, address, resolved),
    nearestAddressDistanceMeters: Math.round(nearby[0].distance), attribution: ATTRIBUTION, attributionUrl: ATTRIBUTION_URL };
};

export const verifyAddressResolution = (email, input, token) => {
  try {
    const payload = jwt.verify(token, secret(), { algorithms: ['HS256'] });
    if (payload.purpose !== 'profile-address' || payload.email !== email || payload.resolved?.geocodeProvider !== 'photon' ||
        JSON.stringify(payload.address) !== JSON.stringify(normalizeAddress(input))) throw new Error('address');
    return { ...payload.resolved, geocodeStatus: 'VERIFIED', geocodedAt: new Date() };
  } catch {
    throw new ApiError(400, 'Xác nhận bản đồ đã hết hạn hoặc không khớp địa chỉ. Vui lòng tra cứu lại.');
  }
};
