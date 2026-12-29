// Each tab owns its login so signing into another account cannot change
// the identity used by this tab's UI, API requests, or CineMeet socket.
const authStorage = window.sessionStorage;

// Move an existing login from the previous shared storage once.
if (!authStorage.getItem("token")) {
  const token = window.localStorage.getItem("token");
  const user = window.localStorage.getItem("user");
  if (token && user) {
    authStorage.setItem("user", user);
    authStorage.setItem("token", token);
  }
}
window.localStorage.removeItem("token");
window.localStorage.removeItem("user");

export default authStorage;
