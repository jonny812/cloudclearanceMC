/* ==========================================================
   CloudClearance MC - main page behavior (student page)
   The first time, it shows "Register your Student Account";
   after that, Sign in. Accounts are saved in the Supabase
   database through the Java server (admin-data.js).
   ========================================================== */

(function () {
  "use strict";

  var box = document.getElementById("signin");
  if (!box) return;

  // The shared live data (admin-data.js): the student accounts
  var D = window.CCData || null;
  if (D) D.load();

  var views = {
    login: box.querySelector('[data-view="login"]'),
    register: box.querySelector('[data-view="register"]'),
    enroll: box.querySelector('[data-view="enroll"]')
  };
  var enrollForm = box.querySelector("[data-enroll-form]");
  var enrollLink = box.querySelector("[data-enroll-link]");
  var ENROLL_KEY = "cc_enroll_pending";   // set by "Proceed to enrollment" on the student dashboard
  var loginForm = box.querySelector("[data-login-form]");
  var registerForm = box.querySelector("[data-register-form]");
  var idInput = document.getElementById("user-id");
  var forgotNotice = box.querySelector("[data-forgot-notice]");


  /* ---------- Form helpers ---------- */

  function setError(input, message) {
    var error = document.getElementById(input.id + "-error");
    if (error) error.textContent = message;
    input.setAttribute("aria-invalid", message ? "true" : "false");
  }

  function fieldsOf(form) {
    return Array.prototype.filter.call(
      form.querySelectorAll("[data-required]"),
      function (el) { return !el.closest("[hidden]"); }
    );
  }

  function checkField(input) {
    var value = input.type === "password" ? input.value : input.value.trim();

    if (value === "") return input.getAttribute("data-required");

    var min = parseInt(input.getAttribute("data-minlength"), 10);
    if (min && value.length < min) return "Use at least " + min + " characters.";

    // Student number: 6 digits = 2-digit batch year + 4-digit sequence (for example 260001)
    if (input.getAttribute("data-pattern") === "student-number") {
      var thisYear = new Date().getFullYear() % 100;
      if (!/^\d{6}$/.test(value)) return "A Student ID number has 6 digits, for example 260001.";
      if (parseInt(value.slice(0, 2), 10) > thisYear || value.slice(2) === "0000") return "Check your Student ID number. The first 2 digits are your batch year.";
    }

    var matchId = input.getAttribute("data-match");
    if (matchId && value !== document.getElementById(matchId).value) return "Passwords do not match.";

    return "";
  }

  function resetForm(form) {
    form.reset();
    form.querySelector("[data-notice]").hidden = true;
    form.querySelectorAll("[data-required]").forEach(function (input) { setError(input, ""); });
    form.querySelectorAll("[data-toggle-password]").forEach(function (toggle) {
      var pw = document.getElementById(toggle.getAttribute("data-toggle-password"));
      pw.type = "password";
      pw.removeAttribute("data-shown");
      toggle.textContent = "Show";
      toggle.setAttribute("aria-pressed", "false");
    });
  }

  function handleSubmit(form, onValid) {
    var notice = form.querySelector("[data-notice]");

    form.addEventListener("submit", function (event) {
      event.preventDefault();
      var firstInvalid = null;

      fieldsOf(form).forEach(function (input) {
        var message = checkField(input);
        setError(input, message);
        if (message && !firstInvalid) firstInvalid = input;
      });

      if (firstInvalid) {
        firstInvalid.focus();
        notice.hidden = true;
        return;
      }

      // onValid can return false to stop (for example, after showing its own error).
      if (onValid && onValid() === false) { notice.hidden = true; return; }
      notice.hidden = false;
    });

    form.addEventListener("input", function (event) {
      if (event.target.hasAttribute("data-required")) setError(event.target, "");
      notice.hidden = true;
    });
  }

  /* ---------- Go to the student portal ---------- */

  // After a valid sign-in or registration, open the student's own dashboard.
  function goToDashboard() {
    window.location.href = "student-dashboard.html";
  }

  handleSubmit(loginForm, function () { return studentSignIn(); });
  handleSubmit(registerForm, function () { return registerStudent(); });
  handleSubmit(enrollForm, function () { return studentEnroll(); });

  /* ---------- Student account: register first, then sign in ---------- */
  // The first time, the main page opens only on "Register your Student Account".
  // After "Registered Account", the student goes straight to their own dashboard.
  // Once an account is registered in this browser, the main page opens on "Sign in" (after
  // Logout too). Register and Sign in link to each other, so a student can use any computer.

  var ACCOUNT_KEY = "cc_student_account";

  function savedAccount() {
    try { return localStorage.getItem(ACCOUNT_KEY); } catch (e) { return null; }
  }

  function rememberAccount(number) {
    try { localStorage.setItem(ACCOUNT_KEY, number); } catch (e) { /* storage unavailable */ }
  }

  /* ---------- Student ID number on the Register form ----------
     1st Year (or no year chosen yet): the batch year (the last 2 digits of this year, for example 26)
     is already in the field and the student types the other 4 digits. While the administrator's
     1st sem enrollment is open, the next free number is recommended (for example 260007).
     2nd to 4th Year: the whole 6-digit Student ID number the school gave them. */
  var idInput2 = document.getElementById("reg-id");
  var idPrefix = document.querySelector("[data-id-prefix]");
  var idHint = document.querySelector("[data-id-hint]");
  var yearSelect = document.getElementById("reg-year");

  function isFreshman() { return !yearSelect.value || yearSelect.value === "1st Year"; }

  function updateIdField() {
    if (!idInput2) return;
    if (D) D.load();
    var help = D ? D.studentIdHelp() : { batch: String(new Date().getFullYear()).slice(-2), recommended: "" };
    if (isFreshman()) {
      idPrefix.hidden = false;
      idPrefix.textContent = help.batch;
      idInput2.maxLength = 4;
      idInput2.value = idInput2.value.replace(/\D/g, "").slice(0, 4);
      idInput2.placeholder = help.recommended ? help.recommended.slice(2) : "____";
      idInput2.setAttribute("aria-label", "Student ID number, the 4 digits after " + help.batch);
      idHint.className = "id-hint" + (help.recommended ? " id-hint--recommend" : "");
      idHint.innerHTML = help.recommended
        ? "Recommended for you: <strong>" + help.recommended + "</strong> (the next available number). Type <strong>" + help.recommended.slice(2) + "</strong>."
        : "Your batch year is <strong>" + help.batch + "</strong>. Type the 4 digits of your Student ID number.";
    } else {
      idPrefix.hidden = true;
      idInput2.maxLength = 6;
      idInput2.placeholder = "6 digits";
      idInput2.removeAttribute("aria-label");
      idHint.className = "id-hint";
      idHint.textContent = "Type the 6-digit Student ID number the school gave you.";
    }
  }

  if (idInput2) {
    yearSelect.addEventListener("change", function () { idInput2.value = ""; setError(idInput2, ""); updateIdField(); });
    idInput2.addEventListener("focus", updateIdField);
    idInput2.addEventListener("input", function () { idInput2.value = idInput2.value.replace(/\D/g, ""); });
    updateIdField();
  }

  // Creates the account from the personal information and the Student ID number, then opens the
  // student's own dashboard. The Student ID number shows in Profile & Settings.
  function registerStudent() {
    if (!D) { goToDashboard(); return true; }
    D.load();
    var name = document.getElementById("reg-name").value.trim();
    var year = document.getElementById("reg-year").value;
    var contactInput = document.getElementById("reg-contact");
    var contact = contactInput.value.replace(/[\s-]/g, "");

    if (!/^09\d{9}$/.test(contact)) {
      setError(contactInput, "Enter an 11-digit mobile number that starts with 09, for example 09171234567.");
      contactInput.focus();
      return false;
    }
    if (D.studentByContact(contact)) {
      setError(contactInput, "This Contact No. already has an account.");
      contactInput.focus();
      return false;
    }

    // The whole Student ID number: the batch year + 4 digits (1st Year), or the 6 digits typed
    var number = isFreshman() ? idPrefix.textContent + idInput2.value.trim() : idInput2.value.trim();
    var idProblem = D.checkNewStudentNumber(number, year);
    if (idProblem) {
      setError(idInput2, idProblem);
      updateIdField();
      idInput2.focus();
      return false;
    }

    var stu = D.registerStudent({ name: name, year: year, number: number, contact: contact, password: document.getElementById("reg-password").value });
    if (!stu) { setError(idInput2, "This Student ID number cannot be used. Check it and try again."); idInput2.focus(); return false; }
    rememberAccount(stu.number);
    D.setStudentMe(stu.id);
    goToDashboard();
    return true;
  }

  function studentSignIn() {
    if (!D) { goToDashboard(); return true; }
    D.load();
    var stu = D.studentByNumber(idInput.value.trim());
    if (!stu) {
      setError(idInput, "No account found for this Student ID number.");
      idInput.focus();
      return false;
    }
    // An archived account (finished the 4 years) can no longer sign in; its records are kept
    if (stu.status === "archived") {
      setError(idInput, "This account is archived because the 4 years are finished. Your records are kept. For help, contact the College of Computer Studies.");
      idInput.focus();
      return false;
    }
    var pwInput = document.getElementById("password");
    if (!D.studentPasswordOk(stu, pwInput.value)) {
      D.recordStudentSignIn(stu, false);
      setError(pwInput, "Your password is not correct.");
      pwInput.focus();
      return false;
    }
    D.setStudentMe(stu.id);
    D.recordStudentSignIn(stu, true);
    rememberAccount(stu.number);
    goToDashboard();
    return true;
  }

  /* ---------- Enroll for the next semester ----------
     After the student finishes all settlements and the clearance is released, and the
     administrator opens enrollment for the next semester, the dashboard asks the student
     to proceed. "Proceed to enrollment" signs the student out and opens this form.
     The student types their Student ID number, the year level and semester, and password.
     Only the student's next term is accepted (for example 3rd Year 1st sem -> 3rd Year 2nd sem).
     "Enroll" moves the student to that term and opens the dashboard with the new settlements. */

  function studentEnroll() {
    if (!D) return false;
    D.load();
    var idIn = document.getElementById("enr-id");
    var termIn = document.getElementById("enr-term");
    var pwIn = document.getElementById("enr-password");
    var stu = D.studentByNumber(idIn.value.trim());
    if (!stu) { setError(idIn, "No account found for this Student ID number."); idIn.focus(); return false; }
    if (stu.status === "archived") { setError(idIn, "This account is archived because the 4 years are finished. Your records are kept."); idIn.focus(); return false; }
    if (!D.studentPasswordOk(stu, pwIn.value)) { setError(pwIn, "Your password is not correct."); pwIn.focus(); return false; }

    var st = D.enrollStatus(stu.id);
    var now = D.termLabel(stu.term);
    if (!st.can) {
      var msg;
      if (st.reason === "not-finished") msg = "You are still in " + now + ". Finish all its settlements and wait for your clearance to be released before you enroll.";
      else if (st.reason === "last") msg = "You finished all 4 years. There is no next semester to enroll in.";
      else {
        var e = D.enrollment(), phase = D.enrollPhase();
        msg = e.open && phase === "scheduled" ? "Enrollment starts on " + D.dateText(e.start) + "."
          : e.open && phase === "ended" ? "Enrollment ended on " + D.dateText(e.end) + ". Please contact the College of Computer Studies."
          : "Enrollment for " + D.termLabel(st.next) + " is not open yet. Wait for the administrator to open it.";
      }
      setError(termIn, msg); termIn.focus(); return false;
    }
    if (parseInt(termIn.value, 10) !== st.next) {
      setError(termIn, "You are in " + now + ". You can only enroll in " + D.termLabel(st.next) + ".");
      termIn.focus(); return false;
    }
    if (!D.enroll(stu.id)) { setError(termIn, "Enrollment is not open right now."); termIn.focus(); return false; }
    try { localStorage.removeItem(ENROLL_KEY); } catch (e2) { /* storage unavailable */ }
    D.setStudentMe(stu.id);
    rememberAccount(stu.number);
    goToDashboard();
    return true;
  }

  function pendingEnroll() {
    try { return localStorage.getItem(ENROLL_KEY); } catch (e) { return null; }
  }

  // The view the main page opens on. If the saved account is no longer in the database
  // (for example after "Clear all records"), Register shows again.
  function studentStartView() {
    var number = savedAccount();
    if (D && number) { D.load(); if (!D.studentByNumber(number)) number = null; }
    var pending = pendingEnroll();
    if (location.hash === "#enroll" || pending) {
      showView("enroll");
      var id = pending || number;
      if (id) { document.getElementById("enr-id").value = id; document.getElementById("enr-term").focus(); }
      return;
    }
    if (!number) { showView("register"); return; }
    showView("login");
  }

  function showView(name) {
    views.login.hidden = name !== "login";
    views.register.hidden = name !== "register";
    views.enroll.hidden = name !== "enroll";
    resetForm(loginForm);
    resetForm(registerForm);
    resetForm(enrollForm);
    // The link on Sign in shows only while enrollment is open
    if (enrollLink) enrollLink.hidden = !(D && D.enrollPhase && D.enrollPhase() === "open");
    forgotNotice.hidden = true;
    if (name === "register") document.getElementById("reg-name").focus();
    if (name === "enroll") document.getElementById("enr-id").focus();
  }

  box.querySelector("[data-show-enroll]").addEventListener("click", function () { showView("enroll"); });
  // Students may use any computer: Register and Sign in link to each other
  box.querySelector("[data-show-signin]").addEventListener("click", function () { showView("login"); });
  box.querySelector("[data-show-register]").addEventListener("click", function () { showView("register"); });
  box.querySelector("[data-show-login]").addEventListener("click", function () {
    try { localStorage.removeItem(ENROLL_KEY); } catch (e) { /* storage unavailable */ }
    if (location.hash) history.replaceState(null, "", location.pathname);
    showView("login");
  });

  box.querySelector("[data-forgot]").addEventListener("click", function () { forgotNotice.hidden = !forgotNotice.hidden; });

  // Show or hide a password
  box.querySelectorAll("[data-toggle-password]").forEach(function (button) {
    var input = document.getElementById(button.getAttribute("data-toggle-password"));
    button.addEventListener("click", function () {
      var show = input.type === "password";
      input.type = show ? "text" : "password";
      if (show) input.setAttribute("data-shown", "");
      else input.removeAttribute("data-shown");
      button.textContent = show ? "Hide" : "Show";
      button.setAttribute("aria-pressed", String(show));
    });
  });

  // Open on Register the first time, otherwise on Sign in
  studentStartView();
})();
