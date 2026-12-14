/* ==========================================================
   CloudClearance MC - Private administrator page
   ----------------------------------------------------------
   1. The first time (no administrator account in the database
      yet): "Register the administrator account". After
      "Registered Account", the administrator goes straight to
      the dashboard.
   2. After that, this page always shows Sign in (institutional
      email and password). A student account that tries to sign
      in sees "403 · Access denied" and the attempt is logged.
   The account is saved in the Supabase database through the
   Java server, like every other record.
   ========================================================== */

(function () {
  "use strict";

  var D = window.CCData;
  D.load();

  // Opening this page always ends any earlier sign-in in this tab
  D.adminSignOut();
  try { localStorage.removeItem(D.ADMIN_SESSION_KEY); } catch (e) { /* an older saved sign-in: no longer used */ }

  function $(selector) { return document.querySelector(selector); }

  var form = $("[data-gate-form]");
  var regForm = $("[data-gate-register]");
  var email = $("#gate-email");
  var password = $("#gate-password");
  var alertBox = $("[data-gate-alert]");

  function setError(input, message) {
    document.getElementById(input.id + "-error").textContent = message || "";
    input.setAttribute("aria-invalid", message ? "true" : "false");
    return !message;
  }

  // The card (register or sign in) or the 403 page
  function showView(name) {
    document.querySelectorAll("[data-gate-view]").forEach(function (v) { v.hidden = v.getAttribute("data-gate-view") !== name; });
  }

  function showStep(name) {
    showView("login");
    document.querySelectorAll("[data-gate-step]").forEach(function (v) { v.hidden = v.getAttribute("data-gate-step") !== name; });
    (name === "register" ? $("#reg-name") : email).focus();
  }

  /* ---------- Register (first time only) ---------- */
  regForm.addEventListener("submit", function (event) {
    event.preventDefault();
    var name = $("#reg-name"), mail = $("#reg-email"), emp = $("#reg-empid"), pw = $("#reg-password"), again = $("#reg-confirm");
    var ok = true;
    ok = setError(name, name.value.trim().length >= 3 ? "" : "Enter your full name.") && ok;
    ok = setError(mail, /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(mail.value.trim()) ? "" : "Enter a valid email address.") && ok;
    ok = setError(emp, emp.value.trim() ? "" : "Enter your Employee ID number.") && ok;
    ok = setError(pw, pw.value.length >= 8 ? "" : "Use at least 8 characters.") && ok;
    ok = setError(again, again.value && again.value === pw.value ? "" : "The passwords do not match.") && ok;
    if (!ok) { var bad = regForm.querySelector('[aria-invalid="true"]'); if (bad) bad.focus(); return; }

    D.load();   // someone may have registered in another tab meanwhile
    if (D.adminRegistered()) { showStep("signin"); return; }
    D.registerAdmin({ name: name.value.trim(), email: mail.value.trim(), employeeId: emp.value.trim(), password: pw.value });
    window.location.replace("admin-dashboard.html");
  });

  /* ---------- Sign in ---------- */
  form.addEventListener("submit", function (event) {
    event.preventDefault();
    alertBox.hidden = true;
    var login = email.value.trim();
    setError(email, login ? "" : "Enter your institutional email.");
    setError(password, password.value ? "" : "Enter your password.");
    if (!login || !password.value) { (login ? password : email).focus(); return; }

    D.load();   // read the latest data (the password may have been changed in another tab)
    var result = D.adminSignIn(login, password.value);
    if (result === "ok") { window.location.replace("admin-dashboard.html"); return; }
    if (result === "student") { form.reset(); showView("denied"); return; }
    alertBox.textContent = "Incorrect email or password.";
    alertBox.hidden = false;
    password.value = "";
    password.focus();
  });

  document.querySelectorAll(".gate-field input").forEach(function (input) {
    input.addEventListener("input", function () { setError(input, ""); alertBox.hidden = true; });
  });

  // Show or hide a password
  document.addEventListener("click", function (event) {
    var btn = event.target.closest("[data-show]");
    if (!btn) return;
    var input = document.getElementById(btn.getAttribute("data-show"));
    var show = input.type === "password";
    input.type = show ? "text" : "password";
    btn.textContent = show ? "Hide" : "Show";
    btn.setAttribute("aria-pressed", String(show));
  });

  $("[data-gate-back]").addEventListener("click", function () { showStep("signin"); });

  // The first time: Register. After the account exists: Sign in (always).
  showStep(D.adminRegistered() ? "signin" : "register");
})();