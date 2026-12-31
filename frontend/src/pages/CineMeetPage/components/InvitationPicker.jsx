import { useEffect, useMemo, useRef, useState } from "react";
import ChatIcon from "./ChatIcon";
import { normalizeId, sameId } from "../../../services/cineMeetIds";
import { DEFAULT_POSTER, getPosterUrl } from "../../../utils/movieUtils";

const timeZone = "Asia/Ho_Chi_Minh";
const dateKey = (value) => new Date(value).toLocaleDateString("vi-VN", { timeZone });
const formatDay = (value) => new Date(value).toLocaleDateString("vi-VN", { timeZone, weekday: "short", day: "2-digit", month: "2-digit" });
const formatTime = (value) => new Date(value).toLocaleTimeString("vi-VN", { timeZone, hour: "2-digit", minute: "2-digit" });
const searchable = (value) => String(value ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/đ/g, "d");
const steps = ["Chọn rạp", "Chọn phim", "Chọn suất chiếu"];

const moveRadioFocus = (event) => {
  if (!["ArrowDown", "ArrowUp", "ArrowLeft", "ArrowRight"].includes(event.key)) return;
  const options = [...event.currentTarget.querySelectorAll('[role="radio"]:not(:disabled)')];
  if (!options.length) return;
  event.preventDefault();
  const direction = ["ArrowDown", "ArrowRight"].includes(event.key) ? 1 : -1;
  const index = options.indexOf(document.activeElement);
  const next = options[(index + direction + options.length) % options.length];
  next.focus(); next.click();
};

