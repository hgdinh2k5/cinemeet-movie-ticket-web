import { useEffect, useSyncExternalStore } from "react";
import useDialogFocus from "../../hooks/useDialogFocus";
import { dismissNotification, getFeedbackSnapshot, resolveConfirmation, subscribeFeedback } from "../../utils/feedback";
import "./FeedbackHost.css";

export default function FeedbackHost() {
  const { dialogs, toasts } = useSyncExternalStore(subscribeFeedback, getFeedbackSnapshot);
  const dialog = dialogs[0];
  const dialogRef = useDialogFocus(dialog?.id, () => resolveConfirmation(dialog.id, false));
  const open = Boolean(dialog);
  useEffect(() => {
    if (!open) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = previous; };
  }, [open]);
  return <>
    {dialog ? <div className="ui-confirm-backdrop" onMouseDown={(event) => {
      if (event.target === event.currentTarget) resolveConfirmation(dialog.id, false);
    }}><section ref={dialogRef} className={`ui-confirm-dialog is-${dialog.tone}`} role="alertdialog" aria-modal="true"
      aria-labelledby={`confirmation-title-${dialog.id}`} aria-describedby={`confirmation-description-${dialog.id}`}>
      <div className="ui-confirm-icon" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6">
        <circle cx="12" cy="12" r="9" /><path d="M12 7v6m0 3v1" /></svg></div>
      <span className="ui-confirm-eyebrow">CINEMAX</span>
      <h2 id={`confirmation-title-${dialog.id}`}>{dialog.title}</h2>
      <p id={`confirmation-description-${dialog.id}`}>{dialog.message}</p>
      <div className="ui-confirm-actions">
        <button type="button" className="ui-confirm-cancel" onClick={() => resolveConfirmation(dialog.id, false)}>{dialog.cancelText}</button>
        <button type="button" className="ui-confirm-accept" onClick={() => resolveConfirmation(dialog.id, true)}>{dialog.confirmText}</button>
      </div>
    </section></div> : null}
    <div className="ui-toast-stack" aria-label="Thông báo ứng dụng">{toasts.map((toast) =>
      <div key={toast.id} className={`ui-toast is-${toast.tone}`} role={toast.tone === "error" ? "alert" : "status"}>
        <span className="ui-toast-indicator" aria-hidden="true">{toast.tone === "success" ? "✓" : "!"}</span>
        <p>{toast.message}</p><button type="button" aria-label="Đóng thông báo" onClick={() => dismissNotification(toast.id)}>×</button>
      </div>)}</div>
  </>;
}
