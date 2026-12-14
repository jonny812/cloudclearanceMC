/* ==========================================================
   CloudClearance MC - Administrator page guard
   ----------------------------------------------------------
   Loaded at the top of admin-dashboard.html, before the page is
   shown. Without an administrator session, the browser goes to
   the private admin sign-in page (admin-login.html) instead.
   The session lasts only for this browser tab (sessionStorage):
   a new tab or a reopened browser asks to sign in again.

   The administrator account itself is kept in the database;
   administrator.js also sends the page back to admin-login.html
   when no administrator account is registered.
   ========================================================== */

(function () {
  "use strict";
  var session = null;
  try { localStorage.removeItem("cc_admin_session"); } catch (e) { /* an older saved sign-in: no longer used */ }
  try { session = JSON.parse(sessionStorage.getItem("cc_admin_session")); } catch (e) { session = null; }
  if (!session || session.role !== "admin") window.location.replace("admin-login.html");
})();