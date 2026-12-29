let sequence = 0;
let snapshot = { dialogs: [], toasts: [] };
const listeners = new Set();
const resolvers = new Map();
const toastTimers = new Map();
const emit = (next) => { snapshot = next; listeners.forEach((listener) => listener()); };

export const subscribeFeedback = (listener) => { listeners.add(listener); return () => listeners.delete(listener); };
export const getFeedbackSnapshot = () => snapshot;

export function confirmAction(message, options = {}) {
  return new Promise((resolve) => {
    const id = ++sequence;
    resolvers.set(id, resolve);
    emit({ ...snapshot, dialogs: [...snapshot.dialogs, { id, message, title: "Xác nhận thao tác",
      confirmText: "Xác nhận", cancelText: "Quay lại", tone: "danger", ...options }] });
  });
}

export function resolveConfirmation(id, accepted) {
  const resolve = resolvers.get(id);
  if (!resolve) return;
  resolvers.delete(id);
  emit({ ...snapshot, dialogs: snapshot.dialogs.filter((dialog) => dialog.id !== id) });
  resolve(accepted);
}

export function dismissNotification(id) {
  window.clearTimeout(toastTimers.get(id));
  toastTimers.delete(id);
  emit({ ...snapshot, toasts: snapshot.toasts.filter((toast) => toast.id !== id) });
}

export function notify(message, { tone = "info", duration = 5000 } = {}) {
  const id = ++sequence;
  emit({ ...snapshot, toasts: [...snapshot.toasts, { id, message, tone }].slice(-4) });
  toastTimers.set(id, window.setTimeout(() => dismissNotification(id), duration));
}
