import { useId } from "react";

export default function CinemaBrand() {
  const gradient = useId().replace(/:/g, "");
  return <span className="cinemax-brand-content" aria-hidden="true">
    <svg className="cinemax-brand-mark" viewBox="0 0 44 44" fill="none">
      <defs><linearGradient id={gradient} x1="4" y1="4" x2="40" y2="42" gradientUnits="userSpaceOnUse"><stop stopColor="#ff604c" /><stop offset="1" stopColor="#bd1531" /></linearGradient></defs>
      <rect x="2" y="2" width="40" height="40" rx="13" fill={`url(#${gradient})`} />
      <path d="M29.5 14.4a10 10 0 1 0 0 15.2" stroke="#fff5ee" strokeWidth="4" strokeLinecap="round" />
      <path d="m28 21 7 4-7 4v-8Z" fill="#ffd7a5" />
      <path d="M10 8v3m0 22v3M34 8v3m0 22v3" stroke="#ffdad0" strokeWidth="2" strokeLinecap="round" opacity=".5" />
    </svg>
    <span className="cinemax-brand-type"><span className="cinemax-wordmark">CINEMA<span>X</span></span><span className="cinemax-brand-caption">CHẠM VÀO ĐIỆN ẢNH</span></span>
  </span>;
}
