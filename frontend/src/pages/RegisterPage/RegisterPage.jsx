import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import AuthLayout from "../../components/common/AuthLayout";
import CinemaBrand from "../../components/common/CinemaBrand";
import UiIcon from "../../components/common/UiIcon";
import "./RegisterPage.css";
import { register, login } from "../../services/authService";
import { storeLogin } from "../../services/preferenceService";
import { getApiErrorMessage } from "../../utils/apiError";

const normalizePhoneNumber = (phone) => {
  const value = phone.trim();
  if (value.startsWith("+84")) return `0${value.slice(3)}`;
  if (value.startsWith("84") && value.length === 11) return `0${value.slice(2)}`;
  return value;
};

// Kiểm tra định dạng số điện thoại hợp lệ (phải gồm 10 chữ số bắt đầu bằng 0 hoặc định dạng +84)
const validatePhoneNumber = (phone) => {
  if (!phone || !phone.trim()) return "Số điện thoại không được để trống.";
  const normalized = normalizePhoneNumber(phone);
  if (!/^0[0-9]{9}$/.test(normalized)) {
    return "Số điện thoại không đúng định dạng (phải gồm 10 chữ số bắt đầu bằng số 0).";
  }
  return "";
};

// Kiểm tra định dạng email hợp lệ
const validateEmail = (email) => {
  if (!email || !email.trim()) return "Email không được để trống.";
  const value = email.trim();
  if (value.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) {
    return "Email không đúng định dạng.";
  }
  return "";
};

const validateFullName = (fullName) => {
  const value = fullName.trim();
  if (!value) return "Họ và tên không được để trống.";
  if (value.length < 2 || value.length > 100) return "Họ và tên phải từ 2 đến 100 ký tự.";
  return "";
};

const validatePassword = (password) => {
  if (!password) return "Mật khẩu không được để trống.";
  if (password.length < 8) return "Mật khẩu phải có ít nhất 8 ký tự.";
  if (new TextEncoder().encode(password).length > 72) return "Mật khẩu không được vượt quá 72 ký tự.";
  if (!/[a-z]/.test(password) || !/[A-Z]/.test(password) || !/\d/.test(password)) {
    return "Mật khẩu phải có ít nhất 1 chữ hoa, 1 chữ thường và 1 chữ số.";
  }
  return "";
};

