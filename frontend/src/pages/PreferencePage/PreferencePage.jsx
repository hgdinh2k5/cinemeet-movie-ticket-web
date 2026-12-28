import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { getGenres } from "../../services/genreService";
import { getPreferences, savePreferences, skipPreferences } from "../../services/preferenceService";
import "./PreferencePage.css";

export default function PreferencePage({ edit = false }) {
  const navigate = useNavigate();
  const [genres, setGenres] = useState([]);
  const [selected, setSelected] = useState([]);
  const [extra, setExtra] = useState({ actors: "", directors: "", languages: "" });
  const [step, setStep] = useState(1);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    Promise.all([getGenres(), getPreferences()]).then(([g, p]) => {
      if (!active) return;
      if (!edit && p.data.status !== "PENDING") { navigate("/", { replace: true }); return; }
      setGenres(Array.isArray(g.data) ? g.data : []);
      setSelected(p.data.genreIds || []);
      setExtra(Object.fromEntries(["actors", "directors", "languages"].map(k => [k, (p.data[k] || []).join(", ")])));
    }).catch(() => active && setError("Không tải được sở thích. Vui lòng tải lại trang."))
      .finally(() => active && setLoading(false));
    return () => { active = false; };
  }, [edit, navigate]);
  const finish = async (skip = false) => {
    setBusy(true); setError("");
    try {
      if (skip) await skipPreferences();
      else await savePreferences({ genreIds: selected, ...Object.fromEntries(Object.entries(extra).map(([k,v]) => [k, v.split(",").map(s => s.trim()).filter(Boolean)])) });
      navigate(edit ? "/account" : "/", { replace: true });
    } catch { setError("Không lưu được sở thích. Vui lòng thử lại."); }
    finally { setBusy(false); }
  };
  return <main className="preference-page"><section className="preference-panel">
    <p className="preference-eyebrow">CINEMEET · SỞ THÍCH PHIM</p>
    <h1>{edit ? "Chỉnh sửa gu phim" : "Khám phá gu phim của bạn"}</h1>
    <p>Chọn những gì bạn thích để nhận gợi ý phim phù hợp hơn. Bạn có thể thay đổi bất cứ lúc nào.</p>
    {error && <p role="alert">{error}</p>}
    {loading ? <p>Đang tải...</p> : <>
      {step === 1 ? <><h2>Chọn thể loại yêu thích</h2>
        <div className="preference-grid">{genres.map(g => {
          const id = g.id || g._id;
          const on = selected.includes(id);
          return <button key={id} type="button" aria-pressed={on} className={on ? "genre-choice selected" : "genre-choice"}
            onClick={() => setSelected(s => on ? s.filter(x => x !== id) : [...s, id])}>{g.name} <span>{on ? "✓" : "+"}</span></button>;
        })}</div>
      </> : <><h2>Thêm sở thích (tùy chọn)</h2>
        {[["actors","Diễn viên"],["directors","Đạo diễn"],["languages","Ngôn ngữ phim"]].map(([key,label]) =>
          <label className="preference-field" key={key}>{label}<input value={extra[key]} placeholder="Nhập tên, cách nhau bằng dấu phẩy" onChange={e => setExtra({ ...extra, [key]: e.target.value })} /></label>)}
      </>}
      <div className="preference-actions">
        <button disabled={busy} onClick={() => edit ? navigate("/account") : finish(true)}>{edit ? "Hủy" : "Bỏ qua"}</button>
        {step === 2 && <button disabled={busy} onClick={() => setStep(1)}>Quay lại</button>}
        <button className="preference-primary" disabled={busy || Boolean(error && !genres.length)} onClick={() => step === 1 ? setStep(2) : finish()}>{step === 1 ? "Tiếp tục" : busy ? "Đang lưu..." : "Xác nhận và lưu"}</button>
      </div>
    </>}
  </section></main>;
}

