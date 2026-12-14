/* ==========================================================
   CloudClearance MC - shared parts of the signatory portals
   (Treasurer and Dean): small helpers, pop-up window, toast,
   the menu, Settings (profile and password), live updates and
   Logout. treasurer.js and dean.js add their own panels.
   ========================================================== */

var SP = (function () {
  "use strict";

  var D = window.CCData;
  D.load();
  var role = document.documentElement.getAttribute("data-role");
  var body = document.body;

  function $(selector, root) { return (root || document).querySelector(selector); }
  function $$(selector, root) { return Array.prototype.slice.call((root || document).querySelectorAll(selector)); }
  function slot(name) { return $('[data-slot="' + name + '"]'); }
  function me() { return D.signatory(role); }

  // The account must still exist (it can be removed, or the data reset, on another computer).
  // If it is gone, the session ends and the sign-in page opens.
  function accountOk() {
    if (me()) return true;
    D.signatorySignOut(role);
    window.location.replace(role + "-login.html");
    return false;
  }
  var gone = !accountOk();   // true: the page is going to the sign-in page, so nothing is drawn

  function esc(value) {
    return String(value == null ? "" : value).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function fmtDate(iso) {
    if (!iso) return "—";
    var text = String(iso).length === 10 ? iso + "T00:00:00" : iso;
    return new Date(text).toLocaleDateString("en-PH", { month: "short", day: "numeric", year: "numeric" });
  }
  function fmtDateTime(iso) {
    return new Date(iso).toLocaleString("en-PH", { month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit" });
  }
  function peso(amount) {
    return "₱" + Number(amount).toLocaleString("en-PH", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }
  function badge(label) {
    var key = String(label).toLowerCase().replace(/\s+/g, "-");
    return '<span class="badge badge--' + esc(key) + '">' + esc(label) + "</span>";
  }
  function empty(text, columns) {
    return columns ? '<tr><td class="empty" colspan="' + columns + '">' + esc(text) + "</td></tr>" : '<p class="empty">' + esc(text) + "</p>";
  }
  function setErr(id, message) {
    var input = document.getElementById(id);
    var error = document.getElementById(id + "-error");
    if (error) error.textContent = message || "";
    if (input) input.setAttribute("aria-invalid", message ? "true" : "false");
    return !message;
  }
  function itemsSub(p) {
    return (p.items || []).length ? '<span class="sub">' + p.items.map(function (it) { return esc(it.name) + " " + peso(it.amount); }).join(", ") + "</span>" : "";
  }

  var toastTimer = null;
  function toast(message) {
    var el = $("#toast");
    el.textContent = message;
    el.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.classList.remove("show"); }, 3200);
  }

  /* ---------- Pop-up window ---------- */

  var dlg = $("#modal");
  function openModal(title, bodyHtml, buttons) {
    $("#modal-title").textContent = title;
    $("#modal-body").innerHTML = bodyHtml;
    var foot = $("#modal-foot");
    foot.innerHTML = "";
    (buttons || [{ label: "Close", onClick: closeModal }]).forEach(function (b) {
      var el = document.createElement("button");
      el.type = "button";
      el.className = "btn " + (b.cls || "btn-ghost");
      el.textContent = b.label;
      el.addEventListener("click", b.onClick);
      foot.appendChild(el);
    });
    if (typeof dlg.showModal === "function") dlg.showModal(); else dlg.setAttribute("open", "");
  }
  function closeModal() {
    body.classList.remove("print-doc");
    if (typeof dlg.close === "function") dlg.close(); else dlg.removeAttribute("open");
  }
  dlg.addEventListener("close", function () { body.classList.remove("print-doc"); });

  function askReason(title, intro, confirmLabel, onConfirm) {
    openModal(title,
      "<p>" + intro + "</p>" +
      '<div class="field"><label for="reason-input">Reason</label><textarea class="control" id="reason-input" rows="3"></textarea>' +
      '<p class="field-error" id="reason-input-error" aria-live="polite"></p></div>',
      [
        { label: "Cancel", onClick: closeModal },
        { label: confirmLabel, cls: "btn-danger", onClick: function () {
          var reason = $("#reason-input").value.trim();
          if (!setErr("reason-input", reason ? "" : "Write the reason so the student knows what to fix.")) return;
          closeModal();
          onConfirm(reason);
        } }
      ]);
    $("#reason-input").focus();
  }

  /* ---------- Menu and sections ---------- */

  var toggle = $("[data-sidebar-toggle]");
  var scrim = $("[data-nav-scrim]");
  var phone = window.matchMedia("(max-width: 900px)");
  var beforeShow = null;   // a portal can run something before a section changes (for example, save a draft)

  function setMenu(open) {
    if (phone.matches) { body.classList.toggle("sidebar-open", open); scrim.hidden = !open; }
    else body.classList.toggle("sidebar-collapsed", !open);
    toggle.setAttribute("aria-expanded", String(open));
  }
  function menuIsOpen() { return phone.matches ? body.classList.contains("sidebar-open") : !body.classList.contains("sidebar-collapsed"); }
  function resetForScreen() {
    body.classList.remove("sidebar-open", "sidebar-collapsed");
    scrim.hidden = true;
    toggle.setAttribute("aria-expanded", String(!phone.matches));
  }
  function showSection(name) {
    if (beforeShow) beforeShow(name);
    $$("[data-panel]").forEach(function (panel) { panel.hidden = panel.getAttribute("data-panel") !== name; });
    $$(".menu-item[data-section]").forEach(function (item) {
      var active = item.getAttribute("data-section") === name;
      item.classList.toggle("is-active", active);
      if (active) item.setAttribute("aria-current", "page"); else item.removeAttribute("aria-current");
    });
    if (phone.matches) setMenu(false);
    window.scrollTo(0, 0);
  }
  toggle.addEventListener("click", function () { setMenu(!menuIsOpen()); });
  scrim.addEventListener("click", function () { setMenu(false); });
  if (phone.addEventListener) phone.addEventListener("change", resetForScreen);
  resetForScreen();

  /* ---------- Rendering ---------- */

  var renderers = [];
  function onRender(fn) { renderers.push(fn); }

  function renderChrome() {
    var m = me();
    if (!m) return;
    $("[data-me-name]").textContent = m.name;
    $("[data-me-initial]").textContent = m.name.charAt(0).toUpperCase();
  }

  // Settings: the signatory's own details (read only, from the registration)
  function renderSettings() {
    var m = me();
    if (!m) return;
    var rows = role === "dean"
      ? [["Full name", m.name], ["Department ID number", m.idNumber], ["Position", "Dean"], ["Department", "College of Computer Studies"],
         ["Signs", "Student clearances"], ["Account created", fmtDate(m.created)]]
      : [["Full name", m.name], ["Student ID number", m.idNumber], ["Position", "Treasurer"], ["Organization", "CCS Student Council"],
         ["Handles", "Students\u2019 payments and settlements"], ["Account created", fmtDate(m.created)]];
    slot("profile-details").innerHTML = rows.map(function (r) { return "<div><dt>" + esc(r[0]) + "</dt><dd>" + esc(r[1]) + "</dd></div>"; }).join("");
    var today = new Date(); today.setHours(0, 0, 0, 0);
    var days = Math.max(0, Math.round((today - new Date(m.passwordChanged + "T00:00:00")) / 86400000));
    slot("pw-changed").textContent = "Last changed " + (days === 0 ? "today" : days === 1 ? "1 day ago" : days + " days ago");
  }

  function renderAll() {
    if (gone || !me()) return;
    renderChrome();
    renderers.forEach(function (fn) { fn(); });
    renderSettings();
  }

  // Remove account: asks for the password, removes the account (records stay), then opens the Register form
  $("[data-remove-account]").addEventListener("click", function () {
    var title = D.SIGNATORY_TITLE[role];
    openModal("Remove your " + title + " account?",
      "<p>This removes the " + title + " account of <strong>" + esc(me().name) + "</strong> (" + esc(me().idNumber) + ")" +
        (role === "dean" ? " and your saved signature" : "") + ". You will be signed out, and this page goes back to the Register form for the next " + title + ".</p>" +
      '<p class="modal-line">The records you made stay: ' + (role === "dean"
        ? "the clearances you signed keep your name and signature, and the students\u2019 clearance history is kept."
        : "the payments you confirmed, the official receipts and the students\u2019 settlements are kept.") + " This cannot be undone.</p>" +
      '<div class="field"><label for="remove-pw">Enter your password to confirm</label><input class="control" id="remove-pw" type="password" autocomplete="current-password" aria-describedby="remove-pw-error">' +
      '<p class="field-error" id="remove-pw-error" aria-live="polite"></p></div>',
      [
        { label: "Cancel", onClick: closeModal },
        { label: "Remove account", cls: "btn-danger", onClick: function () {
          var pw = $("#remove-pw").value;
          if (!setErr("remove-pw", pw ? "" : "Enter your password.")) return;
          if (!D.removeSignatory(role, pw)) { setErr("remove-pw", "Your password is not correct."); return; }
          closeModal();
          window.location.replace(role + "-login.html");
        } }
      ]);
    $("#remove-pw").focus();
  });

  $("#password-form").addEventListener("submit", function (event) {
    event.preventDefault();
    var cur = $("#pw-current").value, next = $("#pw-new").value, again = $("#pw-confirm").value;
    var ok = setErr("pw-current", cur ? "" : "Enter your current password.");
    ok = setErr("pw-new", next.length >= 8 ? (next === cur ? "Use a password different from your current one." : "") : "Use at least 8 characters.") && ok;
    ok = setErr("pw-confirm", again && again === next ? "" : "The passwords do not match.") && ok;
    if (!ok) return;
    if (!D.changeSignatoryPassword(role, cur, next)) { setErr("pw-current", "Your current password is not correct."); return; }
    event.target.reset();
    renderAll();
    toast("Your password was changed. Use it the next time you sign in.");
  });

  // Logout: ends the session, then opens the private sign-in page
  $("[data-logout]").addEventListener("click", function (event) {
    event.preventDefault();
    D.signatorySignOut(role);
    window.location.replace(role + "-login.html");
  });

  // Live updates: when another tab (student, administrator) changes the live data, redraw
  window.addEventListener("storage", function (event) { if (event.key === D.KEY) { D.load(); if (!accountOk()) return; renderAll(); } });
  document.addEventListener("visibilitychange", function () { if (!document.hidden) { D.load(); renderAll(); } });

  // Shared clicks: menu items, "Open ..." links and the close button of the pop-up
  document.addEventListener("click", function (event) {
    var sectionBtn = event.target.closest(".menu-item[data-section]");
    if (sectionBtn) { showSection(sectionBtn.getAttribute("data-section")); return; }
    var goBtn = event.target.closest("[data-go]");
    if (goBtn) { closeModal(); showSection(goBtn.getAttribute("data-go")); return; }
    if (event.target.closest('[data-action="close-modal"]')) closeModal();
  });

  // Tabs: a portal gives the function to call when a tab is chosen
  function bindTabs(name, onChange) {
    $$('[data-tabs="' + name + '"] .tab').forEach(function (tab) {
      tab.addEventListener("click", function () {
        $$('[data-tabs="' + name + '"] .tab').forEach(function (t) {
          var on = t === tab;
          t.classList.toggle("is-active", on);
          t.setAttribute("aria-pressed", String(on));
        });
        onChange(tab.getAttribute("data-tab"));
      });
    });
  }

  return {
    D: D, role: role, body: body, me: me, $: $, $$: $$, slot: slot, esc: esc, fmtDate: fmtDate, fmtDateTime: fmtDateTime,
    peso: peso, badge: badge, empty: empty, setErr: setErr, itemsSub: itemsSub, toast: toast,
    openModal: openModal, closeModal: closeModal, askReason: askReason,
    showSection: showSection, setBeforeShow: function (fn) { beforeShow = fn; },
    onRender: onRender, renderAll: renderAll, bindTabs: bindTabs
  };
})();