/* ==========================================================
   CloudClearance MC - Signatory page guard
   ----------------------------------------------------------
   Loaded at the top of treasurer-dashboard.html and
   dean-dashboard.html (the page says which one in
   <html data-role="...">). Without a signed-in session in this
   browser tab, it goes to that signatory's private sign-in page.
   Later phase: the Java back end checks the session and role.
   ========================================================== */

(function () {
  "use strict";
  var role = document.documentElement.getAttribute("data-role");
  var session = null;
  try { session = JSON.parse(sessionStorage.getItem("cc_" + role + "_session")); } catch (e) { session = null; }
  if (!session || session.role !== role) window.location.replace(role + "-login.html");
})();
