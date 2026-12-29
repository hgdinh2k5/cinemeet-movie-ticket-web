import { useLayoutEffect } from "react";
import "../CineMeetCurtain.css";

export default function CineMeetCurtain({ open, onMotionStart, onMotionEnd }) {
  // CSS transitions can reverse from their current frame without cancelling
  // animations or reading/writing computed transforms during a render.
  useLayoutEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) onMotionEnd?.();
  }, [open, onMotionEnd]);

  const handleTransition = (event, callback) => {
    if (event.target === event.currentTarget && event.propertyName === "transform") callback?.();
  };
  return <div className={`cm-theatre-curtain ${open ? "is-open" : "is-closed"}`} aria-hidden="true">
    <div className="cm-theatre-panel cm-theatre-left" onTransitionRun={event => handleTransition(event, onMotionStart)}
      onTransitionEnd={event => handleTransition(event, onMotionEnd)} />
    <div className="cm-theatre-panel cm-theatre-right" />
  </div>;
}
