/* ==========================================================
   CloudClearance MC - shared behavior (design phase only)
   No server or database is connected yet.
   ========================================================== */

(function () {
  "use strict";

  // Hide the optional school logo if logo.png does not exist yet.
  document.querySelectorAll("img[data-optional]").forEach(function (img) {
    img.addEventListener("error", function () { img.remove(); });
    if (img.complete && img.naturalWidth === 0) img.remove();
  });

  var overlay = document.querySelector("[data-overlay]");
  if (!overlay) return;

  var titleEl = overlay.querySelector("[data-title]");
  var subEl = overlay.querySelector("[data-sub]");
  var views = {
    roles: overlay.querySelector('[data-view="roles"]'),
    login: overlay.querySelector('[data-view="login"]'),
    register: overlay.querySelector('[data-view="register"]')
  };
  var modalMain = overlay.querySelector(".modal-main");
  var loginForm = overlay.querySelector("[data-login-form]");
  var registerForm = overlay.querySelector("[data-register-form]");
  var idInput = document.getElementById("user-id");
  var idLabel = overlay.querySelector("[data-id-label]");

  var currentRole = "student";
  var currentView = "roles";
  var lastTrigger = null;

  var copy = {
    roles: {
      title: "Welcome to CloudClearance MC",
      sub: "Sign in to continue to your clearance."
    },
    student: {
      login: {
        title: "Welcome back, student",
        sub: "Use your student number and password.",
        label: "Student number",
        type: "text",
        placeholder: "Example: 2026-00123",
        error: "Enter your student number."
      },
      register: {
        title: "Create your student account",
        sub: "Register to submit and track your clearance."
      }
    },
    admin: {
      login: {
        title: "Welcome back, administrator",
        sub: "Use your institutional email and password.",
        label: "Institutional email",
        type: "email",
        placeholder: "name@mabinicolleges.edu.ph",
        error: "Enter your institutional email."
      },
      register: {
        title: "Create an administrator account",
        sub: "Register with your institutional email and department."
      }
    }
  };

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

    if (input.getAttribute("data-type") === "email" && !/^\S+@\S+\.\S+$/.test(value)) {
      return "Enter a valid email address.";
    }

    var min = parseInt(input.getAttribute("data-minlength"), 10);
    if (min && value.length < min) {
      return "Use at least " + min + " characters.";
    }

    var matchId = input.getAttribute("data-match");
    if (matchId && value !== document.getElementById(matchId).value) {
      return "Passwords do not match.";
    }

    return "";
  }

  function resetForm(form) {
    form.reset();
    form.querySelector("[data-notice]").hidden = true;
    form.querySelectorAll("[data-required]").forEach(function (input) {
      setError(input, "");
    });
    form.querySelectorAll("[data-toggle-password]").forEach(function (toggle) {
      document.getElementById(toggle.getAttribute("data-toggle-password")).type = "password";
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

      // Later phase: send the data to the Java back end here.
      notice.hidden = false;
      if (onValid) onValid();
    });

    form.addEventListener("input", function (event) {
      if (event.target.hasAttribute("data-required")) setError(event.target, "");
      notice.hidden = true;
    });
  }

  handleSubmit(loginForm);
  handleSubmit(registerForm);

  /* ---------- Views ---------- */

  function showView(name) {
    currentView = name;
    modalMain.classList.toggle("is-register", name === "register");

    Object.keys(views).forEach(function (key) {
      views[key].hidden = key !== name;
    });

    resetForm(loginForm);
    resetForm(registerForm);

    if (name === "roles") {
      titleEl.textContent = copy.roles.title;
      subEl.textContent = copy.roles.sub;
      views.roles.querySelector("[data-role]").focus();
      return;
    }

    var c = copy[currentRole][name];
    titleEl.textContent = c.title;
    subEl.textContent = c.sub;

    if (name === "login") {
      idLabel.textContent = c.label;
      idInput.type = c.type;
      idInput.placeholder = c.placeholder;
      idInput.setAttribute("data-required", c.error);
      if (c.type === "email") {
        idInput.setAttribute("data-type", "email");
      } else {
        idInput.removeAttribute("data-type");
      }
      idInput.focus();
    }

    if (name === "register") {
      registerForm.querySelectorAll("[data-for]").forEach(function (el) {
        el.hidden = el.getAttribute("data-for") !== currentRole;
      });
      document.getElementById("reg-name").focus();
    }
  }

  function openModal(trigger) {
    lastTrigger = trigger || null;
    overlay.hidden = false;
    document.body.classList.add("modal-open");
    showView("roles");
  }

  function closeModal() {
    overlay.hidden = true;
    document.body.classList.remove("modal-open");
    resetForm(loginForm);
    resetForm(registerForm);
    if (lastTrigger) lastTrigger.focus();
  }

  document.querySelectorAll("[data-open-login]").forEach(function (btn) {
    btn.addEventListener("click", function () { openModal(btn); });
  });

  overlay.querySelectorAll("[data-role]").forEach(function (btn) {
    btn.addEventListener("click", function () {
      currentRole = btn.getAttribute("data-role");
      showView("login");
    });
  });

  overlay.querySelector("[data-back]").addEventListener("click", function () { showView("roles"); });
  overlay.querySelector("[data-go-register]").addEventListener("click", function () { showView("register"); });
  overlay.querySelector("[data-back-login]").addEventListener("click", function () { showView("login"); });
  overlay.querySelector("[data-go-login]").addEventListener("click", function () { showView("login"); });
  overlay.querySelector("[data-close]").addEventListener("click", closeModal);

  // Click on the dimmed area closes the window (not while creating an account).
  overlay.addEventListener("mousedown", function (event) {
    if (event.target === overlay && currentView !== "register") closeModal();
  });

  // Escape closes; Tab stays inside the window.
  function focusable() {
    return Array.prototype.filter.call(
      overlay.querySelectorAll("button, input, select, a[href]"),
      function (el) { return !el.disabled && el.offsetParent !== null; }
    );
  }

  document.addEventListener("keydown", function (event) {
    if (overlay.hidden) return;

    if (event.key === "Escape") {
      closeModal();
      return;
    }

    if (event.key === "Tab") {
      var items = focusable();
      if (!items.length) return;
      var first = items[0];
      var last = items[items.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }
  });

  // Show or hide a password.
  overlay.querySelectorAll("[data-toggle-password]").forEach(function (button) {
    var input = document.getElementById(button.getAttribute("data-toggle-password"));
    button.addEventListener("click", function () {
      var show = input.type === "password";
      input.type = show ? "text" : "password";
      button.textContent = show ? "Hide" : "Show";
      button.setAttribute("aria-pressed", String(show));
    });
  });
})();