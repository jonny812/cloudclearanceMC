/* ==========================================================
   CloudClearance MC - Signatory sign in (Treasurer and Dean)
   ----------------------------------------------------------
   Used by treasurer-login.html and dean-login.html (the page
   says which one in <html data-role="...">).

   1. The first time (no account yet): "Register your ... account".
      After "Registered Account", the signatory goes straight to
      their own dashboard.
   2. After that, this page always shows the Sign in form
      (ID number and password). Opening it ends any earlier
      sign-in in this tab, like the administrator's sign-in.

   Later phase: the addresses are private, reachable only from
   the campus network (for example 192.168.10.5/treasurer and
   192.168.10.5/dean), and the Java back end checks the accounts.
   ========================================================== */

(function () {
  "use strict";

  var D = window.CCData;
  D.load();
  var role = document.documentElement.getAttribute("data-role");

  // What each signatory fills in
  var CONFIG = {
    treasurer: {
      dashboard: "treasurer-dashboard.html",
      idLabel: "Student ID number",
      idPlaceholder: "Example: 240711",
      idHint: "The Student ID number of the CCS Student Council Treasurer.",
      checkId: function (v) { return /^\d{6}$/.test(v) ? "" : "Enter a 6-digit Student ID number, for example 240711."; },
      nameLabel: "Name of the student",
      namePlaceholder: "Full name of the Treasurer",
      register: ["id", "name", "password", "confirm"],
      newPassword: "New password"
    },
    dean: {
      dashboard: "dean-dashboard.html",
      idLabel: "Department ID number",
      idPlaceholder: "Example: CCS-0001",
      idHint: "The Department ID number given by the College of Computer Studies.",
      checkId: function (v) { return v.length >= 4 ? "" : "Enter your Department ID number."; },
      nameLabel: "Name of the Dean",
      namePlaceholder: "Full name of the Dean",
      register: ["name", "id", "password", "confirm"],
      newPassword: "Create password"
    }
  }[role];

  function $(selector) { return document.querySelector(selector); }
  function esc(value) {
    return String(value == null ? "" : value).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }

  // Opening the sign-in page always shows the form first: any earlier sign-in is ended here
  D.signatorySignOut(role);

  function field(id, label, type, extra) {
    return '<div class="gate-field"><label for="' + id + '">' + esc(label) + "</label>" +
      (type === "password"
        ? '<div class="gate-pw"><input id="' + id + '" type="password" ' + (extra || "") + ' aria-describedby="' + id + '-error"><button class="gate-show" type="button" data-show="' + id + '" aria-pressed="false">Show</button></div>'
        : '<input id="' + id + '" type="text" spellcheck="false" ' + (extra || "") + ' aria-describedby="' + id + '-error">') +
      '<p class="gate-error" id="' + id + '-error" aria-live="polite"></p></div>';
  }

  // Register form: the Treasurer gives the Student ID number and name; the Dean gives the name and Department ID number
  var parts = {
    id: field("reg-id", CONFIG.idLabel, "text", 'autocomplete="username" placeholder="' + CONFIG.idPlaceholder + '"'),
    name: field("reg-name", CONFIG.nameLabel, "text", 'autocomplete="name" placeholder="' + CONFIG.namePlaceholder + '"'),
    password: field("reg-password", CONFIG.newPassword, "password", 'autocomplete="new-password"'),
    confirm: field("reg-confirm", "Confirm password", "password", 'autocomplete="new-password"')
  };
  $("[data-register-form]").innerHTML = CONFIG.register.map(function (k) { return parts[k]; }).join("") +
    '<p class="gate-hint">' + esc(CONFIG.idHint) + " Use at least 8 characters for the password.</p>" +
    '<button class="gate-btn" type="submit">Registered Account</button>';

  // Sign in form: ID number and password only
  $("[data-signin-form]").innerHTML =
    field("in-id", CONFIG.idLabel, "text", 'autocomplete="username" placeholder="' + CONFIG.idPlaceholder + '"') +
    field("in-password", "Password", "password", 'autocomplete="current-password"') +
    '<p class="gate-alert" data-alert role="alert" hidden></p>' +
    '<button class="gate-btn" type="submit">Sign in</button>';

  function setError(id, message) {
    var input = document.getElementById(id);
    document.getElementById(id + "-error").textContent = message || "";
    input.setAttribute("aria-invalid", message ? "true" : "false");
    return !message;
  }

  function showView(name) {
    document.querySelectorAll("[data-gate-view]").forEach(function (v) { v.hidden = v.getAttribute("data-gate-view") !== name; });
    var first = name === "register" ? document.getElementById(CONFIG.register[0] === "id" ? "reg-id" : "reg-name") : document.getElementById("in-id");
    first.focus();
  }

  // Register (first time only)
  $("[data-register-form]").addEventListener("submit", function (event) {
    event.preventDefault();
    var idNumber = $("#reg-id").value.trim();
    var name = $("#reg-name").value.trim();
    var pw = $("#reg-password").value;
    var again = $("#reg-confirm").value;
    var ok = true;
    ok = setError("reg-id", idNumber ? CONFIG.checkId(idNumber) : "Enter your " + CONFIG.idLabel + ".") && ok;
    ok = setError("reg-name", name ? "" : "Enter the name.") && ok;
    ok = setError("reg-password", pw.length >= 8 ? "" : "Use at least 8 characters.") && ok;
    ok = setError("reg-confirm", again && again === pw ? "" : "The passwords do not match.") && ok;
    if (!ok) return;
    D.load();
    if (D.signatory(role)) { showView("signin"); return; }
    D.registerSignatory(role, { idNumber: idNumber, name: name, password: pw });
    window.location.replace(CONFIG.dashboard);
  });

  // Sign in
  $("[data-signin-form]").addEventListener("submit", function (event) {
    event.preventDefault();
    var alertBox = $("[data-alert]");
    alertBox.hidden = true;
    var idNumber = $("#in-id").value.trim();
    var pw = $("#in-password").value;
    var ok = setError("in-id", idNumber ? "" : "Enter your " + CONFIG.idLabel + ".");
    ok = setError("in-password", pw ? "" : "Enter your password.") && ok;
    if (!ok) return;
    D.load();
    var result = D.signatorySignIn(role, idNumber, pw);
    if (result === "ok") { window.location.replace(CONFIG.dashboard); return; }
    alertBox.textContent = "Incorrect " + CONFIG.idLabel + " or password.";
    alertBox.hidden = false;
    $("#in-password").value = "";
    $("#in-password").focus();
  });

  document.querySelectorAll("input").forEach(function (input) {
    input.addEventListener("input", function () {
      var err = document.getElementById(input.id + "-error");
      if (err) err.textContent = "";
      input.setAttribute("aria-invalid", "false");
    });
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

  // The first time: Register. After the account exists: Sign in (always).
  showView(D.signatory(role) ? "signin" : "register");
})();