export default function InvitationPicker({ showtimes, selectedId, onSelect, onSubmit, onCancel, busy, loading }) {
  const [step, setStep] = useState(0);
  const [cinemaId, setCinemaId] = useState("");
  const [movieId, setMovieId] = useState("");
  const [day, setDay] = useState("");
  const [query, setQuery] = useState("");
  const headingRef = useRef(null);
  useEffect(() => { headingRef.current?.focus(); }, [step]);

  const cinemas = useMemo(() => {
    const byId = new Map();
    for (const item of showtimes) {
      const id = normalizeId(item.cinemaId);
      if (!id || !item.movieId) continue;
      if (!byId.has(id)) byId.set(id, { id, name: item.cinemaName, movies: new Set() });
      byId.get(id).movies.add(normalizeId(item.movieId));
    }
    return [...byId.values()].sort((a, b) => a.name.localeCompare(b.name, "vi"));
  }, [showtimes]);
  const cinema = cinemas.find(item => sameId(item.id, cinemaId));
  const movies = useMemo(() => {
    const byId = new Map();
    for (const item of showtimes) {
      if (!sameId(item.cinemaId, cinemaId) || !item.movieId) continue;
      const id = normalizeId(item.movieId);
      if (!byId.has(id)) byId.set(id, { id, title: item.movieTitle, poster: item.moviePosterUrl, duration: item.movieDuration });
    }
    return [...byId.values()].sort((a, b) => a.title.localeCompare(b.title, "vi"));
  }, [showtimes, cinemaId]);
  const movie = movies.find(item => sameId(item.id, movieId));
  const schedule = useMemo(() => showtimes.filter(item => sameId(item.cinemaId, cinemaId) && sameId(item.movieId, movieId))
    .sort((a, b) => new Date(a.startTime) - new Date(b.startTime) || String(a.roomName ?? "").localeCompare(String(b.roomName ?? ""), "vi")),
  [showtimes, cinemaId, movieId]);
  const days = [...new Map(schedule.map(item => [dateKey(item.startTime), item.startTime])).entries()];
  const activeDay = days.some(([key]) => key === day) ? day : days[0]?.[0];
  const slots = schedule.filter(item => dateKey(item.startTime) === activeDay);
  const selected = slots.find(item => sameId(item.id, selectedId));
  const filteredCinemas = cinemas.filter(item => searchable(item.name).includes(searchable(query.trim())));
  const filteredMovies = movies.filter(item => searchable(item.title).includes(searchable(query.trim())));
  const goTo = (next) => { setQuery(""); setStep(next); };
  const chooseCinema = (id) => {
    setCinemaId(id); setMovieId(""); setDay(""); onSelect(""); goTo(1);
  };
  const chooseMovie = (id) => { setMovieId(id); setDay(""); onSelect(""); goTo(2); };

  return <div className="cm-invite-picker">
    <ol className="cm-invite-steps" aria-label="Các bước chọn buổi xem">
      {steps.map((label, index) => <li key={label} className={step === index ? "is-current" : step > index ? "is-done" : ""}>
        <button type="button" disabled={busy || (index > 0 && !cinema) || (index > 1 && !movie)}
          aria-current={step === index ? "step" : undefined} onClick={() => goTo(index)}>
          <span aria-hidden="true">{step > index ? <ChatIcon name="check" /> : index + 1}</span><strong>{label}</strong>
        </button>
      </li>)}
    </ol>
    <div className="cm-plan-heading"><span className="cm-overline">BUỔI XEM CỦA HAI BẠN</span>
      <h4 ref={headingRef} tabIndex={-1}>{steps[step]}</h4>
      {cinema && step > 0 ? <p className="cm-invite-selection"><ChatIcon name="cinema" /><span>{cinema.name}{movie && step > 1 ? <> · <strong>{movie.title}</strong></> : null}</span></p> : null}
    </div>

    {step < 2 ? <label className="cm-showtime-search"><ChatIcon name="search" />
      <input aria-label={step === 0 ? "Tìm rạp" : "Tìm phim"} placeholder={step === 0 ? "Tìm tên rạp…" : "Tìm phim tại rạp này…"}
        value={query} onChange={event => setQuery(event.target.value)} disabled={busy || loading} />
    </label> : null}

    {loading ? <p className="cm-inline-empty" role="status">Đang tải lịch chiếu…</p> : step === 0 ?
      <div className="cm-showtime-results cm-invite-options" role="group" aria-label="Rạp chiếu">
        {filteredCinemas.map(item => <button key={item.id} data-testid={`cinemeet-cinema-${item.id}`} type="button"
          className="cm-showtime-option cm-cinema-option" disabled={busy} onClick={() => chooseCinema(item.id)}>
          <span className="cm-cinema-symbol"><ChatIcon name="cinema" /></span><span className="cm-showtime-copy"><strong>{item.name}</strong>
            <span>{item.movies.size} phim có lịch chiếu</span></span><ChatIcon name="chevron-right" />
        </button>)}
        {!filteredCinemas.length ? <p className="cm-inline-empty">{cinemas.length ? "Không tìm thấy rạp phù hợp." : "Hiện chưa có rạp có lịch chiếu khả dụng."}</p> : null}
      </div> : step === 1 ?
      <div className="cm-showtime-results cm-invite-options" role="group" aria-label="Phim tại rạp đã chọn">
        {filteredMovies.map(item => <button key={item.id} data-testid={`cinemeet-movie-${item.id}`} type="button"
          className="cm-showtime-option cm-movie-option" disabled={busy} onClick={() => chooseMovie(item.id)}>
          <span className="cm-showtime-poster"><img src={getPosterUrl(item.poster)} alt="" loading="lazy"
            onError={event => { event.currentTarget.src = DEFAULT_POSTER; }} /></span>
          <span className="cm-showtime-copy"><strong>{item.title}</strong>{item.duration ? <span>{item.duration} phút</span> : null}</span><ChatIcon name="chevron-right" />
        </button>)}
        {!filteredMovies.length ? <p className="cm-inline-empty">{movies.length ? "Không tìm thấy phim phù hợp." : "Rạp này chưa có phim có lịch chiếu khả dụng."}</p> : null}
      </div> : <>
        <div className="cm-invite-dates" role="group" aria-label="Ngày chiếu">
          {days.map(([key, value]) => <button key={key} type="button" aria-pressed={key === activeDay} disabled={busy}
            className={key === activeDay ? "is-selected" : ""} onClick={() => { setDay(key); onSelect(""); }}>{formatDay(value)}</button>)}
        </div>
        <div className="cm-invite-slots" data-testid="cinemeet-showtime-select" role="radiogroup" aria-label="Suất chiếu" onKeyDown={moveRadioFocus}>
          {slots.map((item, index) => <button key={item.id} type="button" role="radio" data-testid={`cinemeet-showtime-${item.id}`}
            aria-label={`${formatTime(item.startTime)} · ${item.roomName || "Phòng chiếu"}`}
            aria-checked={sameId(item.id, selectedId)} tabIndex={sameId(item.id, selectedId) || (!selected && index === 0) ? 0 : -1}
            className={`cm-invite-slot ${sameId(item.id, selectedId) ? "is-selected" : ""}`} disabled={busy}
            onClick={() => onSelect(item.id)}><strong>{formatTime(item.startTime)}</strong><span>{item.roomName || "Phòng chiếu"}</span>
            {Number(item.basePrice) > 0 ? <small>{Number(item.basePrice).toLocaleString("vi-VN")} đ</small> : null}
          </button>)}
          {!slots.length ? <p className="cm-inline-empty">Hiện chưa có suất chiếu khả dụng cho phim này tại rạp đã chọn.</p> : null}
        </div>
      </>}

    <div className="cm-invite-footer">
      {step === 2 ? <>
        {selected ? <p><strong>{movie?.title}</strong><br />{cinema?.name} · {formatDay(selected.startTime)} · {formatTime(selected.startTime)} · {selected.roomName}</p> : null}
        <button data-testid="cinemeet-invitation-submit" type="button" className="cm-button cm-button-primary"
          disabled={!selected || busy || loading} onClick={onSubmit}><ChatIcon name="send" />{busy ? "Đang gửi…" : "Gửi lời mời"}</button>
      </> : null}
      {step > 0 ? <button type="button" className="cm-button cm-button-secondary" onClick={() => goTo(step - 1)} disabled={busy}>Quay lại</button> : null}
      <button type="button" className="cm-button cm-button-quiet" onClick={onCancel} disabled={busy}>Quay lại trò chuyện</button>
    </div>
  </div>;
}