export default function RegisterPage() {
  const navigate = useNavigate();
  const hasPendingBookingDraft = Boolean(sessionStorage.getItem("cinemax_pending_booking_draft"));
  const [formData, setFormData] = useState({
    fullName: "",
    phone: "",
    email: "",
    password: "",
    confirmPassword: "",
  });

  const [visiblePasswords, setVisiblePasswords] = useState({ password: false, confirmPassword: false });
  const [phoneError, setPhoneError] = useState("");
  const [emailError, setEmailError] = useState("");
  const [fullNameError, setFullNameError] = useState("");
  const [passwordError, setPasswordError] = useState("");
  const [confirmPasswordError, setConfirmPasswordError] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const handleChange = (e) => {
    const { name, value } = e.target;

    setFormData((prev) => ({
      ...prev,
      [name]: value,
    }));

    if (name === "phone") {
      if (value.trim().length > 0) {
        setPhoneError(validatePhoneNumber(value));
      } else {
        setPhoneError("");
      }
      setError("");
      return;
    }

    if (name === "email") {
      if (emailError) {
        setEmailError("");
      }
      setError("");
      return;
    }

    if (name === "fullName" && fullNameError) setFullNameError("");
    if (name === "password") {
      if (passwordError) setPasswordError("");
      if (confirmPasswordError) setConfirmPasswordError("");
    }
    if (name === "confirmPassword" && confirmPasswordError) setConfirmPasswordError("");

    setError("");
  };

  const handlePhoneBlur = () => {
    if (!formData.phone.trim()) {
      setPhoneError("Vui lòng nhập số điện thoại.");
    } else {
      setPhoneError(validatePhoneNumber(formData.phone));
    }
  };

  const handleEmailBlur = () => {
    if (!formData.email.trim()) {
      setEmailError("Vui lòng nhập email.");
    } else {
      setEmailError(validateEmail(formData.email));
    }
  };

  const handleFullNameBlur = () => setFullNameError(validateFullName(formData.fullName));
  const handlePasswordBlur = () => setPasswordError(validatePassword(formData.password));
  const handleConfirmPasswordBlur = () => {
    if (!formData.confirmPassword) {
      setConfirmPasswordError("Vui lòng xác nhận mật khẩu.");
    } else if (formData.password !== formData.confirmPassword) {
      setConfirmPasswordError("Mật khẩu xác nhận không khớp.");
    } else {
      setConfirmPasswordError("");
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    const fullNameValidationMsg = validateFullName(formData.fullName);
    const phoneValidationMsg = validatePhoneNumber(formData.phone);
    const emailValidationMsg = validateEmail(formData.email);
    const passwordValidationMsg = validatePassword(formData.password);
    const confirmPasswordValidationMsg = !formData.confirmPassword
      ? "Vui lòng xác nhận mật khẩu."
      : formData.password !== formData.confirmPassword
        ? "Mật khẩu xác nhận không khớp."
        : "";

    setFullNameError(fullNameValidationMsg);
    setPhoneError(phoneValidationMsg);
    setEmailError(emailValidationMsg);
    setPasswordError(passwordValidationMsg);
    setConfirmPasswordError(confirmPasswordValidationMsg);

    if (
      fullNameValidationMsg ||
      phoneValidationMsg ||
      emailValidationMsg ||
      passwordValidationMsg ||
      confirmPasswordValidationMsg
    ) {
      setError("Vui lòng kiểm tra lại thông tin đăng ký.");
      return;
    }

    setLoading(true);
    setError("");

    try {
      const payload = {
        fullName: formData.fullName.trim(),
        phoneNumber: normalizePhoneNumber(formData.phone),
        email: formData.email.trim().toLowerCase(),
        password: formData.password,
      };

      await register(payload);
      try {
        const { data: user } = await login({ email: payload.email, password: payload.password });
        if (!user?.token || !user?.id) throw new Error("Login unavailable");
        storeLogin(user);
        navigate(user.preferenceSurveyStatus === "PENDING" ? "/preferences/onboarding" : "/", { replace: true });
      } catch {
        navigate(hasPendingBookingDraft ? "/login?from=chatbot" : "/login", { replace: true });
      }
    } catch (err) {
      const status = err.response?.status;
      let msgStr;

      if (!err.response) {
        msgStr = "Không thể kết nối tới máy chủ. Vui lòng kiểm tra kết nối và thử lại.";
      } else if (status === 429) {
        msgStr = "Bạn đã gửi quá nhiều yêu cầu. Vui lòng thử lại sau.";
      } else if (status >= 500) {
        msgStr = "Máy chủ đang gặp sự cố. Vui lòng thử lại sau.";
      } else {
        msgStr = getApiErrorMessage(err, "Đăng ký thất bại. Vui lòng thử lại.");
      }

      setError(msgStr);

      const normalizedMessage = msgStr.toLowerCase();
      if (normalizedMessage.includes("email")) {
        setEmailError(msgStr);
      } else if (
        normalizedMessage.includes("số điện thoại") ||
        normalizedMessage.includes("phone")
      ) {
        setPhoneError(msgStr);
      } else if (normalizedMessage.includes("họ và tên")) {
        setFullNameError(msgStr);
      } else if (normalizedMessage.includes("mật khẩu")) {
        setPasswordError(msgStr);
      }
    } finally {
      setLoading(false);
    }
  };

  const fields = [
    { id: "register-full-name", name: "fullName", label: "Họ và tên", placeholder: "Nhập họ và tên", type: "text", autoComplete: "name", maxLength: 100, icon: "user", error: fullNameError, onBlur: handleFullNameBlur },
    { id: "register-phone", name: "phone", label: "Số điện thoại", placeholder: "Nhập số điện thoại (10 số, bắt đầu bằng 0)", type: "tel", autoComplete: "tel", inputMode: "tel", maxLength: 15, icon: "phone", error: phoneError, onBlur: handlePhoneBlur },
    { id: "register-email", name: "email", label: "Email", placeholder: "Nhập email", type: "email", autoComplete: "email", inputMode: "email", maxLength: 254, icon: "mail", error: emailError, onBlur: handleEmailBlur },
    { id: "register-password", name: "password", label: "Mật khẩu", placeholder: "Ít nhất 8 ký tự, có chữ hoa, chữ thường và số", type: "password", autoComplete: "new-password", maxLength: 72, icon: "lock", error: passwordError, onBlur: handlePasswordBlur },
    { id: "register-confirm-password", name: "confirmPassword", label: "Xác nhận mật khẩu", placeholder: "Nhập lại mật khẩu", type: "password", autoComplete: "new-password", maxLength: 72, icon: "lock", error: confirmPasswordError, onBlur: handleConfirmPasswordBlur },
  ];
  return <AuthLayout className="cx-auth-register-page" aside={
    <div className="cx-auth-story cx-register-art" aria-hidden="true">
      <div className="cx-register-ticket"><div className="cx-register-ticket-brand"><CinemaBrand /></div>
        <div className="cx-register-frame"><UiIcon name="film" /></div>
        <div className="cx-register-perforation" /><div className="cx-register-ticket-icons"><UiIcon name="ticket" /><span /><UiIcon name="heart" /></div></div>
    </div>}>
    <section className="cx-auth-card" aria-labelledby="register-title">
      <header className="cx-auth-card-header"><h1 id="register-title">Tạo tài khoản mới</h1></header>
      {hasPendingBookingDraft && <div className="cx-auth-notice"><UiIcon name="ticket" /><p>Phiếu đặt vé từ Trợ lý CINEMAX đang được giữ tạm. Sau khi đăng ký và đăng nhập, biểu mẫu xác nhận sẽ tự mở lại để bạn thanh toán VNPay!</p></div>}
      {error && <div className="cx-auth-error" role="alert">{error}</div>}
      <form id="cinemax-register" name="register" autoComplete="on" onSubmit={handleSubmit} noValidate aria-busy={loading}>
        {fields.map(field => <div className="cx-auth-field" key={field.name}>
          <label htmlFor={field.id}>{field.label}</label>
          <div className={`cx-auth-input${field.error ? " is-invalid" : ""}`}><UiIcon name={field.icon} />
            <input id={field.id} data-testid={field.id} name={field.name} type={field.type === "password" && visiblePasswords[field.name] ? "text" : field.type}
              placeholder={field.placeholder} value={formData[field.name]} onChange={handleChange} onBlur={field.onBlur}
              autoComplete={field.autoComplete} inputMode={field.inputMode} autoCapitalize={field.name === "email" ? "none" : undefined} spellCheck={false} maxLength={field.maxLength}
              disabled={loading} required aria-invalid={Boolean(field.error)} aria-describedby={field.error ? `${field.id}-error` : undefined} />
            {field.type === "password" && <button type="button" className="cx-auth-password-toggle" disabled={loading}
              onClick={() => setVisiblePasswords(prev => ({ ...prev, [field.name]: !prev[field.name] }))} aria-pressed={visiblePasswords[field.name]} aria-controls={field.id}
              aria-label={`${visiblePasswords[field.name] ? "Ẩn" : "Hiện"} ${field.label.toLocaleLowerCase("vi-VN")}`}><UiIcon name={visiblePasswords[field.name] ? "eye-off" : "eye"} /></button>}
          </div>{field.error && <span className="cx-auth-field-error" id={`${field.id}-error`}>{field.error}</span>}
        </div>)}
        <button type="submit" id="register-submit" data-testid="register-submit" className="cx-auth-submit" disabled={loading}>
          {loading ? <><span className="cx-auth-progress" aria-hidden="true" /> Đang đăng ký...</> : <>Đăng ký <UiIcon name="arrow" /></>}</button>
      </form>
      <div className="cx-auth-register">Đã có tài khoản? <Link to="/login">Đăng nhập <UiIcon name="right" /></Link></div>
    </section>
  </AuthLayout>;
}
