import { useEffect, useRef, useState } from "react";
import { geocodeProfileAddress, reverseProfileAddress, getProfileGeocodingConfiguration } from "../../services/customerService";
import { addressKey } from "../../services/profileAddress";
import OpenStreetMapPreview from "./OpenStreetMapPreview";

function AddressResolver({ address, initialLocation, onResolution, confirmedResolution,
  configuration, configurationError, onReloadConfiguration }) {
  const restored = confirmedResolution?.key === addressKey(address) ? confirmedResolution.candidate : null;
  const retainedPoint = confirmedResolution?.candidate?.preview || null;
  const [candidates, setCandidates] = useState([]);
  const [selected, setSelected] = useState(restored);
  const [confirmed, setConfirmed] = useState(Boolean(restored));
  const [draftPoint, setDraftPoint] = useState(!restored ? retainedPoint : null);
  const [mapOpen, setMapOpen] = useState(Boolean(restored || retainedPoint));
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [configurationUnavailable, setConfigurationUnavailable] = useState(false);
  const requestVersion = useRef(0);
  const active = useRef(true);
  useEffect(() => {
    active.current = true;
    return () => { active.current = false; requestVersion.current += 1; };
  }, []);
  const unchanged = addressKey(address) === addressKey(initialLocation);
  const verified = unchanged && initialLocation?.geocodeStatus === "VERIFIED";
  const storedPoint = verified && Number.isFinite(initialLocation.latitude) && Number.isFinite(initialLocation.longitude)
    ? { latitude: initialLocation.latitude, longitude: initialLocation.longitude } : null;
  const point = draftPoint || selected?.preview || storedPoint;
  const available = configuration?.available && !configurationUnavailable;

  const requestLocation = async (kind) => {
    if (busy || !available || (kind === "reverse" && !draftPoint)) return;
    const version = ++requestVersion.current;
    setBusy(kind);
    setError("");
    setConfirmed(false);
    onResolution(null);
    setMapOpen(true);
    try {
      if (kind === "search") {
        setCandidates([]);
        setSelected(null);
        setDraftPoint(null);
        const { data } = await geocodeProfileAddress(address);
        if (!active.current || requestVersion.current !== version) return;
        setCandidates(data.candidates ?? []);
      } else {
        const { data } = await reverseProfileAddress({ ...draftPoint, address });
        if (!active.current || requestVersion.current !== version) return;
        setSelected(data.candidate);
        setDraftPoint(null);
      }
    } catch (err) {
      if (active.current && requestVersion.current === version) {
        setError(err?.response?.data?.message ?? "Chưa xác định được địa chỉ. Bạn có thể chọn lại điểm trên bản đồ.");
        if (err?.response?.data?.code === "GEOCODING_NOT_CONFIGURED") setConfigurationUnavailable(true);
      }
    } finally {
      if (active.current && requestVersion.current === version) setBusy("");
    }
  };

  const pickPoint = (nextPoint) => {
    requestVersion.current += 1;
    setBusy("");
    setDraftPoint(nextPoint);
    setSelected(null);
    setConfirmed(false);
    setError("");
    onResolution(null);
  };
  const chooseCandidate = (candidate) => {
    requestVersion.current += 1;
    setBusy("");
    setSelected(candidate);
    setDraftPoint(null);
    setConfirmed(false);
    setError("");
    setMapOpen(true);
    onResolution(null);
  };
  const confirm = () => {
    if (!selected || draftPoint || busy) return;
    setConfirmed(true);
    const selectedAddress = selected.address || address;
    onResolution({ key: addressKey(selectedAddress), address: selectedAddress,
      token: selected.resolutionToken, candidate: selected });
  };

  return <section className={`profile-map-section ${mapOpen ? "has-map-results" : "is-idle"}`} aria-label="Chọn địa chỉ trên bản đồ">
    <div>
      <h3>Chọn địa chỉ cụ thể</h3>
      <p>Tra cứu địa chỉ đã nhập hoặc mở bản đồ, phóng to và ghim đúng số nhà bạn muốn chọn.</p>
      <p className="profile-map-status" role="status">{busy ? "Đang xác định địa chỉ…" :
        draftPoint ? "Điểm ghim đã thay đổi · cần lấy lại địa chỉ" :
        confirmed ? "Đã xác nhận · lưu hồ sơ để áp dụng" : selected ? "Kiểm tra địa chỉ rồi xác nhận" :
        verified ? "Địa chỉ đã lưu được xác nhận" : "Chưa chọn vị trí"}</p>
      <div className="profile-map-methods">
        <button data-testid="profile-address-geocode" type="button" disabled={Boolean(busy) || !available}
          onClick={() => requestLocation("search")}>{busy === "search" ? "Đang tra cứu…" : "Tra cứu địa chỉ đã nhập"}</button>
        <button data-testid="profile-map-open" type="button" onClick={() => setMapOpen(true)}>Chọn trực tiếp trên bản đồ</button>
      </div>
      {configuration && !configuration.available ? <div className="profile-map-notice" role="status"><p>{configuration.message}</p><button type="button" onClick={onReloadConfiguration}>Kiểm tra lại</button></div> : null}
      {configurationError ? <div className="profile-map-notice" role="status"><p>{configurationError}</p><button type="button" onClick={onReloadConfiguration}>Kiểm tra lại</button></div> : null}
      {error ? <div role="alert" className="profile-save-error"><p>{error}</p>
        {configurationUnavailable ? <button type="button" onClick={onReloadConfiguration}>Kiểm tra lại</button> : null}
      </div> : null}
      <div className="profile-map-candidates">
        {candidates.map((candidate, index) => <button key={candidate.id} type="button"
          data-testid={`profile-map-candidate-${index}`} aria-pressed={selected?.id === candidate.id && !draftPoint}
          onClick={() => chooseCandidate(candidate)}>
          {candidate.formattedAddress}<small>{({ address: "Địa chỉ cụ thể", street: "Tên đường",
            neighborhood: "Khu phố", locality: "Khu vực", "map-pin": "Điểm ghim bạn chọn" })[candidate.precision] ?? "Vị trí tìm thấy"}</small>
        </button>)}
      </div>
    </div>
    {mapOpen ? <div data-testid="profile-map-preview" className="profile-map-preview">
      <OpenStreetMapPreview latitude={point?.latitude} longitude={point?.longitude} onPick={pickPoint} />
      {draftPoint ? <div className="profile-pin-review">
        <strong>Đã đặt ghim</strong>
        <p>Bấm lấy địa chỉ để kiểm tra điểm ghim này trước khi lưu.</p>
        <button data-testid="profile-map-resolve-pin" type="button" disabled={Boolean(busy) || !available}
          onClick={() => requestLocation("reverse")}>{busy === "reverse" ? "Đang lấy địa chỉ…" : "Lấy địa chỉ tại điểm ghim"}</button>
      </div> : selected ? <div className="profile-pin-review">
        <strong>{selected.precision === "map-pin" ? "Địa chỉ gần điểm ghim" : "Địa chỉ được chọn"}</strong>
        <p>{selected.formattedAddress}</p>
        {selected.precision === "map-pin" ? <small>Hồ sơ sẽ lưu đúng điểm bạn ghim. Tên địa chỉ gần nhất có thể chưa có số nhà.</small> : null}
        <button data-testid="profile-map-confirm" type="button" disabled={confirmed || Boolean(busy)} onClick={confirm}>
          {confirmed ? "Đã xác nhận vị trí" : "Xác nhận vị trí này"}
        </button>
      </div> : <p>{storedPoint ? "Đây là điểm đã lưu trong hồ sơ. Bấm lên bản đồ hoặc kéo ghim để thay đổi." :
        "Phóng to bản đồ rồi chọn đúng địa điểm của bạn. Chưa có điểm nào được chọn tự động."}</p>}
    </div> : null}
    <p className="profile-geocoding-attribution">Tra cứu bằng Photon · <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">© Những người đóng góp cho OpenStreetMap</a></p>
  </section>;
}

export default function ProfileAddressMap(props) {
  const [configuration, setConfiguration] = useState(null);
  const [configurationError, setConfigurationError] = useState("");
  const [configurationVersion, setConfigurationVersion] = useState(0);
  const active = useRef(true);
  useEffect(() => {
    active.current = true;
    getProfileGeocodingConfiguration()
      .then(({ data }) => { if (active.current) setConfiguration(data); })
      .catch(() => { if (active.current) setConfigurationError("Chưa kiểm tra được dịch vụ bản đồ. Bạn vẫn có thể lưu địa chỉ."); });
    return () => { active.current = false; };
  }, []);
  const reloadConfiguration = async () => {
    setConfigurationError("");
    try {
      const { data } = await getProfileGeocodingConfiguration();
      if (active.current) { setConfiguration(data); setConfigurationVersion((version) => version + 1); }
    } catch {
      if (active.current) setConfigurationError("Chưa kiểm tra được dịch vụ bản đồ. Bạn vẫn có thể lưu địa chỉ.");
    }
  };
  return <AddressResolver key={`${addressKey(props.address)}-${configurationVersion}`} {...props}
    configuration={configuration} configurationError={configurationError} onReloadConfiguration={reloadConfiguration} />;
}
