/* ==========================================================
   CloudClearance MC - Student portal behavior
   Uses the same live data as the other portals
   (admin-data.js: Supabase database through the Java server).
   ========================================================== */

(function () {
  "use strict";

  var D = CCData;
  var G = CCGateway;   // the payment checkout (gateway-mock.js)
  D.load();

  // Only a signed-in student can see this page. Opening it directly, after Logout, or after the
  // account was archived or removed goes back to the Sign in page.
  function signedIn() {
    var s = D.currentStudent();
    if (s && s.status !== "archived") return true;
    D.signOutStudent();
    window.location.replace("frontindex.html");
    return false;
  }
  if (!signedIn()) return;

  var body = document.body;

  /* ---------- Small helpers ---------- */

  function $(selector, root) { return (root || document).querySelector(selector); }
  function $$(selector, root) { return Array.prototype.slice.call((root || document).querySelectorAll(selector)); }
  function slot(name) { return $('[data-slot="' + name + '"]'); }
  function S() { return D.get(); }
  function me() { return D.currentStudent(); }
  function myRequest(term) { return D.requestOf(me().id, term); }
  function semLabel(sem) { return D.SEM_LABEL[sem]; }
  function termLabel(term) { return D.termLabel(term); }

  // Fills a term dropdown with the 8 terms: 1st Year · 1st sem ... 4th Year · 2nd sem
  function fillTermSelect(select, chosen, markLocked) {
    var stu = me();
    var html = "";
    for (var t = 1; t <= D.LAST_TERM; t++) {
      var state = D.termState(stu.id, t);
      var extra = state === "current" ? " (current)" : markLocked && state === "future" ? " (locked)" : "";
      html += '<option value="' + t + '">' + esc(termLabel(t) + extra) + "</option>";
    }
    select.innerHTML = html;
    select.value = String(chosen);
  }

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

  function cap(word) { return word.charAt(0).toUpperCase() + word.slice(1); }

  function empty(text, columns) {
    return columns
      ? '<tr><td class="empty" colspan="' + columns + '">' + esc(text) + "</td></tr>"
      : '<p class="empty">' + esc(text) + "</p>";
  }

  function validEmail(value) { return /^\S+@\S+\.\S+$/.test(value); }

  function setErr(id, message) {
    var input = document.getElementById(id);
    var error = document.getElementById(id + "-error");
    if (error) error.textContent = message || "";
    if (input) input.setAttribute("aria-invalid", message ? "true" : "false");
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
    if (typeof dlg.showModal === "function") dlg.showModal();
    else dlg.setAttribute("open", "");
  }

  function closeModal() {
    body.classList.remove("print-certificate", "print-doc");
    if (typeof dlg.close === "function") dlg.close();
    else dlg.removeAttribute("open");
  }

  dlg.addEventListener("close", function () { body.classList.remove("print-certificate", "print-doc"); });

  // Prints only the document inside the pop-up; choose "Save as PDF" to keep a soft copy
  function printDoc() {
    body.classList.add("print-doc");
    window.print();
  }

  /* ---------- Lists ---------- */

  function myPayments() {
    return S().payments.filter(function (p) { return p.studentId === me().id; });
  }

  // Words shown for the clearance request status
  // Clearance request: waiting for the Dean -> signed by the Dean -> released by the administrator
  var REQ_LABEL = { pending: "Waiting for the Dean", signed: "Signed by the Dean", confirmed: "Clearance confirmed", returned: "Returned" };

  /* ---------- Top bar ---------- */

  function renderChrome() {
    var stu = me();
    $("[data-me-name]").textContent = stu.name;
    $("[data-me-info]").textContent = stu.program + " · " + stu.year;
    $("[data-me-initial]").textContent = stu.name.charAt(0).toUpperCase();
  }

  /* ---------- Dashboard ---------- */

  function renderDashboard() {
    // The dashboard follows the student's current term (for example, 1st Year · 1st sem)
    var stu = me();
    var term = stu.term;
    var sem = D.termSem(term);
    var req = myRequest(term);
    var open = D.requestsOpen(sem);
    var ready = D.clearanceReadiness(stu.id, term);

    slot("dash-title").textContent = "Welcome, " + stu.name.split(" ")[0] + "!";
    slot("dash-sub").textContent = stu.number + " · " + stu.program + " · " + termLabel(term);

    slot("period-note").className = "period-note " + (open ? "period-note--open" : "period-note--closed");
    slot("period-note").textContent = requestDateText(sem);
    slot("fees-title").textContent = "Fee status · " + termLabel(term);
    renderEnrollBanner();

    var sum = ready.settlements;
    var fees = feeStatuses(sum);
    var cleared = fees.filter(function (f) { return f.cleared; }).length;

    function card(label, value, sub, tone) {
      return '<article class="stat"><p class="stat-label">' + esc(label) + '</p><p class="stat-value' + (tone ? " stat-value--" + tone : "") + '">' + value + "</p>" +
        '<p class="stat-sub">' + esc(sub) + "</p></article>";
    }
    slot("dash-stats").innerHTML =
      card("Clearance", req ? badge(REQ_LABEL[req.status] || D.requestStatus(req)) : badge("Not started"),
        req && req.status === "confirmed" ? "Released " + fmtDate(req.decided) : semLabel(sem) + (open ? " · requests are open" : " · requests are not open yet"), "badge") +
      card("Fees cleared", cleared + " of " + fees.length, peso(sum.paid) + " paid of " + peso(sum.total)) +
      card("Waiting for confirmation", String(ready.waiting.length), "the Treasurer confirms first, then the administrator");

    // The four steps to a clearance
    var steps = [
      { name: "Pay all your settlements", done: sum.allCovered },
      { name: "Payments confirmed by the Treasurer and the administrator", done: sum.allPaid && ready.waiting.length === 0 },
      { name: "Request clearance", done: !!req && req.status !== "returned" },
      { name: "Clearance confirmed", done: !!req && req.status === "confirmed" }
    ];
    var doneCount = steps.filter(function (x) { return x.done; }).length;
    var pct = Math.round(doneCount / steps.length * 100);
    slot("dash-progress").innerHTML =
      '<div class="progress" role="img" aria-label="' + pct + ' percent complete"><span class="progress-fill" style="width:' + pct + '%"></span></div>' +
      '<p class="mini">' + doneCount + " of " + steps.length + " steps done</p>" +
      '<ol class="steps">' + steps.map(function (x) {
        return '<li class="step step--' + (x.done ? "approved" : "pending") + '"><span class="step-dot" aria-hidden="true"></span>' +
          '<span class="step-name">' + esc(x.name) + "</span>" + badge(x.done ? "Done" : "Pending") + "</li>";
      }).join("") + "</ol>";

    // Fee status: each fee type is Cleared once all its settlements are paid
    slot("dash-fees").innerHTML = fees.length ? fees.map(feeRow).join("") : '<li class="mini">You have no fees.</li>';
    slot("dash-next").innerHTML = nextStepHtml(req, ready, open);
  }

  // The administrator's clearance request date for a semester, in words
  function requestDateText(sem) {
    var date = D.requestOpenDate(sem);
    if (!date) return semLabel(sem) + ": the administrator has not set the date for clearance requests yet.";
    return semLabel(sem) + ": " + (D.requestsOpen(sem) ? "clearance requests are open since " : "clearance requests open on ") + fmtDate(date + "T00:00:00") + ".";
  }

  // Groups the settlements by fee type: Cleared when every settlement of that fee is fully paid
  var FEE_ORDER = ["Department fee", "Intrams fee", "Expo fee", "Graduation fee"];

  function feeStatuses(sum) {
    var groups = {};
    sum.list.forEach(function (s) {
      var g = groups[s.feeType] || (groups[s.feeType] = { name: s.feeType, total: 0, paid: 0, balance: 0, final: true });
      g.total += s.amount; g.paid += s.paid; g.balance += s.balance;
      if (s.status !== "paid") g.final = false;
    });
    return Object.keys(groups).sort(function (a, b) { return FEE_ORDER.indexOf(a) - FEE_ORDER.indexOf(b); }).map(function (k) {
      var g = groups[k];
      // Cleared only after the administrator's final confirmation of every payment for it
      g.cleared = Math.round(g.balance * 100) === 0 && g.final;
      return g;
    });
  }

  function feeRow(f) {
    return '<li class="fee-row"><span class="fee-name">' + esc(f.name) + '<span class="sub">' + peso(f.paid) + " of " + peso(f.total) + " paid</span></span>" +
      badge(f.cleared ? "Cleared" : "Unsettled") + "</li>";
  }

  // One short next step under the fee status
  function nextStepHtml(req, ready, open) {
    var text, button;
    if (req && req.status === "confirmed") {
      text = "You are cleared for " + termLabel(ready.term) + ". Your clearance is ready to download.";
      button = '<button class="btn btn-gold" type="button" data-action="view-certificate" data-term="' + ready.term + '">View clearance</button>';
    } else if (req && req.status === "signed") {
      text = "The Dean signed your clearance. Wait for the administrator to release it to you.";
      button = '<button class="btn btn-ghost" type="button" data-go="clearance">Open My Clearance</button>';
    } else if (req && req.status === "pending") {
      text = "Your clearance request is waiting for the Dean to review and sign it.";
      button = '<button class="btn btn-ghost" type="button" data-go="clearance">Open My Clearance</button>';
    } else if (ready.ok && !open) {
      text = "All your " + termLabel(ready.term) + " fees are cleared. Wait for the clearance requests to open.";
      button = '<button class="btn btn-ghost" type="button" data-go="clearance">Open My Clearance</button>';
    } else if (ready.ok) {
      text = (req && req.status === "returned" ? "Your request was returned: " + esc(req.note) + " " : "") + "All your " + termLabel(ready.term) + " fees are cleared. You can now request your clearance.";
      button = '<button class="btn btn-gold" type="button" data-go="clearance"' + (open ? "" : " disabled") + ">Request Clearance</button>";
    } else if (!ready.settlements.allPaid) {
      text = "Pay your unsettled " + termLabel(ready.term) + " fees to clear them.";
      button = '<button class="btn btn-gold" type="button" data-go="payments">Pay settlements</button>';
    } else {
      text = "Your fees are paid. Wait for the administrator to confirm your receipts.";
      button = '<button class="btn btn-ghost" type="button" data-go="receipts">Open Receipts</button>';
    }
    return '<p class="dash-next-text">' + text + "</p>" + button;
  }

  /* ---------- My Clearance ---------- */

  // My settlements: each settlement, its cost, what was paid and its status
  var SETTLE_LABEL = { paid: "Paid", waiting: "Waiting for confirmation", partial: "Partially paid", unpaid: "Unpaid" };

  // Enrollment: shown on the dashboard when the student's current term is finished
  function renderEnrollBanner() {
    var stu = me();
    var st = D.enrollStatus(stu.id);
    var el = slot("enroll-banner");
    if (st.reason === "not-finished" || st.reason === "archived") { el.hidden = true; el.innerHTML = ""; return; }
    el.hidden = false;
    var e = D.enrollment();
    if (st.can) {
      el.className = "enroll-banner enroll-banner--open";
      el.innerHTML = '<div><p class="enroll-title">Enrollment is open' + (e.end ? " until " + esc(D.dateText(e.end)) : "") + '</p><p class="enroll-text">You finished ' + esc(termLabel(stu.term)) +
        ". Enroll in <strong>" + esc(termLabel(st.next)) + "</strong> to see its settlements.</p></div>" +
        '<button class="btn btn-gold" type="button" data-action="enroll">Proceed to enrollment</button>';
    } else if (st.reason === "last") {
      el.className = "enroll-banner";
      el.innerHTML = '<div><p class="enroll-title">You finished all 4 years</p><p class="enroll-text">Your 4th Year · 2nd sem is cleared. Download your clearances in My Clearance. ' +
        "The administrator will archive your account; your records are kept.</p></div>";
    } else {
      // Not open for this student yet: show the exact dates when they are set for the student's semester
      var phase = D.enrollPhase(), mine = e.open && e.sem === D.termSem(st.next);
      var period = e.start ? D.dateText(e.start) + " to " + D.dateText(e.end) : "";
      var text = mine && phase === "scheduled"
        ? "Enrollment for the " + esc(semLabel(e.sem)) + " is from <strong>" + esc(period) + "</strong>. Come back on " + esc(D.dateText(e.start)) + " to enroll in <strong>" + esc(termLabel(st.next)) + "</strong>."
        : mine && phase === "ended"
          ? "Enrollment for the " + esc(semLabel(e.sem)) + " ended on " + esc(D.dateText(e.end)) + ". Please contact the College of Computer Studies to enroll in <strong>" + esc(termLabel(st.next)) + "</strong>."
          : "Wait for the administrator to set the enrollment dates for the " + esc(semLabel(D.termSem(st.next))) + ". Then you can enroll in <strong>" + esc(termLabel(st.next)) + "</strong>.";
      el.className = "enroll-banner";
      el.innerHTML = '<div><p class="enroll-title">' + esc(termLabel(stu.term)) + ' is finished</p><p class="enroll-text">' + text + "</p></div>";
    }
  }

  // The enrollment step: shown by itself after signing in when enrollment is open
  // Ready for the next semester: a pop-up with two choices. "Proceed to enrollment" signs the
  // student out and opens the enrollment form on the main page (Student ID number, year level
  // and semester, password). "Not now" closes it; the banner keeps the same button.
  // It opens by itself each time the dashboard opens while the student can enroll.
  function askEnroll() {
    var stu = me();
    var st = D.enrollStatus(stu.id);
    if (!st.can) return;
    var e = D.enrollment();
    openModal("You are ready to proceed",
      "<p>You finished all settlements of <strong>" + esc(termLabel(stu.term)) + "</strong> and your clearance is released.</p>" +
      '<p class="modal-line">Enrollment for <strong>' + esc(termLabel(st.next)) + "</strong> is open" + (e.end ? " until " + esc(D.dateText(e.end)) : "") + ". " +
      "Do you want to proceed?" + "</p>" +
      '<p class="mini">You will be signed out. On the enrollment form, type your Student ID number (' + esc(stu.number) + "), choose <strong>" + esc(termLabel(st.next)) +
      "</strong>, and your password. Your clearances and receipts of earlier terms stay in My Clearance and Receipts.</p>",
      [
        { label: "Not now", onClick: closeModal },
        { label: "Proceed to enrollment", cls: "btn-gold", onClick: function () {
          closeModal();
          try { localStorage.setItem("cc_enroll_pending", stu.number); } catch (e2) { /* storage unavailable */ }
          D.signOutStudent();
          window.location.href = "frontindex.html#enroll";
        } }
      ]);
  }

  // The term shown in My Clearance (the student's current term at first)
  var clTerm = null;

  function renderSettlements(sum, term) {
    var stu = me();
    var before = D.termState(stu.id, term) === "before";
    var fees = before ? [] : feeStatuses(sum);
    slot("settlements-year").textContent = termLabel(term);
    slot("settlements-fees").innerHTML = fees.map(function (f) {
      return '<li class="fee-chip">' + esc(f.name) + badge(f.cleared ? "Cleared" : "Unsettled") + "</li>";
    }).join("");
    slot("settlements-table").innerHTML =
      '<table class="table-settlements"><thead><tr><th scope="col">Settlement</th><th scope="col" class="num">Cost</th>' +
      '<th scope="col" class="num">Paid</th><th scope="col" class="num">Balance</th><th scope="col">Status</th></tr></thead><tbody>' +
      (!before && sum.list.length ? sum.list.map(function (s) {
        var note = s.status === "paid" ? '<span class="sub">Confirmed by the administrator</span>'
          : s.status === "waiting" || s.status === "partial" && !s.receiptConfirmed ? '<span class="sub">Treasurer confirms, then the administrator</span>' : "";
        var extra = (s.description ? " \u00b7 " + esc(s.description) : "") + (s.deadline && s.status !== "paid" ? '<span class="sub">Pay by ' + esc(D.dateText(s.deadline)) + "</span>" : "");
        return "<tr><td>" + esc(s.name) + '<span class="sub">' + esc(s.feeType) + extra + '</span></td><td class="num">' + peso(s.amount) + '</td><td class="num">' + peso(s.paid) +
          '</td><td class="num">' + peso(s.balance) + "</td><td>" + badge(SETTLE_LABEL[s.status]) + note + "</td></tr>";
      }).join("") : empty(before ? "No records for " + termLabel(term) + ". You started using CloudClearance MC in " + termLabel(stu.startTerm) + "." : "You have no settlements this term.", 5)) +
      "</tbody>" + (!before && sum.list.length ? '<tfoot><tr><th>Total</th><th class="num">' + peso(sum.total) + '</th><th class="num">' + peso(sum.paid) +
        '</th><th class="num">' + peso(sum.balance) + "</th><th>" + sum.paidCount + " of " + sum.list.length + " paid</th></tr></tfoot>" : "") + "</table>";
  }

  function renderClearance() {
    var stu = me();
    // Start on the current term; a future (locked) term can never stay chosen
    if (clTerm == null || D.termState(stu.id, clTerm) === "future") clTerm = stu.term;
    var term = clTerm;
    var state = D.termState(stu.id, term);
    fillTermSelect($("[data-sem-select]"), term, true);

    var req = myRequest(term);
    var sem = D.termSem(term);
    var open = D.requestsOpen(sem);
    var ready = D.clearanceReadiness(stu.id, term);
    var canRequest = state === "current" && ready.ok && open && (!req || req.status === "returned");

    slot("request-title").textContent = "Request clearance · " + termLabel(term);

    // What is needed before requesting
    var sum = ready.settlements;
    var lines = [];
    if (state === "before") {
      lines.push({ info: true, text: "You did not use CloudClearance MC in " + termLabel(term) + ", so there are no records for it." });
    } else {
      lines.push({ ok: stu.program === "BSCS", text: "BSCS student of the College of Computer Studies" });
      lines.push({ ok: sum.allPaid, text: termLabel(term) + " settlements paid: " + sum.paidCount + " of " + sum.list.length + " (" + peso(sum.paid) + " of " + peso(sum.total) + ")" });
      lines.push({ ok: ready.waiting.length === 0, text: ready.waiting.length ? ready.waiting.length + " payment(s) still waiting for confirmation" : "No payments waiting for confirmation" });
      if (state === "current") lines.push({ ok: open, text: requestDateText(sem) });
      if (state === "past") lines.push({ info: true, text: "This is an earlier term (history). It is read only." });
    }
    renderSettlements(sum, term);
    slot("ready-list").innerHTML = lines.map(function (l) {
      return '<li class="' + (l.info ? "is-info" : l.ok ? "is-ok" : "is-missing") + '">' + esc(l.text) + "</li>";
    }).join("") +
      (req && req.status === "pending" ? '<li class="is-info">Your request was sent. Wait for the Dean to review and sign it.</li>' : "") +
      (req && req.status === "signed" ? '<li class="is-info">The Dean signed your clearance. Wait for the administrator to release it to you.</li>' : "") +
      (req && req.status === "confirmed" ? '<li class="is-info">Your ' + esc(termLabel(term)) + " clearance is confirmed. View it below.</li>" : "");

    var btn = slot("request-btn");
    btn.disabled = !canRequest;
    btn.textContent = req && req.status === "returned" ? "Request Clearance again" : "Request Clearance";
    btn.hidden = state !== "current" || (!!req && req.status !== "returned");

    // Every clearance request of all terms, like the Receipts table: status and a View button once confirmed
    var mine = S().requests.filter(function (r) { return r.studentId === stu.id; })
      .sort(function (a, b) { return a.term - b.term; });
    slot("clearance-table").innerHTML =
      "<table class=\"table-myclearance\"><thead><tr><th scope=\"col\">Term</th><th scope=\"col\">Requested</th><th scope=\"col\">Purpose</th>" +
      "<th scope=\"col\">Status</th><th scope=\"col\">Action</th></tr></thead><tbody>" +
      (mine.length ? mine.map(function (r) {
        var action = r.status === "confirmed"
          ? '<button class="btn btn-gold btn-sm" type="button" data-action="view-certificate" data-term="' + r.term + '">View clearance</button>'
          : '<span class="mini">' + (r.status === "returned" ? "Request again above" : r.status === "signed" ? "Waiting for release" : "Waiting for the Dean") + "</span>";
        var status = badge(REQ_LABEL[r.status] || D.requestStatus(r)) +
          (r.status === "returned" && r.note ? '<span class="sub">' + esc(r.note) + "</span>" : "") +
          (r.status === "confirmed" ? '<span class="sub">Released ' + fmtDate(r.decided) + "</span>" : "");
        return "<tr><td>" + esc(termLabel(r.term)) + "</td><td>" + fmtDate(r.date) + "</td><td>" + esc(r.purpose) + "</td><td>" + status + "</td><td>" + action + "</td></tr>";
      }).join("") : empty("You have not requested clearance yet.", 5)) + "</tbody></table>";
  }

  // Choosing a term. Earlier terms are history (read only); a later term stays locked until the
  // student finishes the current term and enrolls in the next one.
  function chooseTerm(term) {
    var stu = me();
    if (D.termState(stu.id, term) !== "future") { clTerm = term; renderClearance(); return; }
    $("[data-sem-select]").value = String(clTerm);
    var sum = D.settlementSummary(stu.id, stu.term);
    var req = myRequest(stu.term);
    openModal("You can't open " + termLabel(term) + " yet",
      '<p class="lock-note">You are in <strong>' + esc(termLabel(stu.term)) + "</strong>. A later term opens only after you finish your current term and enroll in the next one:</p>" +
      '<ul class="ready-list">' +
        '<li class="' + (sum.allPaid ? "is-ok" : "is-missing") + '">Clear all your ' + esc(termLabel(stu.term)) + " settlements (" + sum.paidCount + " of " + sum.list.length + " paid)</li>" +
        '<li class="' + (req && req.status === "confirmed" ? "is-ok" : "is-missing") + '">Have your ' + esc(termLabel(stu.term)) + " clearance signed and confirmed" +
          (req ? " (" + esc(REQ_LABEL[req.status] || D.requestStatus(req)).toLowerCase() + ")" : " (not requested yet)") + "</li>" +
        '<li class="is-missing">Enroll in the next term when the administrator opens enrollment</li>' +
      "</ul>",
      [{ label: "OK", cls: "btn-gold", onClick: closeModal }]);
  }

  // Step 1 of a clearance: choose the purpose and send the request
  function requestClearance() {
    var stu = me();
    var term = stu.term;
    var ready = D.clearanceReadiness(stu.id, term);
    if (!ready.ok || !D.requestsOpen(D.termSem(term))) return;
    openModal("Request clearance · " + termLabel(term),
      '<div class="field field--narrow"><label for="request-purpose">Purpose</label>' +
        '<select class="control" id="request-purpose" aria-describedby="request-purpose-error">' +
        '<option value="">Select one</option><option>End of term</option><option>Transfer</option>' +
        (D.termYear(term) === 4 ? "<option>Graduation</option>" : "") + "</select>" +
        '<p class="field-error" id="request-purpose-error" aria-live="polite"></p></div>' +
      '<p class="modal-line"><strong>Your confirmed ' + esc(termLabel(term)) + ' payments</strong></p>' +
      '<div class="table-wrap"><table><thead><tr><th>Reference receipt no.</th><th>Purpose</th><th>Amount</th></tr></thead><tbody>' +
        ready.confirmed.map(function (p) { return "<tr><td>" + esc(p.receiptNo) + "</td><td>" + esc(p.purpose) + "</td><td>" + peso(p.amount) + "</td></tr>"; }).join("") +
      "</tbody></table></div>" +
      '<p class="mini">Your request goes to the College of Computer Studies. Follow its status here in My Clearance.</p>',
      [
        { label: "Cancel", onClick: closeModal },
        { label: "Send request", cls: "btn-gold", onClick: function () {
          var purpose = $("#request-purpose").value;
          setErr("request-purpose", purpose ? "" : "Select the purpose of your clearance.");
          if (!purpose) return;
          closeModal();
          D.requestClearance(stu.id, purpose, term);
          renderAll();
          toast("Your " + termLabel(term) + " clearance request was sent. Follow its status in My Clearance.");
        } }
      ]);
    $("#request-purpose").focus();
  }

  // The actual clearance of a term, with Download (print or save as PDF)
  function viewCertificate(term) {
    var req = myRequest(term || me().term);
    if (!req || req.status !== "confirmed" || !req.certificate) return;
    openModal("Student clearance · " + termLabel(req.term), D.clearanceHtml(req), [
      { label: "Close", onClick: closeModal },
      { label: "Download clearance", cls: "btn-gold", onClick: function () { body.classList.add("print-certificate"); window.print(); } }
    ]);
  }

  /* ---------- Payments & Receipts ---------- */

  // Status shown to the student for one payment, including its official receipt
  function paymentStatus(p) {
    var rec = D.receiptOfPayment(p.id);
    if (p.status === "rejected") return badge("Rejected") + '<span class="sub">' + esc(p.note || "Contact the Treasurer.") + "</span>";
    if (rec && rec.status === "issued") return badge("Receipt issued") + '<span class="sub">Confirmed ' + fmtDate(rec.issued) + "</span>";
    if (D.paymentStage(p) === "admin") return badge("Pending") + '<span class="sub">Confirmed by the Treasurer, waiting for the administrator</span>';
    if (p.status === "pending" || rec) return badge("Pending") + '<span class="sub">Waiting for the Treasurer to confirm</span>';
    return badge("Verified") + '<span class="sub">Payment received</span>';
  }

  // The fee types the student can pay now: the ones in their current term (set by the administrator
  // in Fee Management) that still have something to pay. A fully paid (Cleared) fee type is left out.
  function feeTypesOf(stu) {
    var unpaid = D.settlementsOf(stu.id, stu.term).filter(function (s) { return s.balance > 0; }).map(function (s) { return s.feeType; });
    return FEE_ORDER.filter(function (f) { return unpaid.indexOf(f) > -1; });
  }

  // Fills the Fee type list with only the fee types of the signed-in student
  function fillFeeTypes() {
    var select = $("#receipt-purpose");
    var allowed = feeTypesOf(me());
    var current = select.value;
    var shown = Array.prototype.slice.call(select.options, 1).map(function (o) { return o.value; });
    if (shown.join("|") === allowed.join("|")) return;
    select.innerHTML = '<option value="">Select one</option>' + allowed.map(function (f) { return "<option>" + esc(f) + "</option>"; }).join("");
    select.value = allowed.indexOf(current) > -1 ? current : "";
    if (select.value !== current) showPayItems();
  }

  // The term shown in Receipts (the student's current term at first)
  var rcTerm = null;

  function renderPayments() {
    fillFeeTypes();
    if (rcTerm == null) rcTerm = me().term;
    fillTermSelect($("[data-receipts-sem]"), rcTerm, false);
    var list = myPayments().filter(function (p) { return p.term === rcTerm; })
      .sort(function (a, b) { return new Date(b.date) - new Date(a.date); });
    slot("receipts-table").innerHTML =
      "<table class=\"table-receipts\"><thead><tr><th scope=\"col\">Reference receipt no.</th><th scope=\"col\">Method</th><th scope=\"col\">Purpose</th><th scope=\"col\">Amount</th>" +
      "<th scope=\"col\">Paid on</th><th scope=\"col\">Status</th><th scope=\"col\">Action</th></tr></thead><tbody>" +
      (list.length ? list.map(function (p) {
        var rec = D.receiptOfPayment(p.id);
        // The receipt can be viewed once the administrator confirms it
        var action;
        if (p.status === "rejected") action = '<span class="mini">No receipt</span>';
        else if (rec && rec.status === "issued") action = '<button class="btn btn-gold btn-sm" type="button" data-action="view-receipt" data-id="' + rec.id + '">View receipt</button>';
        else action = '<span class="mini">Waiting for confirmation</span>';
        return "<tr><td>" + esc(p.receiptNo) + "</td><td>" + esc(p.method || "—") + "</td><td>" + esc(p.purpose) + "</td><td>" +
          peso(p.amount) + "</td><td>" + fmtDate(p.date) + "</td><td>" + paymentStatus(p) + "</td><td>" + action + "</td></tr>";
      }).join("") : empty("No records for " + termLabel(rcTerm) + " yet.", 7)) + "</tbody></table>";
  }

  // One official receipt (sent by the Treasurer or the administrator), with a download button
  function viewReceipt(id) {
    var rec = D.receiptById(id);
    if (!rec || rec.studentId !== me().id || rec.status !== "issued") return;
    openModal("Official receipt " + D.payment(rec.paymentId).receiptNo, D.receiptHtml(rec), [
      { label: "Close", onClick: closeModal },
      { label: "Download receipt", cls: "btn-gold", onClick: printDoc }
    ]);
  }

  // All of the student's payments in one document
  function paymentSummary() {
    var stu = me();
    var list = myPayments().sort(function (a, b) { return new Date(a.date) - new Date(b.date); });
    var verified = list.filter(function (p) { return p.status === "verified"; });
    var total = verified.reduce(function (sum, p) { return sum + p.amount; }, 0);

    openModal("Payment summary",
      '<div class="summary-doc">' +
        '<div class="or-head"><p class="or-school">MABINI COLLEGES, INC.</p><p class="or-address">Daet, Camarines Norte</p>' +
        '<h3 class="or-title">PAYMENT SUMMARY</h3></div>' +
        '<dl class="or-meta">' +
          "<div><dt>Student</dt><dd>" + esc(stu.name) + " (" + esc(stu.number) + ")</dd></div>" +
          "<div><dt>Department and year</dt><dd>" + esc(stu.program) + " · " + esc(stu.year) + "</dd></div>" +
          "<div><dt>Prepared on</dt><dd>" + fmtDateTime(new Date().toISOString()) + "</dd></div>" +
          "<div><dt>Number of payments</dt><dd>" + list.length + "</dd></div>" +
        "</dl>" +
        "<table><thead><tr><th>Reference receipt no.</th><th>Method</th><th>Purpose</th><th>Date</th><th>Status</th><th>Official receipt</th><th class=\"or-amt\">Amount</th></tr></thead><tbody>" +
        (list.length ? list.map(function (p) {
          var rec = D.receiptOfPayment(p.id);
          return "<tr><td>" + esc(p.receiptNo) + "</td><td>" + esc(p.method || "—") + "</td><td>" + esc(p.purpose) + "</td><td>" + fmtDate(p.date) + "</td><td>" +
            esc(cap(p.status)) + "</td><td>" + esc(rec && rec.status === "issued" ? "Issued " + fmtDate(rec.issued) : "—") + '</td><td class="or-amt">' + peso(p.amount) + "</td></tr>";
        }).join("") : '<tr><td colspan="7" class="or-empty">No payments yet.</td></tr>') +
        "</tbody></table>" +
        '<p class="summary-total">Total of verified payments: ' + peso(total) + "</p>" +
        '<p class="or-foot">This is a system-generated summary of CloudClearance MC. Pending and rejected payments are listed but not counted in the total.</p>' +
      "</div>",
      [
        { label: "Close", onClick: closeModal },
        { label: "Download summary", cls: "btn-gold", onClick: printDoc }
      ]);
  }

  /* ---------- Profile & Settings ---------- */

  function renderProfile() {
    var stu = me();
    slot("profile-details").innerHTML =
      "<div><dt>Full name</dt><dd>" + esc(stu.name) + "</dd></div>" +
      "<div><dt>Student ID number</dt><dd>" + esc(stu.number) + "</dd></div>" +
      "<div><dt>Department</dt><dd>" + esc(stu.program) + "</dd></div>" +
      "<div><dt>Year</dt><dd>" + esc(stu.year) + "</dd></div>" +
      "<div><dt>Contact No.</dt><dd>" + esc(stu.contact || "Not added yet") + "</dd></div>";
    // Do not overwrite the Contact No. while the student is typing it
    if (document.activeElement !== $("#stu-contact")) $("#stu-contact").value = stu.contact || "";
  }

  /* ---------- Render everything ---------- */

  function renderAll() {
    renderChrome();
    renderDashboard();
    renderClearance();
    renderPayments();
    renderProfile();
  }

  /* ---------- Menu show / hide and section switching ---------- */

  var toggle = $("[data-sidebar-toggle]");
  var scrim = $("[data-nav-scrim]");
  var phone = window.matchMedia("(max-width: 900px)");

  function setMenu(open) {
    if (phone.matches) {
      body.classList.toggle("sidebar-open", open);
      scrim.hidden = !open;
    } else {
      body.classList.toggle("sidebar-collapsed", !open);
    }
    toggle.setAttribute("aria-expanded", String(open));
  }

  function menuIsOpen() {
    return phone.matches ? body.classList.contains("sidebar-open") : !body.classList.contains("sidebar-collapsed");
  }

  function resetForScreen() {
    body.classList.remove("sidebar-open", "sidebar-collapsed");
    scrim.hidden = true;
    toggle.setAttribute("aria-expanded", String(!phone.matches));
  }

  // Payments are closed when every settlement of the current term is fully paid
  // (unless a payment is still in progress)
  function paymentsClosed() {
    var stu = me();
    return D.settlementSummary(stu.id, stu.term).allCovered && !readActive();
  }

  function explainPaymentsClosed() {
    var stu = me();
    var sum = D.settlementSummary(stu.id, stu.term);
    var fees = feeStatuses(sum);
    var req = myRequest(stu.term);
    var waiting = D.clearanceReadiness(stu.id, stu.term).waiting.length;
    var next = req && req.status === "confirmed"
      ? "Your " + esc(termLabel(stu.term)) + " clearance is confirmed. Payments open again when you enroll in the next term."
      : req && req.status === "signed"
        ? "The Dean signed your clearance. Wait for the administrator to release it."
      : req && req.status === "pending"
        ? "Your clearance request is waiting for the Dean to review and sign it."
        : "Next step: request your clearance in My Clearance.";
    openModal("Payments are closed",
      '<p class="lock-note">You have fully paid all your <strong>' + esc(termLabel(stu.term)) + "</strong> settlements, so there is nothing left to pay:</p>" +
      '<ul class="ready-list">' + fees.map(function (f) {
        return '<li class="is-ok">' + esc(f.name) + " · Cleared (" + peso(f.paid) + " of " + peso(f.total) + ")</li>";
      }).join("") + "</ul>" +
      (waiting ? '<p class="mini">' + waiting + (waiting === 1 ? " receipt is" : " receipts are") + " still waiting for the administrator to confirm.</p>" : "") +
      '<p class="modal-line">' + next + "</p>",
      [
        { label: "OK", onClick: closeModal },
        { label: "Open My Clearance", cls: "btn-gold", onClick: function () { closeModal(); showSection("clearance"); } }
      ]);
  }

  function showSection(name) {
    if (name === "payments" && paymentsClosed()) { explainPaymentsClosed(); return; }
    $$("[data-panel]").forEach(function (panel) {
      panel.hidden = panel.getAttribute("data-panel") !== name;
    });
    $$(".menu-item[data-section]").forEach(function (item) {
      var active = item.getAttribute("data-section") === name;
      item.classList.toggle("is-active", active);
      if (active) item.setAttribute("aria-current", "page");
      else item.removeAttribute("aria-current");
    });
    if (phone.matches) setMenu(false);
    window.scrollTo(0, 0);
  }

  toggle.addEventListener("click", function () { setMenu(!menuIsOpen()); });
  scrim.addEventListener("click", function () { setMenu(false); });
  if (phone.addEventListener) phone.addEventListener("change", resetForScreen);
  resetForScreen();

  document.addEventListener("keydown", function (event) {
    if (event.key === "Escape" && phone.matches && menuIsOpen() && !dlg.open) {
      setMenu(false);
      toggle.focus();
    }
  });

  /* ---------- Clicks ---------- */

  document.addEventListener("click", function (event) {
    var sectionBtn = event.target.closest(".menu-item[data-section]");
    if (sectionBtn) { showSection(sectionBtn.getAttribute("data-section")); return; }

    var goBtn = event.target.closest("[data-go]");
    if (goBtn) { closeModal(); showSection(goBtn.getAttribute("data-go")); return; }

    var el = event.target.closest("[data-action]");
    if (!el) return;
    var action = el.getAttribute("data-action");
    var id = parseInt(el.getAttribute("data-id"), 10);

    if (action === "close-modal") closeModal();

    else if (action === "view-certificate") viewCertificate(parseInt(el.getAttribute("data-term"), 10) || null);

    else if (action === "enroll") askEnroll();

    else if (action === "view-receipt") viewReceipt(id);

    else if (action === "request-clearance") requestClearance();
    else if (action === "pay-back") setPayStep("review");
    else if (action === "pay-now") payNow();
    else if (action === "pay-open") openPaymentTab();
    else if (action === "pay-cancel") {
      G.cancelCheckout(pay.checkoutId);
      if (pay.tab && !pay.tab.closed) { try { pay.tab.close(); } catch (e) { /* ignore */ } }
      checkPayStatus();
    }
    else if (action === "pay-retry") retryPayment();
    else if (action === "pay-new") resetPayment();
    else if (action === "pay-add-item") {
      var list = readPayItems();
      list.push("");
      renderPayItems(list);
      $$("[data-pay-desc]").pop().focus();
    }
    else if (action === "pay-remove-item") {
      var kept = readPayItems();
      kept.splice(parseInt(el.getAttribute("data-index"), 10), 1);
      renderPayItems(kept);
    }

    else if (action === "payment-summary") paymentSummary();
  });

  /* ---------- Forms ---------- */

  /* ---------- Paying a fee: Review -> Method -> Processing -> Done ---------- */
  // The payment itself happens on the payment page in a new tab (see gateway-mock.js).
  // This tab never decides the result by itself: it always asks G.getStatus.
  // Later phase: G.createCheckout and G.getStatus become calls to the Java back end.

  var ACTIVE_KEY = "cc_active_checkout";   // the payment in progress, so a reload can continue it
  var POLL_SECONDS = 3;

  var pay = {
    step: "review",
    details: null,      // { purpose, amount }
    method: "",
    checkoutId: null,
    checkoutUrl: "",
    tab: null,          // the payment page tab
    blocked: false,     // true when the browser blocked the new tab
    busy: false,        // stops double payments
    timer: null,
    ticks: 0
  };

  function saveActive() {
    try {
      localStorage.setItem(ACTIVE_KEY, JSON.stringify({
        studentId: me().id, checkoutId: pay.checkoutId, checkoutUrl: pay.checkoutUrl,
        details: pay.details, method: pay.method
      }));
    } catch (e) { /* storage unavailable */ }
  }

  function readActive() {
    try { return JSON.parse(localStorage.getItem(ACTIVE_KEY)); } catch (e) { return null; }
  }

  function clearActive() {
    try { localStorage.removeItem(ACTIVE_KEY); } catch (e) { /* storage unavailable */ }
  }

  function setPayStep(name) {
    pay.step = name;
    var order = ["review", "method", "processing", "done"];
    var at = order.indexOf(name);
    $$("[data-pay-step]").forEach(function (el) { el.hidden = el.getAttribute("data-pay-step") !== name; });
    $$("[data-pay-dot]").forEach(function (li) {
      var i = order.indexOf(li.getAttribute("data-pay-dot"));
      li.classList.toggle("is-done", i < at);
      li.classList.toggle("is-current", i === at);
      if (i === at) li.setAttribute("aria-current", "step");
      else li.removeAttribute("aria-current");
    });
  }

  function payRows(extra) {
    return '<dl class="details">' +
      "<div><dt>Pay to</dt><dd>College of Computer Studies, Mabini Colleges, Inc.</dd></div>" +
      "<div><dt>Student</dt><dd>" + esc(me().name) + " (" + esc(me().number) + ")</dd></div>" +
      "<div><dt>Fee type</dt><dd>" + esc(pay.details.purpose) + "</dd></div>" +
      ((pay.details.items || []).length ? '<div class="details-wide"><dt>Paying for</dt><dd>' + pay.details.items.map(function (it) { return esc(it.name) + " (" + peso(it.amount) + ")"; }).join(", ") + "</dd></div>" : "") +
      "<div><dt>Contact No.</dt><dd>" + esc(me().contact || "Not added yet") + "</dd></div>" +
      (extra || "") +
    "</dl>";
  }

  /* Step 2: Method */

  function showMethodStep() {
    slot("method-list").innerHTML = G.METHODS.map(function (m) {
      return '<label class="method-option">' +
        '<input type="radio" name="pay-method" value="' + esc(m.name) + '"' + (pay.method === m.name ? " checked" : "") + ">" +
        '<span class="method-name">' + esc(m.name) + "</span>" +
        '<span class="method-kind">' + esc(m.kind) + " · " + esc(m.how) + "</span>" +
      "</label>";
    }).join("");
    slot("pay-summary").innerHTML = payRows() +
      '<div class="order-total"><span>Total payment</span><strong>' + peso(pay.details.amount) + "</strong></div>";
    slot("pay-now").textContent = "Pay " + peso(pay.details.amount);
    slot("pay-now").disabled = false;
    setErr("pay-method", "");
    setPayStep("method");
  }

  // Pressing Pay: open the new tab at once (so the browser does not block it),
  // then create the checkout and send the tab to the payment page.
  function payNow() {
    if (pay.busy) return;
    var picked = $('input[name="pay-method"]:checked');
    if (!picked) { setErr("pay-method", "Choose how you want to pay."); return; }
    // The payment page only accepts the Contact No. saved in the student's profile
    if (!me().contact) {
      setErr("pay-method", "Add your Contact No. in Profile & Settings first. The payment page only accepts that number.");
      return;
    }

    pay.busy = true;
    slot("pay-now").disabled = true;
    pay.method = picked.value;

    pay.tab = window.open("", "_blank");
    pay.blocked = !pay.tab;
    if (pay.tab) {
      try {
        pay.tab.document.write('<!DOCTYPE html><title>Opening payment page</title>' +
          '<p style="font-family:sans-serif;padding:32px;color:#0f2742">Opening the payment page. Please wait.</p>');
      } catch (e) { /* the tab may not allow writing */ }
    }

    renderProcessing("Creating your payment…");
    setPayStep("processing");

    setTimeout(function () {
      var res = G.createCheckout(me().id, pay.details.purpose, pay.details.amount, pay.method, pay.details.items || []);
      pay.checkoutId = res.checkoutId;
      pay.checkoutUrl = res.checkoutUrl;
      saveActive();
      if (pay.tab && !pay.tab.closed) pay.tab.location.href = pay.checkoutUrl;
      else pay.blocked = true;
      pay.busy = false;
      renderProcessing();
      startPolling();
    }, 800);
  }

  // Used when the tab was blocked or closed: a click always opens it
  function openPaymentTab() {
    if (!pay.checkoutUrl) return;
    pay.tab = window.open(pay.checkoutUrl, "_blank");
    pay.blocked = !pay.tab;
    renderProcessing();
  }

  /* Step 3: Processing */

  function timeLeft(st) {
    var ms = Math.max(0, new Date(st.expiresAt).getTime() - Date.now());
    var m = Math.floor(ms / 60000);
    var s = Math.floor((ms % 60000) / 1000);
    return m + ":" + (s < 10 ? "0" : "") + s;
  }

  function renderProcessing(message) {
    var st = pay.checkoutId ? G.getStatus(pay.checkoutId) : null;
    slot("pay-processing").innerHTML =
      '<div class="pay-center">' +
        '<span class="spinner spinner--lg" aria-hidden="true"></span>' +
        "<h3>Processing your payment</h3>" +
        (message
          ? '<p class="mini">' + esc(message) + "</p>"
          : pay.blocked
            ? '<p class="pay-warn">Your browser blocked the payment page. Press <strong>Continue to payment</strong> to open it.</p>'
            : "<p>Complete your <strong>" + esc(pay.method) + "</strong> payment of <strong>" + peso(pay.details.amount) +
              "</strong> on the payment page that opened in a new tab. This page updates by itself.</p>") +
        (st ? '<p class="mini">The payment link expires in <strong data-slot="pay-countdown">' + timeLeft(st) + "</strong>.</p>" : "") +
      "</div>" +
      (message ? "" :
        '<div class="form-actions form-actions--center">' +
          '<button class="btn btn-ghost" type="button" data-action="pay-cancel">Cancel payment</button>' +
          '<button class="btn ' + (pay.blocked ? "btn-gold" : "btn-ghost") + '" type="button" data-action="pay-open">' +
            (pay.blocked ? "Continue to payment" : "Open payment page again") + "</button>" +
        "</div>");
  }

  // Checks the status every 3 seconds, in case the payment tab was closed early.
  // It stops by itself when the payment ends; a link left unpaid expires after 10 minutes.
  function startPolling() {
    stopPolling();
    pay.ticks = 0;
    pay.timer = setInterval(function () {
      pay.ticks += 1;
      var st = G.getStatus(pay.checkoutId);
      var cd = slot("pay-countdown");
      if (st && cd) cd.textContent = timeLeft(st);
      if (pay.ticks % POLL_SECONDS === 0) checkPayStatus();
    }, 1000);
  }

  function stopPolling() {
    if (pay.timer) clearInterval(pay.timer);
    pay.timer = null;
  }

  function checkPayStatus() {
    if (!pay.checkoutId || pay.step !== "processing") return;
    var st = G.getStatus(pay.checkoutId);
    if (!st) return;
    if (st.status === "pending" && !st.review) return;
    stopPolling();
    D.load();
    renderAll();
    showPayResult(st);
  }

  /* Step 4: Done */

  var RESULT = {
    failed: { title: "Payment failed", text: "Your payment was declined, so no money was taken. You can try again or choose another method." },
    cancelled: { title: "Payment cancelled", text: "The payment was cancelled, so no money was taken. You can try again when you are ready." },
    expired: { title: "Payment link expired", text: "The payment was not completed within " + G.LIFETIME_MIN + " minutes, so no money was taken. Please try again." }
  };

  var ICON_OK = '<div class="pay-icon pay-icon--ok" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg></div>';
  var ICON_NO = '<div class="pay-icon pay-icon--no" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"><path d="M6 6l12 12M18 6 6 18"/></svg></div>';
  var ICON_WAIT = '<div class="pay-icon pay-icon--wait" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"><path d="M12 7v6M12 17h.01"/></svg></div>';

  function showPayResult(st) {
    var html;
    if (st.status === "paid") {
      html = '<div class="pay-center">' + ICON_OK + "<h3>Payment successful</h3>" +
          "<p>" + peso(st.amount) + " paid to Mabini Colleges, Inc. through " + esc(st.method) + ".</p>" +
          '<div class="pay-sent"><p class="pay-sent-label">' + esc(st.method) + ' reference no.</p><p class="pay-sent-ref">' + esc(st.referenceNo) + "</p></div>" +
        "</div>" +
        payRows("<div><dt>Amount</dt><dd>" + peso(st.amount) + "</dd></div><div><dt>Paid on</dt><dd>" + fmtDateTime(st.paidAt) + "</dd></div>") +
        '<p class="mini">Keep this reference no. The Treasurer confirms your payment first, then the administrator gives the final confirmation and sends your official receipt. Your settlements are updated once it is confirmed.</p>' +
        '<div class="form-actions form-actions--center">' +
          '<button class="btn btn-ghost" type="button" data-action="pay-new">Make another payment</button>' +
          '<button class="btn btn-gold" type="button" data-go="receipts">Go to Receipts</button>' +
        "</div>";
      toast("Payment successful. Reference no. " + st.referenceNo + ".");
    } else if (st.review) {
      html = '<div class="pay-center">' + ICON_WAIT + "<h3>Your payment is being checked</h3>" +
          "<p>The amount received does not match the amount due, so the payment was not counted yet. The administrator will check it. You do not need to pay again.</p></div>" +
        '<div class="form-actions form-actions--center"><button class="btn btn-gold" type="button" data-action="pay-new">Back to Payments</button></div>';
    } else {
      var r = RESULT[st.status];
      html = '<div class="pay-center">' + ICON_NO + "<h3>" + esc(r.title) + "</h3><p>" + esc(r.text) + "</p></div>" +
        '<div class="form-actions form-actions--center">' +
          '<button class="btn btn-ghost" type="button" data-action="pay-new">Start over</button>' +
          '<button class="btn btn-gold" type="button" data-action="pay-retry">Try again</button>' +
        "</div>";
    }
    slot("pay-result").innerHTML = html;
    setPayStep("done");
    clearActive();
  }

  function resetPayment() {
    stopPolling();
    clearActive();
    pay.details = null;
    pay.method = "";
    pay.checkoutId = null;
    pay.checkoutUrl = "";
    pay.tab = null;
    pay.blocked = false;
    pay.busy = false;
    $("#receipt-form").reset();
    ["receipt-purpose", "receipt-amount", "receipt-number", "pay-items"].forEach(function (id) { setErr(id, ""); });
    showPayItems();
    setPayStep("review");
  }

  // Try again with the same fee: back to Method with a new checkout
  function retryPayment() {
    stopPolling();
    clearActive();
    pay.checkoutId = null;
    pay.checkoutUrl = "";
    pay.tab = null;
    pay.blocked = false;
    pay.busy = false;
    showMethodStep();
  }

  // On page load: continue a payment that was still in progress
  function startPayment() {
    var a = readActive();
    if (!a || a.studentId !== me().id) { setPayStep("review"); return; }
    pay.details = a.details;
    pay.method = a.method;
    pay.checkoutId = a.checkoutId;
    pay.checkoutUrl = a.checkoutUrl;
    var st = G.getStatus(a.checkoutId);
    if (!st) { resetPayment(); return; }
    setPayStep("processing");
    if (st.status === "pending" && !st.review) { renderProcessing(); startPolling(); }
    else showPayResult(st);
  }

  // Signal from the return page: check the status now
  try {
    var payChannel = new BroadcastChannel(G.CHANNEL);
    payChannel.onmessage = function (event) {
      if (event.data && event.data.type === "check-status" && event.data.checkoutId === pay.checkoutId) checkPayStatus();
    };
  } catch (e) { /* BroadcastChannel not supported; the storage event and polling still work */ }

  /* ---------- Forms ---------- */

  /* Step 1: the amount to pay and the settlements it goes to */

  // The student's settlements of one fee type that still have a balance
  function unpaidOf(feeType) {
    return D.settlementsOf(me().id).filter(function (s) { return s.feeType === feeType && s.balance > 0; });
  }

  function findSettlement(feeType, name) {
    var key = name.trim().toLowerCase();
    return unpaidOf(feeType).filter(function (s) { return s.name.toLowerCase() === key; })[0] || null;
  }

  // One row: only the name of a settlement (the amount is typed once, above)
  function itemRow(name, i, count) {
    return '<div class="pay-item-row">' +
      '<label class="sr-only" for="pay-desc-' + i + '">Settlement ' + (i + 1) + "</label>" +
      '<input class="control" id="pay-desc-' + i + '" type="text" list="pay-settlement-list" placeholder="Type or choose a settlement" autocomplete="off" value="' + esc(name) + '" data-pay-desc>' +
      '<button class="btn btn-danger-ghost btn-sm" type="button" data-action="pay-remove-item" data-index="' + i + '"' + (count === 1 ? " disabled" : "") + ">Remove</button>" +
    "</div>";
  }

  function readPayItems() { return $$("[data-pay-desc]").map(function (d) { return d.value; }); }

  function renderPayItems(names) {
    slot("pay-items").innerHTML = names.map(function (n, i) { return itemRow(n, i, names.length); }).join("");
    updatePaySum();
  }

  function validAmountText(t) { return /^\d+(\.\d{1,2})?$/.test(t) && parseFloat(t) > 0; }

  // Shows the balance of the settlements listed so far
  function updatePaySum() {
    var feeType = $("#receipt-purpose").value;
    var seen = {}, total = 0, count = 0;
    readPayItems().forEach(function (n) {
      var s = findSettlement(feeType, n);
      if (s && !seen[s.id]) { seen[s.id] = true; total += s.balance; count++; }
    });
    slot("pay-items-sum").textContent = count ? "Balance of the " + count + (count === 1 ? " settlement" : " settlements") + " listed: " + peso(total) + "." : "";
  }

  // Choosing a fee type shows the settlements the student can pay for
  function showPayItems() {
    var feeType = $("#receipt-purpose").value;
    var box = slot("pay-items-box");
    setErr("pay-items", "");
    box.hidden = !feeType;
    if (!feeType) return;
    var open = unpaidOf(feeType);
    $("#pay-settlement-list").innerHTML = open.map(function (s) { return '<option value="' + esc(s.name) + '"></option>'; }).join("");
    slot("pay-items-hint").textContent = open.length
      ? "Your unpaid " + feeType + " settlements: " + open.map(function (s) { return s.name + " (" + peso(s.balance) + ")"; }).join(", ") +
        ". Type or choose one in each row."
      : "You have no unpaid " + feeType + " settlements.";
    slot("pay-add-item").disabled = !open.length;
    renderPayItems([""]);
  }

  $("#receipt-purpose").addEventListener("change", function () { setErr("receipt-purpose", ""); showPayItems(); });
  slot("pay-items").addEventListener("input", function () { setErr("pay-items", ""); updatePaySum(); });

  // Step 1: Review the fee
  $("#receipt-form").addEventListener("submit", function (event) {
    event.preventDefault();
    var ok = true;

    function check(id, bad, message) { setErr(id, bad ? message : ""); if (bad) ok = false; }

    var number = $("#receipt-number").value.trim();
    var purpose = $("#receipt-purpose").value;
    var amountText = $("#receipt-amount").value.trim().replace(/,/g, "");
    var amount = validAmountText(amountText) ? Math.round(parseFloat(amountText) * 100) / 100 : 0;

    check("receipt-purpose", !purpose || feeTypesOf(me()).indexOf(purpose) === -1,
      purpose ? "You have nothing left to pay for the " + purpose + " this term." : "Select the fee you are paying.");
    check("receipt-amount", !amount, "Enter how much you will pay, for example 500 or 1500.50.");

    // Each row must be one of the student's unpaid settlements of this fee type, listed once.
    // The amount goes to them in the order listed; it may not be more than their balance.
    var items = [];
    if (purpose) {
      var problem = "";
      var picked = [], used = {};
      readPayItems().forEach(function (n) {
        if (problem || !n.trim()) return;
        var s = findSettlement(purpose, n);
        if (!s) problem = "\u201c" + n.trim() + "\u201d is not one of your unpaid " + purpose + " settlements. Choose one from the list.";
        else if (used[s.id]) problem = s.name + " is listed more than once.";
        else { used[s.id] = true; picked.push(s); }
      });
      if (!problem && !picked.length) problem = unpaidOf(purpose).length ? "Type at least one settlement you are paying for." : "You have no unpaid " + purpose + " settlements.";
      if (!problem && amount) {
        var balance = Math.round(picked.reduce(function (t, s) { return t + s.balance; }, 0) * 100) / 100;
        var left = amount;
        picked.forEach(function (s) {
          var part = Math.round(Math.min(left, s.balance) * 100) / 100;
          left = Math.round((left - part) * 100) / 100;
          if (part > 0) items.push({ settlementId: s.id, name: s.name, amount: part });
        });
        if (amount > balance) problem = "Your amount is more than the balance of the settlements listed (" + peso(balance) + "). Lower the amount or add a settlement.";
        else if (items.length < picked.length) problem = "Your amount only reaches " + items.map(function (it) { return it.name; }).join(", ") + ". Remove the settlements it does not reach, or raise the amount.";
      }
      setErr("pay-items", problem);
      if (problem) ok = false;
    }

    // The student number must match the signed-in student
    check("receipt-number", number !== me().number,
      !number ? "Enter your Student ID number." :
      !D.validStudentNumber(number) ? "A Student ID number has 6 digits, for example 260001." :
      "This is not your Student ID number. Check it and try again.");
    if (!ok) return;

    pay.details = { purpose: purpose, amount: amount, items: items };
    showMethodStep();
  });

  $("[data-pay-step=\"method\"]").addEventListener("change", function () { setErr("pay-method", ""); });

  /* ---------- Live updates ---------- */
  // When another portal (or the payment page) saves a change in the database,
  // this page reloads the data and redraws itself, so there is no need to press Refresh.

  function liveRefresh() {
    D.load();
    if (!signedIn()) return;
    renderAll();
  }

  window.addEventListener("storage", function (event) {
    if (event.key === D.KEY) liveRefresh();
    if (event.key === G.PING_KEY) checkPayStatus();   // backup signal from the return page
  });

  // Also catch up when you come back to this tab
  window.addEventListener("focus", checkPayStatus);
  document.addEventListener("visibilitychange", function () {
    if (!document.hidden) { liveRefresh(); checkPayStatus(); }
  });

  // Contact No.: an 11-digit mobile number that starts with 09, not used by another student
  $("#contact-form").addEventListener("submit", function (event) {
    event.preventDefault();
    var contact = $("#stu-contact").value.replace(/[\s-]/g, "");
    var taken = S().students.some(function (s) { return s.id !== me().id && s.contact === contact; });
    var message = !contact ? "Enter your Contact No." :
      !/^09\d{9}$/.test(contact) ? "Enter an 11-digit mobile number that starts with 09, for example 09171234567." :
      taken ? "This number is already used by another student." :
      contact === me().contact ? "This is already your Contact No." : "";
    setErr("stu-contact", message);
    if (message) return;

    D.saveStudentContact(me().id, contact);
    renderAll();
    toast("Contact No. saved. Use this number when you pay.");
  });

  $("#password-form").addEventListener("submit", function (event) {
    event.preventDefault();
    var current = $("#pw-current").value;
    var next = $("#pw-new").value;
    var again = $("#pw-confirm").value;
    var ok = true;

    function check(id, bad, message) { setErr(id, bad ? message : ""); if (bad) ok = false; }
    check("pw-current", !current, "Enter your current password.");
    check("pw-new", next.length < 8, "Use at least 8 characters.");
    check("pw-confirm", next !== again, "The passwords do not match.");
    if (ok && next === current) check("pw-new", true, "Use a password that is different from your current one.");
    if (!ok) return;

    if (D.changeStudentPassword(me().id, current, next) !== "ok") { setErr("pw-current", "Your current password is not correct."); return; }
    event.target.reset();
    toast("Password changed. Use the new password the next time you sign in.");
  });

  // Receipts: the semester dropdown (1st sem / 2nd sem)
  $("[data-receipts-sem]").addEventListener("change", function () { rcTerm = parseInt(this.value, 10); renderPayments(); });

  // My Clearance: the semester dropdown (1st sem / 2nd sem)
  $("[data-sem-select]").addEventListener("change", function () { chooseTerm(parseInt(this.value, 10)); });

  /* ---------- Start ---------- */

  // Logout: forgets the signed-in student on this browser, then opens Sign in
  var logoutLink = $(".menu-item.logout");
  if (logoutLink) logoutLink.addEventListener("click", function (event) {
    event.preventDefault();
    D.signOutStudent();
    window.location.replace("frontindex.html");
  });

  renderAll();
  startPayment();
  // After signing in: when the current term is finished and enrollment is open, the "ready to proceed" pop-up shows first
  askEnroll();
})();