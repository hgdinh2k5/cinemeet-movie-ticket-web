import authStorage from "../../utils/authStorage.js";
import { useEffect, useState } from "react";
import { uniqueLabels } from "../../utils/displayLabels";
import { getProfile } from "../../services/customerService";
import Header from "../../components/layout/Header";
import Footer from "../../components/layout/Footer";
import EditProfilePage from "./EditProfilePage";
import "./ProfilePage.css";

export default function ProfilePage() {
  const requestedSection = new URLSearchParams(window.location.search).get("edit");
  const [data, setData] = useState(null);
  const [editMode, setEditMode] = useState(() => requestedSection !== null);
  const [saved, setSaved] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [loading, setLoading] = useState(true);

  const fetchData = async () => {
    setLoading(true);
    setLoadError("");
    try {
      const response = await getProfile();
      setData(response.data);
    } catch (error) {
      setLoadError(error?.response?.data?.message ?? "Không tải được hồ sơ. Vui lòng thử lại.");
    } finally { setLoading(false); }
  };
  useEffect(() => { Promise.resolve().then(fetchData); }, []);

  const openEditor = () => {
    setSaved(false);
    setEditMode(true);
  };
  const handleSave = (updatedData) => {
    setData(updatedData);
    setEditMode(false);
    setSaved(true);
    const nextName = updatedData?.fullName ?? updatedData?.name;
    if (nextName) {
      try {
        const stored = JSON.parse(authStorage.getItem("user") || "{}");
        authStorage.setItem("user", JSON.stringify({ ...stored, fullName: nextName }));
        window.dispatchEvent(new Event("user-updated"));
      } catch { /* A storage failure must not hide the saved profile. */ }
    }
  };
  const initials = data?.fullName?.charAt(0).toUpperCase() || "T";
  const favoriteGenres = uniqueLabels(data?.profileCard?.favoriteGenres?.map((genre) => genre.name));

  return <div className="profile-page">
    <Header />
    <main className="profile-content">
      {!data ? <div className="profile-loading" role="status">
        {loading ? <p>Đang tải hồ sơ…</p> : null}
        {loadError ? <><p role="alert">{loadError}</p><button className="profile-button" onClick={fetchData}>Thử lại</button></> : null}
      </div> : <>
        {saved ? <p role="status" className="profile-saved">Đã lưu hồ sơ của bạn.</p> : null}
        {editMode ? <EditProfilePage data={data} onSave={handleSave} onCancel={() => setEditMode(false)} /> :
          <article className="profile-member-card">
            <div className="profile-member-cover"><span>KHÔNG GIAN CÁ NHÂN · CINEMAX</span></div>
            <div className="profile-member-body">
              <div className="profile-member-identity">
                <div className="profile-member-avatar">
                  {data.profileCard?.avatarUrl ? <img src={data.profileCard.avatarUrl} alt={data.fullName || "Ảnh đại diện"} /> : initials}
                </div>
                <div className="profile-member-heading"><h1 data-testid="profile-display-name">{data.fullName || "Chưa đặt tên"}</h1>
                  <div className="profile-member-badges"><span>Thành viên</span>{data.profileCard?.age > 0 ? <span>{data.profileCard.age} tuổi</span> : null}</div>
                </div>
                <button data-testid="profile-edit" type="button" className="profile-button profile-cover-edit" onClick={openEditor}>Chỉnh sửa hồ sơ</button>
              </div>
              <div className="profile-details-grid">
                <section className="profile-member-section"><h2>Đôi nét về bạn</h2>
                  <p className={data.profileCard?.bio ? "" : "profile-empty-copy"}>{data.profileCard?.bio || "Chưa có giới thiệu. Thêm đôi dòng về bạn trong phần chỉnh sửa hồ sơ."}</p>
                </section>
                <section className="profile-member-section"><h2>Gu xem phim</h2>
                  {favoriteGenres.length ? <div className="profile-member-genres">{favoriteGenres.map((genre) => <span key={genre}>{genre}</span>)}</div> :
                    <p className="profile-empty-copy">Chưa chọn thể loại phim yêu thích.</p>}
                </section>
              </div>
            </div>
          </article>}
      </>}
    </main>
    <Footer />
  </div>;
}
