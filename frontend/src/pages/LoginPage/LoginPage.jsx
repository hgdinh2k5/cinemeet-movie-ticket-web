import authStorage from "../../utils/authStorage.js";
import { useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { login } from "../../services/authService";
import { getApiErrorMessage } from "../../utils/apiError";
import { readRememberedLoginEmail, updateRememberedLoginEmail, requestBrowserPasswordSave } from "../../utils/loginCredentials";
import AuthLayout from "../../components/common/AuthLayout";
import UiIcon from "../../components/common/UiIcon";

const validateEmail = (email) => {
  const value = email.trim();
  if (!value) return "Vui lòng nhập email.";
  if (value.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) return "Email không đúng định dạng.";
  return "";
};

export default function LoginPage() {
  const navigate = useNavigate();
  const hasPendingBookingDraft = Boolean(sessionStorage.getItem("cinemax_pending_booking_draft"));
  const [formData, setFormData] = useState(() => {
    const email = readRememberedLoginEmail();
    return { email, password: "", rememberMe: Boolean(email) };
  });
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [fieldErrors, setFieldErrors] = useState({});
  const emailRef = useRef(null);
  const passwordRef = useRef(null);
  const submitting = useRef(false);

  const handleChange = (event) => {
    const { name, value, type, checked } = event.target;
    setFormData(prev => ({ ...prev, [name]: type === "checkbox" ? checked : value }));
    setFieldErrors(prev => ({ ...prev, [name]: "" }));
    setError("");
  };
  const handleSubmit = async (event) => {
    event.preventDefault();
    if (submitting.current) return;
    // Read the form itself as well as state so browser autofill is submitted.
    const values = new FormData(event.currentTarget);
    const email = String(values.get("email") || "").trim().toLowerCase();
    const password = String(values.get("password") || "");
    const rememberMe = values.has("rememberMe");
    const validationErrors = { email: validateEmail(email), password: password ? "" : "Vui lòng nhập mật khẩu." };
    if (validationErrors.email || validationErrors.password) {
      setFieldErrors(validationErrors);
      (validationErrors.email ? emailRef : passwordRef).current?.focus();
      return;
    }
    submitting.current = true; setLoading(true); setError("");
    try {
      const response = await login({ email, password });
      const user = response.data;
      if (!user?.token || !user?.id || !user?.role) {
        setError("Phản hồi đăng nhập không hợp lệ. Vui lòng thử lại."); return;
      }
      if (!["ADMIN", "STAFF", "CUSTOMER"].includes(user.role)) {
        authStorage.removeItem("token"); authStorage.removeItem("user");
        setError("Tài khoản không có quyền truy cập hợp lệ."); return;
      }
      authStorage.setItem("token", user.token);
      authStorage.setItem("user", JSON.stringify({ id: user.id, fullName: user.fullName, email: user.email, phoneNumber: user.phoneNumber, role: user.role }));
      updateRememberedLoginEmail(email, rememberMe);
      if (rememberMe) void requestBrowserPasswordSave({ email, password, fullName: user.fullName });
      if (user.role === "ADMIN") navigate("/admin", { replace: true });
      else if (user.role === "STAFF") navigate("/staff/combos", { replace: true });
      else navigate(user.preferenceSurveyStatus === "PENDING" ? "/preferences/onboarding" : "/", { replace: true });
    } catch (err) {
      const status = err.response?.status;
      if (!err.response) setError("Không thể kết nối tới máy chủ. Vui lòng kiểm tra kết nối và thử lại.");
      else if (status === 401) {
        authStorage.removeItem("token"); authStorage.removeItem("user");
        setError("Email hoặc mật khẩu không đúng.");
      } else if (status === 403) setError(getApiErrorMessage(err, "Tài khoản không được phép đăng nhập."));
      else if (status === 429) setError("Bạn đã thử đăng nhập quá nhiều lần. Vui lòng thử lại sau.");
      else if (status >= 500) setError("Máy chủ đang gặp sự cố. Vui lòng thử lại sau.");
      else setError(getApiErrorMessage(err, "Đăng nhập thất bại. Vui lòng thử lại."));
    } finally { submitting.current = false; setLoading(false); }
  };

  return <AuthLayout aside={
      <section className="cx-auth-story" aria-labelledby="login-story-title"><span className="cx-eyebrow">CHẠM VÀO ĐIỆN ẢNH</span>
        <h2 id="login-story-title">Phim hay đang chờ.<br /><em>Còn thiếu bạn thôi.</em></h2>
        <div className="cx-auth-cinema" aria-hidden="true"><div className="cx-auth-screen"><UiIcon name="film" /><span>MÀN ẢNH RỘNG<br /><strong>Những kết nối thật.</strong></span></div><div className="cx-auth-seats">{Array.from({ length: 10 }, (_, i) => <i key={i} />)}</div></div>
        <div className="cx-auth-perks"><span><UiIcon name="ticket" /> Đặt vé thuận tiện</span><span><UiIcon name="heart" /> Kết nối cùng CineMeet</span></div>
      </section>}>
      <section className="cx-auth-card" aria-labelledby="login-title"><header className="cx-auth-card-header"><span className="cx-eyebrow">TÀI KHOẢN CINEMAX</span><h1 id="login-title">Chào mừng trở lại.</h1><p>Đăng nhập để tiếp tục trải nghiệm của bạn.</p></header>
        {hasPendingBookingDraft && <div className="cx-auth-notice"><UiIcon name="ticket" /><p>Phiếu đặt vé từ trợ lý sẽ mở lại sau khi bạn đăng nhập để tiếp tục xác nhận.</p></div>}
        {error && <div className="cx-auth-error" role="alert">{error}</div>}
        <form id="cinemax-login" name="login" method="post" autoComplete="on" onSubmit={handleSubmit} noValidate aria-busy={loading}>
          <div className="cx-auth-field"><label htmlFor="login-email">Email</label><div className={`cx-auth-input${fieldErrors.email ? " is-invalid" : ""}`}><UiIcon name="mail" />
            <input ref={emailRef} id="login-email" data-testid="login-email" type="email" name="email" value={formData.email} onChange={handleChange}
              onBlur={e => setFieldErrors(prev => ({ ...prev, email: validateEmail(e.target.value) }))} placeholder="Nhập email của bạn" autoComplete="username" inputMode="email" autoCapitalize="none" spellCheck={false}
              maxLength={254} required disabled={loading} aria-invalid={Boolean(fieldErrors.email)} aria-describedby={fieldErrors.email ? "login-email-error" : undefined} /></div>
            {fieldErrors.email && <span className="cx-auth-field-error" id="login-email-error">{fieldErrors.email}</span>}</div>
          <div className="cx-auth-field"><label htmlFor="login-password">Mật khẩu</label><div className={`cx-auth-input${fieldErrors.password ? " is-invalid" : ""}`}><UiIcon name="lock" />
            <input ref={passwordRef} id="login-password" data-testid="login-password" type={showPassword ? "text" : "password"} name="password" value={formData.password} onChange={handleChange}
              onBlur={e => setFieldErrors(prev => ({ ...prev, password: e.target.value ? "" : "Vui lòng nhập mật khẩu." }))} placeholder="Nhập mật khẩu" autoComplete="current-password"
              maxLength={72} required disabled={loading} aria-invalid={Boolean(fieldErrors.password)} aria-describedby={fieldErrors.password ? "login-password-error" : undefined} />
            <button className="cx-auth-password-toggle" type="button" onClick={() => setShowPassword(value => !value)} disabled={loading} aria-label={showPassword ? "Ẩn mật khẩu" : "Hiện mật khẩu"} aria-pressed={showPassword} aria-controls="login-password"><UiIcon name={showPassword ? "eye-off" : "eye"} /></button></div>
            {fieldErrors.password && <span className="cx-auth-field-error" id="login-password-error">{fieldErrors.password}</span>}</div>
          <div className="cx-auth-options"><label className="cx-auth-remember" htmlFor="remember-me"><input type="checkbox" name="rememberMe" id="remember-me" checked={formData.rememberMe} onChange={handleChange} disabled={loading} /><span>Ghi nhớ mật khẩu</span></label><Link to="/info/contact">Quên mật khẩu?</Link></div>
          <button type="submit" id="login-submit" data-testid="login-submit" className="cx-auth-submit" disabled={loading}>{loading ? <><span className="cx-auth-progress" aria-hidden="true" /> Đang đăng nhập...</> : <>Đăng nhập <UiIcon name="arrow" /></>}</button>
        </form>
        <div className="cx-auth-register">Chưa có tài khoản? <Link to="/register">Đăng ký ngay <UiIcon name="right" /></Link></div>
      </section>
  </AuthLayout>;
}
