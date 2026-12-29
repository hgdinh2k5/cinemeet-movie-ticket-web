import { useEffect, useRef } from "react";
export default function useDialogFocus(open, onClose) {
  const ref = useRef(null);
  const close = useRef(onClose);
  useEffect(() => { close.current = onClose; }, [onClose]);
  useEffect(() => {
    if (!open) return;
    const previous = document.activeElement;
    const elements = () => [...(ref.current?.querySelectorAll('button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), a[href], iframe, [tabindex="0"]') ?? [])]
      .filter((element) => element.getClientRects().length > 0);
    elements()[0]?.focus();
    const handler = (event) => {
      if (!ref.current?.contains(document.activeElement)) return;
      if (event.key === "Escape") { event.stopPropagation(); close.current?.(); }
      if (event.key !== "Tab") return;
      const list = elements();
      if (event.shiftKey && document.activeElement === list[0]) { event.preventDefault(); list.at(-1)?.focus(); }
      else if (!event.shiftKey && document.activeElement === list.at(-1)) { event.preventDefault(); list[0]?.focus(); }
    };
    document.addEventListener("keydown", handler);
    return () => { document.removeEventListener("keydown", handler); previous?.focus?.(); };
  }, [open]);
  return ref;
}
