import { findOrphanSeats } from "../../utils/seatSelectionRules.js";
import SeatRulesGuide from "../../components/booking/SeatRulesGuide";
import { notify } from "../../utils/feedback.js";
import authStorage from "../../utils/authStorage.js";
import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import Header from '../../components/layout/Header';
import Footer from '../../components/layout/Footer';
import FilmCard from '../../components/movie/FilmCard';
import UiIcon from '../../components/common/UiIcon';
import { uniqueLabels } from '../../utils/displayLabels';
import { getCitiesWithShowtimes, getCinemasAndShowtimes, getShowtimeSeats, checkout } from '../../services/bookingService';
import { getMovieById, getNowShowing, getHomeMovies } from '../../services/movieService';
import { getApplicableVouchers } from '../../services/voucherService';
import { getActiveCombos } from '../../services/comboService';
import { DEFAULT_POSTER, formatDuration, getPosterUrl, getAgeRatingLabel } from '../../utils/movieUtils';
import { calculateSeatsTotal, getSeatPrice } from '../../utils/seatPricing';
import './BookingPage.css';

export default function BookingPage() {
  const { movieId: routeMovieId } = useParams();
  const navigate = useNavigate();

  // Active movie ID (from URL param or user selection)
  const [selectedMovieId, setSelectedMovieId] = useState(routeMovieId || null);

  // List of movies available for booking
  const [availableMovies, setAvailableMovies] = useState([]);
  const [loadingMovies, setLoadingMovies] = useState(false);
  const [movieListError, setMovieListError] = useState('');
  const [movieListRetry, setMovieListRetry] = useState(0);
  const [movieSearchTerm, setMovieSearchTerm] = useState('');

  // State for step management: 1 (Lịch & Rạp), 2 (Ghế), 3 (Combo), 4 (Thanh toán)
  const [step, setStep] = useState(1);

  // State for selected Movie details
  const [movie, setMovie] = useState(null);
  const [loadingMovie, setLoadingMovie] = useState(false);

  // --- Step 1 States ---
  const [dates, setDates] = useState([]);
  const [selectedDate, setSelectedDate] = useState('');
  const [cities, setCities] = useState([]);
  const [selectedCity, setSelectedCity] = useState('');
  const [cinemas, setCinemas] = useState([]);
  const [selectedShowtime, setSelectedShowtime] = useState(null);

  // --- Step 2 States ---
  const [seats, setSeats] = useState([]);
  const [bookedSeatIds, setBookedSeatIds] = useState([]);
  const [selectedSeats, setSelectedSeats] = useState([]);

  // --- Step 3 States (Combos) ---
  const [combos, setCombos] = useState([]);
  const [selectedCombos, setSelectedCombos] = useState({}); // { comboId: quantity }

  // --- Step 4 States ---
  const [voucherCode, setVoucherCode] = useState('');
  const [applicableVouchers, setApplicableVouchers] = useState([]);
  const [isProcessing, setIsProcessing] = useState(false);

  // Sync route param with state
  useEffect(() => {
    setSelectedMovieId(routeMovieId || null);
  }, [routeMovieId]);

  // 1. Fetch available movies (NOW_SHOWING)
  useEffect(() => {
    if (selectedMovieId) return;

    const fetchAvailableMovies = async () => {
      setLoadingMovies(true);
      setMovieListError('');
      try {
        let list = [];
        try {
          const res = await getNowShowing();
          list = res.data || [];
        } catch (e) {
          console.warn("getNowShowing failed, trying getHomeMovies", e);
        }
        if (!list || list.length === 0) {
          const homeRes = await getHomeMovies();
          list = homeRes.data?.nowShowing || [];
        }
        setAvailableMovies(list);
      } catch (err) {
        setMovieListError(err.response?.data?.message || "Không tải được danh sách phim. Vui lòng thử lại.");
      } finally {
        setLoadingMovies(false);
      }
    };

    fetchAvailableMovies();
  }, [movieListRetry, selectedMovieId]);

  // 2. Initialize Dates for booking (Vietnam timezone +07:00)
  useEffect(() => {
    const next7Days = Array.from({ length: 7 }).map((_, i) => {
      const shifted = new Date(Date.now() + (i * 24 + 7) * 60 * 60 * 1000);
      return shifted.toISOString().split('T')[0];
    });
    setDates(next7Days);
    setSelectedDate(next7Days[0]);
  }, []);

  // 3. Fetch selected movie details when selectedMovieId changes
  useEffect(() => {
    if (!selectedMovieId) {
      setMovie(null);
      return;
    }

    setLoadingMovie(true);
    getMovieById(selectedMovieId)
      .then(res => {
        setMovie(res.data);
        setStep(1);
        setSelectedShowtime(null);
        setSelectedSeats([]);
        setSelectedCombos({});
        setVoucherCode('');
      })
      .catch(err => {
        console.error("Lỗi tải thông tin phim:", err);
        setSelectedMovieId(null);
      })
      .finally(() => {
        setLoadingMovie(false);
      });
  }, [selectedMovieId]);

  // 4. Fetch applicable vouchers when entering step 4
  useEffect(() => {
    if (step === 4) {
      const originalPrice = calculateTotal();
      const ticketCount = selectedSeats.length;
      getApplicableVouchers(originalPrice, ticketCount)
        .then(res => setApplicableVouchers(res.data))
        .catch(console.error);
    }
  }, [step, selectedSeats, selectedCombos]);

  // 5. Fetch combos when entering step 3
  useEffect(() => {
    if (step === 3 && combos.length === 0) {
      getActiveCombos().then(setCombos).catch(console.error);
    }
  }, [step]);

  // 6. Fetch Cities when Date changes
  useEffect(() => {
    if (selectedMovieId && selectedDate) {
      getCitiesWithShowtimes(selectedMovieId, selectedDate)
        .then(res => {
          setCities(res || []);
          if (res && res.length > 0) setSelectedCity(res[0]);
          else {
            setSelectedCity('');
            setCinemas([]);
          }
        })
        .catch(console.error);
    }
  }, [selectedMovieId, selectedDate]);

  // 7. Fetch Cinemas when City changes
  useEffect(() => {
    if (selectedMovieId && selectedDate && selectedCity) {
      getCinemasAndShowtimes(selectedMovieId, selectedCity, selectedDate)
        .then(setCinemas)
        .catch(console.error);
    } else {
      setCinemas([]);
    }
  }, [selectedMovieId, selectedDate, selectedCity]);

  // 8. Fetch Seats when Showtime is selected & go to Step 2
  const handleSelectShowtime = async (showtime) => {
    setSelectedShowtime(showtime);
    try {
      const res = await getShowtimeSeats(showtime.id);
      setSeats(res.seats || res.allSeats || []);
      setBookedSeatIds(res.bookedSeatIds || []);
      setSelectedSeats([]); // reset selection
      setSelectedCombos({}); // reset combos
      setStep(2);
    } catch (err) {
      console.error(err);
      notify('Không tải được sơ đồ ghế.', { tone: 'error' });
    }
  };

  // 9. Handle Seat Selection
  const toggleSeat = (seat) => {
    if (bookedSeatIds.includes(seat.id)) return; // Không cho chọn ghế đã đặt

    setSelectedSeats(prev => {
      const isSelected = prev.find(s => s.id === seat.id);
      if (isSelected) {
        return prev.filter(s => s.id !== seat.id);
      } else {
        return [...prev, seat];
      }
    });
  };

  const continueWithSeats = () => {
    const orphans = findOrphanSeats(seats, selectedSeats.map(s => s.id), bookedSeatIds);
    if (orphans.length) {
      notify('Vui lòng chọn thêm hoặc đổi ghế để không chừa ghế lẻ: ' + orphans.join(', '), { tone: 'info' });
      return;
    }
    setStep(3);
  };

  const calculateTotal = () => {
    if (!selectedShowtime) return 0;
    let total = calculateSeatsTotal(selectedShowtime, selectedSeats);
    
    // Add combo prices
    combos.forEach(c => {
      if (selectedCombos[c.id]) {
        total += c.price * selectedCombos[c.id];
      }
    });

    return total;
  };

  const handleComboChange = (comboId, delta) => {
    setSelectedCombos(prev => {
      const current = prev[comboId] || 0;
      const next = current + delta;
      if (next < 0 || next > 10) return prev; // Limit max 10
      return { ...prev, [comboId]: next };
    });
  };

  // 10. Handle Checkout
  const handleCheckout = async () => {
    if (selectedSeats.length === 0) {
      notify('Vui lòng chọn ít nhất một ghế.', { tone: 'info' });
      return;
    }
    
    setIsProcessing(true);
    try {
      const currentUser = JSON.parse(authStorage.getItem("user") || "{}");
      if (!currentUser.id) {
        notify("Vui lòng đăng nhập để tiếp tục thanh toán.", { tone: "info" });
        navigate("/login");
        return;
      }
      const customerId = currentUser.id;

      const comboList = Object.entries(selectedCombos)
        .filter(([_, qty]) => qty > 0)
        .map(([id, qty]) => ({ comboId: id, quantity: qty }));

      const requestPayload = {
        customerId: customerId, 
        showtimeId: selectedShowtime.id,
        seatIds: selectedSeats.map(s => s.id),
        voucherCode: voucherCode.trim() !== '' ? voucherCode : null,
        combos: comboList
      };

      const res = await checkout(requestPayload);
      if (res.paymentUrl) {
        window.location.href = res.paymentUrl;
      }
    } catch (err) {
      console.error(err);
      notify(err.response?.data?.message || 'Có lỗi xảy ra khi thanh toán.', { tone: 'error' });
    } finally {
      setIsProcessing(false);
    }
  };

  // Seat Map helper
  const renderSeatMap = () => {
    const rowMap = {};
    seats.forEach(seat => {
      if (!rowMap[seat.rowLabel]) rowMap[seat.rowLabel] = [];
      rowMap[seat.rowLabel].push(seat);
    });

    const sortedRows = Object.keys(rowMap).sort();

    return (
      <div className="seat-map-container">
        <div className="screen-indicator">MÀN HÌNH</div>
        <div className="seat-grid">
          {sortedRows.map(row => (
            <div key={row} className="seat-row">
              <span className="row-label">{row}</span>
              {rowMap[row]
                .sort((a, b) => a.columnNumber - b.columnNumber)
                .map(seat => {
                  const isBooked = bookedSeatIds.includes(seat.id);
                  const isSelected = selectedSeats.some(s => s.id === seat.id);
                  
                  let seatClass = 'seat';
                  if (isBooked) seatClass += ' booked';
                  else if (isSelected) seatClass += ' selected';
                  else {
                    if (seat.seatType === 'VIP') seatClass += ' vip';
                    else if (seat.seatType === 'COUPLE' || seat.seatType === 'SWEETBOX') seatClass += ' sweetbox';
                    else seatClass += ' regular';
                  }

                  const seatPrice = getSeatPrice(selectedShowtime, seat);

                  return (
                    <button
                      key={seat.id}
                      data-testid={`seat-${seat.rowLabel}${seat.columnNumber}`}
                      aria-label={`Ghế ${seat.rowLabel}${seat.columnNumber}`}
                      title={`${seat.rowLabel}${seat.columnNumber} · ${seatPrice.toLocaleString('vi-VN')} đ`}
                      className={seatClass}
                      onClick={() => toggleSeat(seat)}
                      disabled={isBooked}
                    >
                      {seat.columnNumber}
                    </button>
                  );
                })}
              <span className="row-label">{row}</span>
            </div>
          ))}
        </div>
        
        <div className="seat-legend">
          <div className="legend-item">
            <span className="seat regular"></span> Thường ({getSeatPrice(selectedShowtime, 'STANDARD').toLocaleString('vi-VN')}đ)
          </div>
          <div className="legend-item">
            <span className="seat vip"></span> Cao cấp ({getSeatPrice(selectedShowtime, 'VIP').toLocaleString('vi-VN')}đ)
          </div>
          <div className="legend-item">
            <span className="seat sweetbox"></span> Ghế đôi ({getSeatPrice(selectedShowtime, 'COUPLE').toLocaleString('vi-VN')}đ)
          </div>
          <div className="legend-item"><span className="seat selected"></span> Đang chọn</div>
          <div className="legend-item"><span className="seat booked"></span> Đã bán</div>
        </div>
      </div>
    );
  };

  // Filter movies for selection view
  const filteredMovies = availableMovies.filter(m => {
    if (!movieSearchTerm) return true;
    const term = movieSearchTerm.toLowerCase();
    return (
      m.title?.toLowerCase().includes(term) ||
      (m.genre || uniqueLabels(m.genres || []).join(' ')).toLowerCase().includes(term)
    );
  });

  return (
    <div className="booking-page-wrapper cx-page cx-booking">
      <Header />

      <main className="booking-page cx-container">
        {/* --- VIEW 1: WHEN NO MOVIE IS SELECTED -> DISPLAY MOVIES AVAILABLE FOR BOOKING --- */}
        {loadingMovie && selectedMovieId ? <div className="cx-state" role="status"><UiIcon name="film" /><p>Đang tải thông tin phim...</p></div> : !selectedMovieId || !movie ? (
          <section className="movie-selection-container">
            <div className="cx-booking-heading">
              <div><span className="cx-eyebrow"><UiIcon name="ticket" /> MỘT BUỔI XEM ĐÁNG NHỚ</span>
                <h1>Chọn phim. Chọn chỗ. <em>Thưởng thức.</em></h1>
                <p>Tìm bộ phim bạn muốn xem, chọn suất chiếu và giữ chỗ yêu thích.</p></div>
              <label className="cx-booking-search"><span>Tìm phim đang chiếu</span><div><UiIcon name="search" /><input type="search"
                placeholder="Tên phim hoặc thể loại..." value={movieSearchTerm} onChange={(e) => setMovieSearchTerm(e.target.value)} /></div></label>
            </div>
            {movieListError && <div className="cx-alert" role="alert"><span>{movieListError}</span><button className="cx-button" onClick={() => setMovieListRetry(n => n + 1)}>Thử lại</button></div>}
            <div className="cx-booking-list-label"><h2>Phim đang chiếu</h2>{!loadingMovies && !movieListError && <span>{filteredMovies.length} bộ phim</span>}</div>
            {loadingMovies ? (
              <div className="loading-state-box cx-state" role="status">
                <UiIcon name="film" />
                <p>Đang tải danh sách phim có thể đặt vé...</p>
              </div>
            ) : movieListError ? null : filteredMovies.length > 0 ? (
              <div className="available-movies-grid">
                {filteredMovies.map(m => <FilmCard key={m.id} movie={m} bookingLabel="Chọn suất chiếu" />)}
              </div>
            ) : (
              <div className="no-movies-found cx-state">
                
                <h3>Không tìm thấy phim phù hợp</h3>
                <p>Vui lòng thử tìm kiếm với từ khóa khác hoặc quay lại trang chủ.</p>
                <button className="cx-button cx-button-secondary" onClick={() => setMovieSearchTerm('')}>
                  Xóa bộ lọc tìm kiếm
                </button>
              </div>
            )}
          </section>
        ) : (
          /* --- VIEW 2: WHEN A MOVIE IS SELECTED -> SHOW BOOKING STEPS --- */
          <>
            {/* Header info of the selected movie */}
            <div className="booking-header">
              <div className="booking-header-inner">
                <div className="booking-header-poster-wrap">
                  <img
                    src={getPosterUrl(movie.posterUrl || movie.images || movie.image)}
                    alt={movie.title}
                    className="booking-header-poster"
                    onError={(e) => { e.target.src = DEFAULT_POSTER; }}
                  />
                </div>
                <div className="booking-header-info">
                  <span className="booking-status-tag">ĐẶT VÉ TẠI CINEMAX</span>
                  <h1>{movie.title}</h1>
                  <p className="booking-meta">
                    <span>{formatDuration(movie.duration)}</span>
                    <span> {movie.genre || uniqueLabels(movie.genres || []).join(' · ') || 'Phim chiếu rạp'}</span>
                    {movie.ageRestriction && <span> {getAgeRatingLabel(movie.ageRestriction)}</span>}
                  </p>
                </div>
              </div>
            </div>

            <ol className="cx-booking-progress" aria-label="Các bước đặt vé">
              {['Suất chiếu', 'Chỗ ngồi', 'Bắp & nước', 'Thanh toán'].map((label, i) => <li key={label} className={step === i + 1 ? 'is-current' : step > i + 1 ? 'is-complete' : ''} aria-current={step === i + 1 ? 'step' : undefined}>
                <span>{step > i + 1 ? <UiIcon name="check" /> : i + 1}</span><strong>{label}</strong></li>)}
            </ol>

            {/* Step 1: Chọn ngày & rạp & Suất chiếu */}
            {step === 1 && (
              <div className="booking-step step-1">
                <div className="step-header">
                  <h3>Chọn ngày & rạp</h3>
                </div>

                <div className="date-selector">
                  {dates.map(dateStr => {
                    const d = new Date(dateStr);
                    return (
                      <button 
                        key={dateStr} 
                        data-testid={`booking-date-${dateStr}`}
                        data-date={dateStr}
                        className={`date-btn ${selectedDate === dateStr ? 'active' : ''}`}
                        onClick={() => setSelectedDate(dateStr)}
                      >
                        <span className="month">Tháng {d.getMonth() + 1}</span>
                        <span className="day">{d.getDate()}</span>
                        <span className="dow">{d.toLocaleDateString('vi-VN', { weekday: 'short' })}</span>
                      </button>
                    );
                  })}
                </div>

                {cities.length > 0 ? (
                  <div className="city-selector">
                    {cities.map(city => (
                      <button
                        key={city}
                        data-testid="booking-city"
                        className={`city-btn ${selectedCity === city ? 'active' : ''}`}
                        onClick={() => setSelectedCity(city)}
                      >
                         {city}
                      </button>
                    ))}
                  </div>
                ) : (
                  <p className="no-data">Không có lịch chiếu nào cho phim này trong ngày đã chọn.</p>
                )}

                {cinemas.length > 0 && (
                  <div className="cinema-list">
                    {cinemas.map(c => (
                      <div key={c.cinema.id} className="cinema-item">
                        <h4>{c.cinema.name}</h4>
                        {(c.cinema.address || c.cinema.city || c.cinema.area) && (
                          <p className="cinema-address">
                             {[c.cinema.address, c.cinema.city || c.cinema.area].filter(Boolean).join(', ')}
                          </p>
                        )}
                        <div className="showtime-grid">
                          {c.showtimes.map(st => {
                            const timeStr = new Date(st.startTime).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
                            return (
                              <button 
                                key={st.id} 
                                data-testid={`showtime-${st.id}`}
                                className="showtime-btn"
                                onClick={() => handleSelectShowtime(st)}
                              >
                                {timeStr}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Step 2: Chọn Ghế */}
            {step === 2 && (
              <div className="booking-step step-2">
                <div className="step-header">
                  <button className="back-btn" onClick={() => setStep(1)}>← Chọn lại suất chiếu</button>
                  <h3>Chọn chỗ ngồi</h3>
                </div>
                
                {renderSeatMap()}
                  <SeatRulesGuide />

                <div className="booking-summary-bar">
                  <div className="summary-info">
                    <p><strong>Rạp:</strong> {selectedShowtime?.cinemaName} - {selectedShowtime?.roomName}</p>
                    <p><strong>Suất chiếu:</strong> {new Date(selectedShowtime?.startTime).toLocaleString('vi-VN')}</p>
                    <p><strong>Ghế đã chọn:</strong> {selectedSeats.map(s => `${s.rowLabel}${s.columnNumber}`).join(', ') || 'Chưa chọn'}</p>
                    <h3 className="total-price">Tổng tiền: {calculateTotal().toLocaleString('vi-VN')} VNĐ</h3>
                  </div>
                  <button 
                    id="booking-next"
                    data-testid="booking-next"
                    className="btn btn-primary next-btn" 
                    disabled={selectedSeats.length === 0}
                    onClick={continueWithSeats}
                  >
                    Tiếp tục chọn bắp & nước →
                  </button>
                </div>
              </div>
            )}

            {/* Step 3: Chọn Combo Bắp Nước */}
            {step === 3 && (
              <div className="booking-step step-3">
                <div className="step-header">
                  <button className="back-btn" onClick={() => setStep(2)}>← Chọn lại ghế</button>
                  <h3>Bắp & nước cho buổi xem</h3>
                </div>

                <div className="combo-list">
                  {combos.map(combo => (
                    <div key={combo.id} className="combo-item">
                      {combo.imageUrl && (
                        <img src={combo.imageUrl} alt={combo.name} className="combo-image" />
                      )}
                      <div className="combo-info">
                        <h4>{combo.name}</h4>
                        <p>{combo.description}</p>
                        <p className="combo-price">{combo.price.toLocaleString('vi-VN')} VNĐ</p>
                      </div>
                      <div className="combo-quantity-controls">
                        <button aria-label={`Giảm số lượng ${combo.name}`} disabled={!selectedCombos[combo.id]} onClick={() => handleComboChange(combo.id, -1)}>-</button>
                        <span>{selectedCombos[combo.id] || 0}</span>
                        <button aria-label={`Tăng số lượng ${combo.name}`} disabled={selectedCombos[combo.id] >= 10} onClick={() => handleComboChange(combo.id, 1)}>+</button>
                      </div>
                    </div>
                  ))}
                </div>

                <div className="booking-summary-bar">
                  <div className="summary-info">
                    <h3 className="total-price">Tổng tiền: {calculateTotal().toLocaleString('vi-VN')} VNĐ</h3>
                  </div>
                  <button 
                    className="btn btn-primary next-btn" 
                    onClick={() => setStep(4)}
                  >
                    Tiếp tục thanh toán →
                  </button>
                </div>
              </div>
            )}

            {/* Step 4: Thanh toán */}
            {step === 4 && (
              <div className="booking-step step-4">
                <div className="step-header">
                  <button className="back-btn" onClick={() => setStep(3)}>← Chọn lại Bắp Nước</button>
                  <h3>Xác nhận & thanh toán</h3>
                </div>

                <div className="checkout-card">
                  <h4>Thông tin đơn đặt vé</h4>
                  <div className="checkout-details">
                    <p><strong>Phim:</strong> {movie?.title}</p>
                    <p><strong>Rạp:</strong> {selectedShowtime?.cinemaName} - {selectedShowtime?.roomName}</p>
                    <p><strong>Suất chiếu:</strong> {new Date(selectedShowtime?.startTime).toLocaleString('vi-VN')}</p>
                    <p><strong>Ghế:</strong> {selectedSeats.map(s => `${s.rowLabel}${s.columnNumber}`).join(', ')}</p>
                    {Object.keys(selectedCombos).length > 0 && (
                      <p><strong>Bắp Nước:</strong> {
                        combos.filter(c => selectedCombos[c.id] > 0)
                              .map(c => `${c.name} x${selectedCombos[c.id]}`)
                              .join(', ') || 'Không chọn'
                      }</p>
                    )}
                    <p><strong>Tạm tính:</strong> {calculateTotal().toLocaleString('vi-VN')} VNĐ</p>
                  </div>

                  <div className="voucher-section">
                    <label>Mã Ưu Đãi (Mã giảm giá):</label>
                    <div className="voucher-input-group">
                      <input 
                        type="text" 
                        value={voucherCode} 
                        onChange={e => setVoucherCode(e.target.value)} 
                        placeholder="Nhập mã giảm giá (nếu có)"
                      />
                    </div>
                    <small className="text-muted">Tổng tiền thực tế sẽ được áp dụng trực tiếp qua cổng thanh toán VNPay.</small>
                    
                    {applicableVouchers.length > 0 && (
                      <div className="voucher-suggestions">
                        <p className="voucher-suggestions-title">Mã giảm giá khả dụng cho đơn hàng này:</p>
                        <div className="voucher-list">
                          {applicableVouchers.map(v => (
                            <div key={v.id} className="voucher-suggestion-item">
                              <div className="voucher-info">
                                <strong>{v.code}</strong> - {v.decoratorDescription || v.description}
                              </div>
                              <button 
                                className="btn-apply-voucher" 
                                onClick={() => setVoucherCode(v.code)}
                              >
                                Áp dụng
                              </button>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="checkout-actions">
                    <button 
                      className="btn btn-vnpay" 
                      onClick={handleCheckout}
                      disabled={isProcessing}
                    >
                      {isProcessing ? 'Đang kết nối VNPay...' : 'THANH TOÁN QUA VNPAY'}
                    </button>
                  </div>
                </div>
              </div>
            )}
          </>
        )}
      </main>

      <Footer />
    </div>
  );
}
