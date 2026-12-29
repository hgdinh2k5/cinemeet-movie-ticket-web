// Passwords are handled by the browser password manager, never web storage.
const rememberedEmailKey = "rememberedLoginEmail";

export function readRememberedLoginEmail() {
  try { return localStorage.getItem(rememberedEmailKey) || ""; }
  catch { return ""; }
}

export function updateRememberedLoginEmail(email, remember) {
  try {
    if (remember) localStorage.setItem(rememberedEmailKey, email);
    else localStorage.removeItem(rememberedEmailKey);
  } catch {
    // Browser storage preferences must not prevent an otherwise valid login.
  }
}

export async function requestBrowserPasswordSave({ email, password, fullName }) {
  if (!window.isSecureContext || !window.PasswordCredential || !navigator.credentials?.store) return;
  try {
    const credential = new window.PasswordCredential({ id: email, password, name: fullName || email });
    await navigator.credentials.store(credential);
  } catch {
    // Saving is optional. Unsupported browsers still use standard form autofill.
  }
}
