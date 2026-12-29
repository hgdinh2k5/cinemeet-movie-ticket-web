import { useState } from "react";

export default function ChatAvatar({ name = "CineMeet", src, className = "" }) {
  const [brokenSrc, setBrokenSrc] = useState(null);
  const initials = name.trim().split(/\s+/).map((part) => part[0]).slice(-2).join("").toUpperCase();
  return <span className={`cm-avatar ${className}`} aria-hidden="true">
    {src && brokenSrc !== src ? <img src={src} alt="" onError={() => setBrokenSrc(src)} /> : initials || "C"}
  </span>;
}
