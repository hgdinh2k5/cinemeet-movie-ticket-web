import { useEffect, useRef, useState } from "react";
import * as L from "leaflet";
import "leaflet/dist/leaflet.css";

const validPoint = (latitude, longitude) => typeof latitude === "number" && typeof longitude === "number" &&
  Number.isFinite(latitude) && Number.isFinite(longitude) && Math.abs(latitude) <= 90 && Math.abs(longitude) <= 180;
const pinIcon = L.divIcon({
  className: "profile-map-pin",
  html: '<svg viewBox="0 0 32 42" aria-hidden="true"><path d="M16 1C7.7 1 1 7.7 1 16c0 11 15 25 15 25s15-14 15-25C31 7.7 24.3 1 16 1Z" fill="#e50914" stroke="#fff" stroke-width="2"/><circle cx="16" cy="16" r="5" fill="#fff"/></svg>',
  iconSize: [32, 42], iconAnchor: [16, 42],
});

export default function OpenStreetMapPreview({ latitude, longitude, onPick }) {
  const containerRef = useRef(null);
  const mapRef = useRef(null);
  const markerRef = useRef(null);
  const tilesRef = useRef(null);
  const onPickRef = useRef(onPick);
  const initialPointRef = useRef(validPoint(latitude, longitude) ? [latitude, longitude] : null);
  const [mapLoading, setMapLoading] = useState(true);
  const [mapError, setMapError] = useState("");
  useEffect(() => { onPickRef.current = onPick; }, [onPick]);

  useEffect(() => {
    let disposed = false;
    const initial = initialPointRef.current;
    const map = L.map(containerRef.current, {
      // Country-wide camera only. This never selects or saves a default location.
      center: initial || [16, 106], zoom: initial ? 16 : 5,
      scrollWheelZoom: false, zoomControl: false,
    });
    mapRef.current = map;
    L.control.zoom({ zoomInTitle: "Phóng to bản đồ", zoomOutTitle: "Thu nhỏ bản đồ" }).addTo(map);
    const tiles = L.tileLayer(import.meta.env.VITE_OSM_TILE_URL || "https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 19, updateWhenIdle: true, keepBuffer: 1,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>',
    }).addTo(map);
    tilesRef.current = tiles;
    tiles.on("tileload", () => { if (!disposed) setMapLoading(false); });
    tiles.on("tileerror", () => {
      if (!disposed) { setMapLoading(false); setMapError("Chưa tải được nền bản đồ. Kiểm tra kết nối rồi thử lại."); }
    });
    const moveMarker = (latlng, notify) => {
      if (!markerRef.current) {
        markerRef.current = L.marker(latlng, {
          icon: pinIcon, draggable: Boolean(onPickRef.current), keyboard: true,
          title: "Điểm ghim địa chỉ · kéo để điều chỉnh", alt: "Điểm ghim địa chỉ hồ sơ",
        }).addTo(map);
        markerRef.current.on("dragend", () => {
          const point = markerRef.current.getLatLng();
          onPickRef.current?.({ latitude: point.lat, longitude: point.lng });
        });
      } else markerRef.current.setLatLng(latlng);
      if (notify) onPickRef.current?.({ latitude: latlng.lat, longitude: latlng.lng });
    };
    if (initial) moveMarker(L.latLng(initial), false);
    map.on("click", (event) => { if (onPickRef.current) moveMarker(event.latlng, true); });
    const observer = new ResizeObserver(() => { if (!disposed) map.invalidateSize({ pan: false }); });
    observer.observe(containerRef.current);
    const frame = window.requestAnimationFrame(() => map.invalidateSize({ pan: false }));
    return () => {
      disposed = true;
      window.cancelAnimationFrame(frame);
      observer.disconnect();
      map.remove();
      mapRef.current = null;
      markerRef.current = null;
      tilesRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (!validPoint(latitude, longitude)) {
      markerRef.current?.remove();
      markerRef.current = null;
      return;
    }
    const point = L.latLng(latitude, longitude);
    if (!markerRef.current) {
      markerRef.current = L.marker(point, { icon: pinIcon, draggable: Boolean(onPickRef.current), keyboard: true,
        title: "Điểm ghim địa chỉ · kéo để điều chỉnh", alt: "Điểm ghim địa chỉ hồ sơ" }).addTo(map);
      markerRef.current.on("dragend", () => {
        const position = markerRef.current.getLatLng();
        onPickRef.current?.({ latitude: position.lat, longitude: position.lng });
      });
    } else markerRef.current.setLatLng(point);
    if (!map.getBounds().contains(point)) map.setView(point, Math.max(16, map.getZoom()), { animate: false });
  }, [latitude, longitude]);

  const chooseCenter = () => {
    const point = mapRef.current?.getCenter();
    if (point) onPickRef.current?.({ latitude: point.lat, longitude: point.lng });
  };
  return <div className="profile-osm-map">
    <p className="profile-map-instruction">Bấm lên bản đồ hoặc kéo ghim đến đúng vị trí. Có thể dùng phím mũi tên để di chuyển bản đồ rồi chọn tâm.</p>
    <div ref={containerRef} className="profile-leaflet-map" data-testid="profile-interactive-map"
      aria-label="Bản đồ chọn địa chỉ hồ sơ" />
    {mapLoading ? <p className="profile-map-loading" role="status">Đang tải bản đồ…</p> : null}
    {mapError ? <div className="profile-map-load-error" role="alert"><p>{mapError}</p><button type="button"
      onClick={() => { setMapError(""); setMapLoading(true); tilesRef.current?.redraw(); }}>Tải lại bản đồ</button></div> : null}
    {onPick ? <button type="button" className="profile-map-center-button" onClick={chooseCenter}>Chọn vị trí giữa bản đồ</button> : null}
  </div>;
}
