/* ==========================================================
   CloudClearance MC - Administrator portal behavior
   Works with admin-data.js: live data from the Supabase database
   through the Java server.
   ========================================================== */

(function () {
  "use strict";

  var D = CCData;
  D.load();
  // No administrator account in the database (a new system, or the session is from before):
  // the private page shows Register or Sign in
  if (D.isLive() && !D.adminRegistered()) { D.adminSignOut(); window.location.replace("admin-login.html"); return; }

  var body = document.body;
  var ui = { clearanceTab: "pending", paymentsTab: "pending", paymentsView: "main", editingId: null, auditTab: "all", auditShown: 100 };

  /* ---------- Small helpers ---------- */

  function $(selector, root) { return (root || document).querySelector(selector); }
  function $$(selector, root) { return Array.prototype.slice.call((root || document).querySelectorAll(selector)); }
  function slot(name) { return $('[data-slot="' + name + '"]'); }
  function S() { return D.get(); }
  function me() { return S().me; }

  function esc(value) {
    return String(value == null ? "" : value).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }

  function fmtDate(iso) {
    if (!iso) return "\u2014";
    var text = String(iso).length === 10 ? iso + "T00:00:00" : iso;
    return new Date(text).toLocaleDateString("en-PH", { month: "short", day: "numeric", year: "numeric" });
  }

  function fmtDateTime(iso) {
    return new Date(iso).toLocaleString("en-PH", { month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit" });
  }

  function peso(amount) {
    return "\u20B1" + Number(amount).toLocaleString("en-PH", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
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
    body.classList.remove("print-doc");
    if (typeof dlg.close === "function") dlg.close();
    else dlg.removeAttribute("open");
  }

  dlg.addEventListener("close", function () { body.classList.remove("print-doc"); });

  function askReason(title, intro, confirmLabel, onConfirm) {
    openModal(
      title,
      '<p>' + intro + '</p>' +
      '<div class="field"><label for="reason-input">Reason</label>' +
      '<textarea class="control" id="reason-input" rows="3"></textarea>' +
      '<p class="field-error" id="reason-input-error" aria-live="polite"></p></div>',
      [
        { label: "Cancel", onClick: closeModal },
        {
          label: confirmLabel,
          cls: "btn-danger",
          onClick: function () {
            var value = $("#reason-input").value.trim();
            if (!value) {
              setErr("reason-input", "Enter a reason so the student knows what to fix.");
              $("#reason-input").focus();
              return;
            }
            closeModal();
            onConfirm(value);
          }
        }
      ]
    );
    $("#reason-input").focus();
  }

  /* ---------- Data views ---------- */

  var YEARS = ["1st Year", "2nd Year", "3rd Year", "4th Year"];

  function yearRank(year) {
    var i = YEARS.indexOf(year);
    return i < 0 ? YEARS.length : i;
  }

  // Clearance requests with their student, newest first
  function requestRows() {
    return S().requests.map(function (req) { return { req: req, stu: D.student(req.studentId) }; })
      .sort(function (x, y) { return new Date(y.req.date) - new Date(x.req.date); });
  }

  function studentStatus(stu) {
    if (stu.status === "archived") return "Archived";
    var req = D.requestOf(stu.id);
    return req ? D.requestStatus(req) : "Not started";
  }

  // Words shown for each request status
  var REQ_LABEL = { pending: "Waiting for Dean", signed: "Signed by Dean", confirmed: "Released", returned: "Unsettled" };

  function daysToDecide(req) {
    if (!req.decided) return null;
    return (new Date(req.decided) - new Date(req.date)) / 86400000;
  }

  function paymentsTotal(list) {
    return list.reduce(function (sum, p) { return sum + p.amount; }, 0);
  }

  /* ---------- Top bar and menu ---------- */

  function renderChrome() {
    $("[data-me-name]").textContent = me().name;
    $("[data-me-dept]").textContent = me().dept;
    fillAvatar($("[data-me-initial]"));

  }

  /* ---------- Dashboard ---------- */

  function renderDashboard() {
    var requests = S().requests;
    var pending = requests.filter(function (r) { return r.status === "pending"; }).length;
    var rejected = requests.filter(function (r) { return r.status === "returned"; }).length;
    var cleared = requests.filter(function (r) { return r.status === "confirmed"; }).length;

    $('[data-stat="students"]').textContent = S().students.length;
    $('[data-stat="pending"]').textContent = pending;
    $('[data-stat="cleared"]').textContent = cleared;
    $('[data-stat="rejected"]').textContent = rejected;

    slot("dash-sub").textContent = "Welcome back, " + me().name + ". Showing all students.";

    var recent = requestRows().slice(0, 5);
    slot("recent-body").innerHTML = recent.length
      ? recent.map(function (r) {
          return "<tr><td>" + esc(r.stu.name) + "</td><td>" + esc(r.stu.number) + "</td><td>" + esc(r.req.purpose) + "</td><td>" +
            badge(REQ_LABEL[r.req.status] || D.requestStatus(r.req)) + "</td><td>" + fmtDate(r.req.date) + "</td></tr>";
        }).join("")
      : empty("Student requests will appear here.", 5);

    // Waiting clearance requests per year level
    var counts = YEARS.map(function (y) {
      return { label: y, count: requests.filter(function (r) { return r.status === "pending" && D.student(r.studentId).year === y; }).length };
    });
    var max = Math.max.apply(null, counts.map(function (c) { return c.count; }).concat([1]));
    var any = counts.some(function (c) { return c.count > 0; });

    slot("dept-chart").innerHTML = any
      ? '<ul class="bars">' + counts.map(function (c) {
          return '<li><span class="bar-label">' + esc(c.label) + '</span><span class="bar-track"><span class="bar-fill" style="width:' +
            Math.round(c.count / max * 100) + '%"></span></span><span class="bar-count">' + c.count + "</span></li>";
        }).join("") + "</ul><p class=\"chart-note\">Clearance requests waiting for confirmation, per year level.</p>"
      : empty("No clearance requests waiting right now.");
  }

  /* ---------- Student Records ---------- */

  function renderStudents() {
    var q = $("#students-search").value.trim().toLowerCase();
    var year = $("#students-year").value;
    var status = $("#students-status").value;

    var list = S().students.filter(function (stu) {
      var matchText = !q || stu.name.toLowerCase().indexOf(q) > -1 || stu.number.toLowerCase().indexOf(q) > -1;
      var statusOk = !status || (status === "unfinished"
        ? stu.status !== "archived" && D.termSem(stu.term) === D.schoolSem() && !D.termDone(stu.id, stu.term)
        : studentStatus(stu) === status);
      return matchText && (!year || stu.year === year) && statusOk;
    });

    renderEnrollment();

    slot("students-table").innerHTML =
      "<table class=\"table-students\"><thead><tr><th scope=\"col\">Student</th><th scope=\"col\">Student number</th><th scope=\"col\">Department</th>" +
      "<th scope=\"col\">Current term</th><th scope=\"col\">Clearance</th><th scope=\"col\"><span class=\"sr-only\">Action</span></th></tr></thead><tbody>" +
      (list.length ? list.map(function (stu) {
        var st = D.enrollStatus(stu.id);
        var termNote = stu.status === "archived" ? "Account archived"
          : st.reason === "last" ? "Finished all 4 years"
          : st.reason !== "not-finished" ? "Finished: can enroll in " + D.termLabel(st.next) : "";
        return "<tr><td>" + esc(stu.name) + "</td><td>" + esc(stu.number) + "</td><td>" + esc(stu.program) + "</td><td>" +
          esc(D.termLabel(stu.term)) + (termNote ? '<span class="sub">' + esc(termNote) + "</span>" : "") + "</td><td>" + badge(studentStatus(stu)) + '</td><td class="actions"><div class="btn-row">' +
          '<button class="btn btn-ghost btn-sm" type="button" data-action="view-student" data-id="' + stu.id + '">View</button>' +
          '<button class="btn btn-ghost btn-sm" type="button" data-action="manage-student" data-id="' + stu.id + '">Manage</button></div></td></tr>';
      }).join("") : empty("No students match your search.", 6)) + "</tbody></table>";
  }

  // Enrollment period: the administrator opens it for the 1st sem or the 2nd sem.
  // Students whose current term is finished then enroll in the next term on their next sign-in.
  function renderEnrollment() {
    var e = D.enrollment();
    var ready = S().students.filter(function (s) { return s.status !== "archived" && D.termDone(s.id, s.term) && s.term < D.LAST_TERM; });
    var forSem = ready.filter(function (s) { return D.termSem(s.term + 1) === (e.open ? e.sem : parseInt($("#enroll-sem").value, 10)); });
    // Fixed order: the other semester stays locked until the clearance requests of the semester now open
    var now = D.schoolSem(), other = now === 1 ? 2 : 1, gate = D.canStartSem(other);
    var dateText = gate.date ? fmtDate(gate.date + "T00:00:00") : "";
    Array.prototype.forEach.call($("#enroll-sem").options, function (o) {
      var locked = parseInt(o.value, 10) === other && !gate.ok;
      o.disabled = locked;
      o.textContent = o.getAttribute("data-label") +
        (parseInt(o.value, 10) === now ? " (semester now)" : locked ? (gate.date ? " (opens after " + dateText + ")" : " (locked)") : "");
    });
    var lockText = gate.ok
      ? "You can open the " + D.SEM_LABEL[other] + " enrollment."
      : gate.date
        ? "The " + D.SEM_LABEL[other] + " stays locked until the " + D.SEM_LABEL[now] + " clearance requests open on " + dateText + "."
        : "The " + D.SEM_LABEL[other] + " stays locked until you set the " + D.SEM_LABEL[now] + " clearance request date in Clearance Management and that date comes.";
    var years = Object.keys(gate.late.byYear).sort().map(function (y) { return esc(y) + ": " + gate.late.byYear[y]; }).join(", ");
    // Readiness of every year level (the student table below stays as it is)
    var readyText = "Ready for the " + D.SEM_LABEL[other] + ": <strong>" + gate.ready + (gate.ready === 1 ? " student" : " students") + "</strong>. " +
      (gate.late.count
        ? "Not finished yet: <strong>" + gate.late.count + (gate.late.count === 1 ? " student" : " students") + "</strong> (" + years + "). " +
          '<button class="link-btn" type="button" data-action="show-unfinished">Show them</button>'
        : "Every student has finished the " + D.SEM_LABEL[now] + ".");
    slot("enroll-gate").innerHTML = "<strong>Semester now: " + D.SEM_LABEL[now] + ".</strong> " + lockText + "<br>" + readyText;
    slot("enroll-gate").className = "enroll-gate" + (gate.ok ? " is-ready" : "");
    // The enrollment period: set with a start date and an end date (the same for every year level)
    var phase = D.enrollPhase();
    var sd = e.start ? fmtDate(e.start + "T00:00:00") : "", ed = e.end ? fmtDate(e.end + "T00:00:00") : "";
    var sem = D.SEM_LABEL[e.sem];
    slot("enroll-state").textContent = { closed: "Closed", scheduled: "Opens " + sd, open: e.end ? "Open until " + ed : "Open", ended: "Ended " + ed }[phase];
    slot("enroll-state").className = "status-pill" + (phase === "open" ? "" : " status-pill--off");
    slot("enroll-note").textContent = ({
      closed: "Enrollment is closed. Choose the semester, then press Open enrollment and set the start and end dates.",
      scheduled: "Enrollment for the " + sem + " is set from " + sd + " to " + ed + ". It opens by itself on " + sd + ".",
      open: "Enrollment for the " + sem + " is open" + (e.end ? " from " + sd + " to " + ed : "") + ". Students who finished their term enroll themselves the next time they sign in.",
      ended: "Enrollment for the " + sem + " ended on " + ed + ". Press Change dates to open it again, or Close enrollment."
    })[phase] + " Students who finished their term: " + ready.length + (phase === "open" ? " (" + forSem.length + " can enroll now)." : ".");
    if (document.activeElement !== $("#enroll-sem")) $("#enroll-sem").value = String(e.open ? e.sem : gate.ok ? other : now);
    $("#enroll-sem").disabled = !!e.open;           // close the period first to choose another semester
    slot("enroll-open").textContent = e.open ? "Change dates" : "Open enrollment";
    slot("enroll-close").disabled = !e.open;
  }

  // Manage one student: change the current term (irregular students) and archive or restore the account
  function manageStudent(id) {
    var stu = D.student(id);
    var st = D.enrollStatus(id);
    var options = "";
    for (var t = 1; t <= D.LAST_TERM; t++) {
      options += '<option value="' + t + '"' + (t === stu.term ? " selected" : "") + ">" + esc(D.termLabel(t)) + "</option>";
    }
    var archived = stu.status === "archived";
    openModal("Manage " + stu.name,
      '<dl class="details">' +
        "<div><dt>Student number</dt><dd>" + esc(stu.number) + "</dd></div>" +
        "<div><dt>Current term</dt><dd>" + esc(D.termLabel(stu.term)) + "</dd></div>" +
        "<div><dt>Started in</dt><dd>" + esc(D.termLabel(stu.startTerm)) + "</dd></div>" +
        "<div><dt>Account</dt><dd>" + (archived ? "Archived (cannot sign in)" : "Active") + "</dd></div>" +
      "</dl>" +
      '<p class="editor-label">Change the current term</p>' +
      '<div class="field"><label for="manage-term">Year and semester</label><select class="control" id="manage-term">' + options + "</select>" +
      '<p class="hint">Only the administrator can change a student\u2019s term, for example for an irregular student. Payments and clearances of other terms stay in the student\u2019s history.</p></div>' +
      '<p class="editor-label">Account</p>' +
      '<p class="mini">' + (archived ? "This account is archived: the student cannot sign in, but every record is kept. Restore it to let the student sign in again."
        : (st.reason === "last" ? "This student finished all 4 years (4th Year \u00b7 2nd sem is cleared). " : "") +
          "Archive deactivates the account: the student can no longer sign in, but every record is kept.") + "</p>",
      [
        { label: "Close", onClick: closeModal },
        archived
          ? { label: "Restore account", cls: "btn-ghost", onClick: function () { closeModal(); D.restoreStudent(id); renderAll(); toast(stu.name + " can sign in again."); } }
          : { label: "Archive account", cls: "btn-danger-ghost", onClick: function () { closeModal(); confirmArchive(id); } },
        { label: "Save term", cls: "btn-gold", onClick: function () {
          var t = parseInt($("#manage-term").value, 10);
          closeModal();
          if (t === stu.term) return;
          D.setStudentTerm(id, t);
          renderAll();
          toast(stu.name + " was moved to " + D.termLabel(t) + ".");
        } }
      ]);
  }

  function confirmArchive(id) {
    var stu = D.student(id);
    openModal("Archive this account?",
      "<p>Archive the account of <strong>" + esc(stu.name) + "</strong> (" + esc(stu.number) + ")?</p>" +
      '<p class="modal-line">The student will no longer be able to sign in. Their payments, receipts and clearances are kept. You can restore the account later.</p>',
      [
        { label: "Cancel", onClick: closeModal },
        { label: "Archive account", cls: "btn-danger", onClick: function () { closeModal(); D.archiveStudent(id); renderAll(); toast(stu.name + "\u2019s account was archived."); } }
      ]);
  }

  // The payments table used in the clearance record and the review window
  // The settlements one payment paid for, shown under its purpose
  function itemsSub(p) {
    return (p.items || []).length ? '<span class="sub">' + p.items.map(function (it) { return esc(it.name) + " " + peso(it.amount); }).join(", ") + "</span>" : "";
  }

  function paymentsTableHtml(list) {
    if (!list.length) return '<p class="or-words">No confirmed payments yet.</p>';
    return '<table class="or-table clearance-table"><thead><tr><th>Reference receipt no.</th><th>Method</th><th>Purpose</th><th>Paid on</th><th class="or-amt">Amount</th></tr></thead><tbody>' +
      list.map(function (p) {
        return "<tr><td>" + esc(p.receiptNo) + "</td><td>" + esc(p.method || "\u2014") + "</td><td>" + esc(p.purpose) + itemsSub(p) + "</td><td>" + fmtDate(p.date) +
          '</td><td class="or-amt">' + peso(p.amount) + "</td></tr>";
      }).join("") + "</tbody><tfoot><tr><th colspan=\"4\">TOTAL PAID</th><th class=\"or-amt\">" + peso(paymentsTotal(list)) + "</th></tr></tfoot></table>";
  }

  // Opens the student's clearance as a formatted record that can be printed or saved as PDF.
  // reqId: a request chosen in Clearance Management; otherwise the request of the student's current semester.
  function viewStudent(id, reqId) {
    var stu = D.student(id);
    var req = reqId ? S().requests.filter(function (r) { return r.id === reqId; })[0] : D.requestOf(id);
    var term = req ? req.term : stu.term;
    var paid = D.confirmedPaymentsOf(id, term);
    var overall = req ? (REQ_LABEL[req.status] || D.requestStatus(req)) : "Not started";

    // A released clearance opens in its actual format, signed by the Dean
    if (req && req.status === "confirmed") {
      openModal("Clearance of " + stu.name, D.clearanceHtml(req), [
        { label: "Close", onClick: closeModal },
        { label: "Print or save as PDF", cls: "btn-gold", onClick: function () { body.classList.add("print-doc"); window.print(); } }
      ]);
      return;
    }

    // A clearance signed by the Dean: check it, then release it to the student
    if (req && req.status === "signed") {
      openModal("Clearance of " + stu.name + " (signed by the Dean)", D.clearanceHtml(req), [
        { label: "Close", onClick: closeModal },
        { label: "Release to student", cls: "btn-gold", onClick: function () { closeModal(); askRelease(req.id); } }
      ]);
      return;
    }

    var html = '<div class="or-doc clearance-doc">' +
      '<div class="or-head"><p class="or-school">MABINI COLLEGES, INC.</p><p class="or-address">Daet, Camarines Norte</p>' +
      '<h3 class="or-title">STUDENT CLEARANCE RECORD</h3></div>' +
      '<dl class="or-meta">' +
        "<div><dt>Student</dt><dd>" + esc(stu.name) + "</dd></div>" +
        "<div><dt>Student number</dt><dd>" + esc(stu.number) + "</dd></div>" +
        "<div><dt>Department and year</dt><dd>" + esc(stu.program) + " \u00b7 " + esc(stu.year) + "</dd></div>" +
        "<div><dt>Term</dt><dd>" + esc(D.termLabel(term)) + "</dd></div>" +
        "<div><dt>Clearance status</dt><dd>" + badge(overall) + "</dd></div>" +
        (req
          ? "<div><dt>Purpose</dt><dd>" + esc(req.purpose) + "</dd></div>" +
            "<div><dt>Requested on</dt><dd>" + fmtDate(req.date) + "</dd></div>" +
            '<div class="or-wide"><dt>Clearance certificate</dt><dd>' +
              (req.certificate ? "Released " + fmtDate(req.certificate.issued) + " by " + esc(req.decidedBy.name) + " (" + esc(req.decidedBy.dept) + ")"
                : req.status === "returned" ? "Returned by the " + esc(req.decidedBy ? req.decidedBy.dept : "administrator") + ": " + esc(req.note) : "Waiting for the Dean to review and sign") + "</dd></div>"
          : '<div class="or-wide"><dt>Clearance</dt><dd>This student has not requested clearance yet.</dd></div>') +
      "</dl>" +
      '<p class="editor-label">Confirmed payments</p>' + paymentsTableHtml(paid) +
      '<p class="or-foot">Viewed from CloudClearance MC on ' + fmtDateTime(new Date().toISOString()) + " by " + esc(me().name) + " (" + esc(me().dept) + ").</p></div>";

    // A waiting request is reviewed and signed by the Dean (Dean portal), then released here
    var buttons = [{ label: "Close", onClick: closeModal }];
    if (req && req.status === "pending") {
      html += '<p class="notice">This request is waiting for the Dean to review and sign it in the Dean portal. After the Dean signs, press <strong>Release</strong> to send it to the student.</p>';
    }
    openModal("Clearance of " + stu.name, html, buttons);
  }

  /* ---------- Clearance Management ---------- */

  // Tabs: pending = waiting, approved = confirmed, rejected = unsettled (returned)
  var TAB_STATUS = { pending: "pending", signed: "signed", approved: "confirmed", rejected: "returned" };

  function renderClearance() {
    var q = $("#clearance-search").value.trim().toLowerCase();
    var tab = ui.clearanceTab;

    slot("clearance-sub").textContent = "Students request clearance for each term after all its settlements are paid and confirmed, from the date set below. The Dean reviews and signs each request in the Dean portal; then press Release to send the signed clearance to the student.";

    renderRequestDates();

    // Semester and year level (same rule as Payments & Receipts; "Late" = waiting requests of students still in the 2nd sem)
    var year = $("#clearance-year").value;
    var isWaiting = function (r) { return r.req.status === "pending" || r.req.status === "signed"; };
    var semVal = fillSemSelect($("#clearance-sem"), requestRows().filter(function (r) { return D.termSem(r.req.term) === 2 && isWaiting(r); }).length);
    var rows = requestRows().filter(function (r) {
      var matchTab = tab === "all" || r.req.status === TAB_STATUS[tab];
      var matchText = !q || r.stu.name.toLowerCase().indexOf(q) > -1 || r.stu.number.toLowerCase().indexOf(q) > -1;
      var matchSem = inSem(r.req.term, semVal, isWaiting(r)) && (!year || D.termYearLabel(r.req.term) === year);
      return matchTab && matchText && matchSem;
    });
    if (tab === "pending") rows.reverse();   // oldest request first

    // Requests in this tab that the Semester filter hides (for example after the semester changed):
    // a line above the table says so, with a button that shows all semesters
    var hidden = semVal === "all" ? 0 : requestRows().filter(function (r) {
      var matchTab = tab === "all" || r.req.status === TAB_STATUS[tab];
      var matchText = !q || r.stu.name.toLowerCase().indexOf(q) > -1 || r.stu.number.toLowerCase().indexOf(q) > -1;
      return matchTab && matchText && (!year || D.termYearLabel(r.req.term) === year) && !inSem(r.req.term, semVal, isWaiting(r));
    }).length;

    slot("clearance-table").innerHTML = (hidden ? '<p class="filter-hint">' + hidden + " request" + (hidden === 1 ? " is" : "s are") +
        ' in another semester and not shown here. <button class="link-btn" type="button" data-show-all-sem>Show all semesters</button></p>' : "") +
      "<table class=\"table-clearance\"><thead><tr><th scope=\"col\">Student</th><th scope=\"col\">Year level</th><th scope=\"col\">Term</th><th scope=\"col\">Purpose</th>" +
      "<th scope=\"col\">Requested</th><th scope=\"col\">Status</th><th scope=\"col\">Payments</th><th scope=\"col\">Action</th></tr></thead><tbody>" +
      (rows.length ? rows.map(function (r) {
        var paid = D.confirmedPaymentsOf(r.stu.id, r.req.term);
        var view = '<button class="btn btn-view btn-sm" type="button" data-action="view-student" data-id="' + r.stu.id + '" data-req="' + r.req.id + '">View</button>';
        var action = view;
        if (r.req.status === "signed") {
          action = '<button class="btn btn-gold btn-sm" type="button" data-action="release-clearance" data-req="' + r.req.id + '">Release</button>' + view;
        }
        // In the Unsettled tab the status shows a dash
        var status = tab === "rejected" ? "\u2014" : badge(REQ_LABEL[r.req.status] || D.requestStatus(r.req));
        var note = r.req.status === "returned" && r.req.note ? '<span class="sub">' + esc(r.req.note) + "</span>" : "";
        return "<tr><td>" + esc(r.stu.name) + '<span class="sub">' + esc(r.stu.number) + "</span></td><td>" + esc(D.termYearLabel(r.req.term)) + "</td><td>" +
          esc(D.termLabel(r.req.term)) + "</td><td>" + esc(r.req.purpose) + "</td><td>" + fmtDate(r.req.date) + "</td><td>" + status + note + "</td><td>" + peso(paymentsTotal(paid)) +
          '<span class="sub">' + paid.length + (paid.length === 1 ? " payment" : " payments") + '</span></td><td><div class="btn-row">' + action + "</div></td></tr>";
      }).join("") : empty("No clearance requests to show.", 8)) + "</tbody></table>";
    var showAll = slot("clearance-table").querySelector("[data-show-all-sem]");
    if (showAll) showAll.addEventListener("click", function () { $("#clearance-sem").value = "all"; renderClearance(); });
  }

  // The dates students can start requesting clearance, one for each semester
  // Asks before the school moves to the other semester (opening its enrollment)
  // Step 1 of opening enrollment: the start date and the end date (every year level)
  function askEnrollDates(sem) {
    var e = D.enrollment(), again = e.open && e.sem === sem;
    var today = new Date(), t = today.getFullYear() + "-" + ("0" + (today.getMonth() + 1)).slice(-2) + "-" + ("0" + today.getDate()).slice(-2);
    openModal((again ? "Change the enrollment dates" : "Open enrollment") + " · " + D.SEM_LABEL[sem],
      "<p>Choose when students can enroll in the " + D.SEM_LABEL[sem] + ". The dates apply to every year level. " +
        "Enrollment opens by itself on the start date and closes by itself after the end date.</p>" +
      '<div class="form-grid">' +
        '<div class="field"><label for="enroll-start">Enrollment starts on</label><input class="control" id="enroll-start" type="date" value="' + esc(again ? e.start || "" : t) + '" aria-describedby="enroll-start-error"><p class="field-error" id="enroll-start-error" aria-live="polite"></p></div>' +
        '<div class="field"><label for="enroll-end">Enrollment ends on</label><input class="control" id="enroll-end" type="date" min="' + t + '" value="' + esc(again ? e.end || "" : "") + '" aria-describedby="enroll-end-error"><p class="field-error" id="enroll-end-error" aria-live="polite"></p></div>' +
      "</div>",
      [{ label: "Cancel", cls: "btn-ghost", onClick: closeModal },
       { label: again ? "Save dates" : "Set dates", cls: "btn-gold", onClick: function () {
         var start = $("#enroll-start").value, end = $("#enroll-end").value;
         setErr("enroll-start", start ? "" : "Choose the start date.");
         setErr("enroll-end", !end ? "Choose the end date." : start && end < start ? "The end date must be on or after the start date." : end < t ? "The end date cannot be in the past." : "");
         if (!start || !end || end < start || end < t) return;
         closeModal();
         if (sem !== D.schoolSem()) { askNewSemester(sem, start, end); return; }
         D.setEnrollment(true, sem, start, end);
         renderAll();
         toast("Enrollment for the " + D.SEM_LABEL[sem] + ": " + fmtDate(start + "T00:00:00") + " to " + fmtDate(end + "T00:00:00") + ".");
       } }]);
  }

  // Step 2 (only when the semester changes): ask before the school moves to the other semester
  function askNewSemester(sem, start, end) {
    var now = D.schoolSem(), late = D.unfinishedIn(now);
    // Clearance requests of the semester now that are not finished yet (waiting for the Dean or for Release)
    var open = requestRows().filter(function (r) { return D.termSem(r.req.term) === now && (r.req.status === "pending" || r.req.status === "signed"); });
    var forDean = open.filter(function (r) { return r.req.status === "pending"; }).length, forRelease = open.length - forDean;
    var years = Object.keys(late.byYear).sort().map(function (y) { return esc(y) + ": " + late.byYear[y]; }).join(", ");
    openModal("Start the " + D.SEM_LABEL[sem] + "?",
      "<p>Opening the " + D.SEM_LABEL[sem] + " enrollment (" + fmtDate(start + "T00:00:00") + " to " + fmtDate(end + "T00:00:00") + ") means the " + D.SEM_LABEL[now] + " is over for every year level.</p>" +
      '<ul class="check-list">' +
        (late.count
          ? '<li class="is-warn"><strong>' + late.count + (late.count === 1 ? " student has" : " students have") + " not finished the " + D.SEM_LABEL[now] + " yet</strong> (" + years + "). They stay in the " + D.SEM_LABEL[now] + " and can still request with its date once they finish.</li>"
          : "<li>Every student has finished the " + D.SEM_LABEL[now] + ".</li>") +
        (open.length ? '<li class="is-warn"><strong>' + open.length + " clearance request" + (open.length === 1 ? " is" : "s are") + " not finished</strong> (" +
          forDean + " waiting for the Dean, " + forRelease + " waiting for your Release). They are kept: find them with the Semester filter set to " +
          (now === 2 ? "\u201cLate: 2nd sem\u201d or " : "") + "\u201cAll semesters\u201d.</li>" : "") +
        "<li>The " + D.SEM_LABEL[sem] + " clearance request date starts empty unless you set it in the last 4 months (for example, if you go back by mistake). Set it in Clearance Management.</li>" +
        "<li>The " + D.SEM_LABEL[now] + " date will be locked.</li>" +
      "</ul><p>If you chose the wrong semester, press Cancel.</p>",
      [{ label: "Cancel", cls: "btn-ghost", onClick: closeModal },
       { label: "Yes, open the " + D.SEM_LABEL[sem] + " enrollment", cls: "btn-gold", onClick: function () {
         closeModal();
         D.setEnrollment(true, sem, start, end);
         renderAll();
         toast("Enrollment for the " + D.SEM_LABEL[sem] + " is set. The school is now in the " + D.SEM_LABEL[sem] + ".");
       } }]);
  }

  // Only the semester the school is in now can be set; the other one is locked.
  function renderRequestDates() {
    var now = D.schoolSem(), other = now === 1 ? 2 : 1;
    slot("school-sem").textContent = "Semester now: " + D.SEM_LABEL[now];
    slot("req-dates-note").textContent = "Choose the date students can start requesting their clearance for the " + D.SEM_LABEL[now] +
      ". It applies to every year level. Before this date, the Request Clearance button stays closed even when all settlements are paid. " +
      "The " + D.SEM_LABEL[other] + " date can be set only after you open the " + D.SEM_LABEL[other] + " enrollment in Student Records.";
    D.SEMS.forEach(function (sem) {
      var input = $("#req-date-" + sem);
      var date = D.requestOpenDate(sem);
      input.disabled = sem !== now;
      if (document.activeElement !== input) input.value = date;
      var text;
      if (sem === now) {
        text = !date ? "Not set yet: students cannot request."
          : D.requestsOpen(sem) ? "Open: students can request now." : "Opens on " + fmtDate(date + "T00:00:00") + ".";
      } else {
        text = date ? "Locked. Students who are late and still in the " + D.SEM_LABEL[sem] + " can still request (opened on " + fmtDate(date + "T00:00:00") + ")."
          : "Locked: the school is in the " + D.SEM_LABEL[now] + " now.";
      }
      slot("req-date-" + sem + "-state").textContent = text;
    });
  }

  // The Dean signed the clearance: the administrator checks it, then releases it to the student
  function askRelease(reqId) {
    var req = S().requests.filter(function (r) { return r.id === reqId; })[0];
    if (!req || req.status !== "signed") return;
    var stu = D.student(req.studentId);
    var paid = D.confirmedPaymentsOf(stu.id, req.term);
    var sum = D.settlementSummary(stu.id, req.term);
    openModal("Release this clearance?",
      "<p>The Dean signed this clearance. Check it, then release it to the student.</p>" +
      '<ul class="check-list">' +
        "<li>The student is <strong>" + esc(stu.name) + "</strong> (" + esc(stu.number) + "), BSCS, " + esc(D.termLabel(req.term)) + ".</li>" +
        (sum.allPaid ? "" : '<li class="is-warn"><strong>Not all settlements are paid.</strong> A fee was added after the student requested (' + sum.paidCount + " of " + sum.list.length +
          " paid, balance " + peso(sum.balance) + "). You can still release it, or wait until the student pays.</li>") +
        "<li>Settlements of the term: <strong>" + sum.paidCount + " of " + sum.list.length + " paid</strong>; " + paid.length + (paid.length === 1 ? " payment" : " payments") + " worth <strong>" + peso(paymentsTotal(paid)) + "</strong> confirmed.</li>" +
        "<li>Signed by <strong>" + esc(req.signedBy ? req.signedBy.name : "the Dean") + "</strong>, Dean, College of Computer Studies, on " + fmtDate(req.signed) + ".</li>" +
      "</ul>" +
      '<p class="modal-line">Once released, the student is notified and can view and download the signed clearance in My Clearance. This cannot be undone.</p>',
      [
        { label: "Cancel", onClick: closeModal },
        { label: "View clearance", onClick: function () { closeModal(); viewStudent(stu.id, reqId); } },
        { label: "Release to student", cls: "btn-gold", onClick: function () {
          closeModal();
          var done = D.releaseClearance(reqId);
          if (!done) { toast("The clearance could not be released."); return; }
          renderAll();
          toast("The clearance was released to " + stu.name + ".");
        } }
      ]);
  }

  /* ---------- Payments & Receipts ---------- */

  // Semester filter (Payments table). It starts on the semester now. Fixed order: while the
  // school is in the 1st sem, the 2nd sem is locked; in the 2nd sem, the 1st sem stays open as the semester
  // before. "Late" appears only when a student still in the locked semester has something waiting.
  function fillSemSelect(sel, lateCount) {
    var now = D.schoolSem(), cur = sel.value;
    var opts = [
      { v: "1", t: "1st sem" + (now === 1 ? " (semester now)" : ""), off: false },
      { v: "2", t: "2nd sem" + (now === 2 ? " (semester now)" : " (locked)"), off: now === 1 }
    ];
    if (now === 1 && lateCount) opts.push({ v: "late", t: "Late: 2nd sem (" + lateCount + " waiting)", off: false });
    // "All semesters" shows every record, so nothing is ever hidden by the semester filter
    opts.push({ v: "all", t: "All semesters", off: false });
    sel.innerHTML = opts.map(function (o) {
      return '<option value="' + o.v + '"' + (o.off ? " disabled" : "") + ">" + esc(o.t) + "</option>";
    }).join("");
    // When the semester now changes (enrollment of the other semester was opened or changed back),
    // the filter jumps to the new semester now instead of staying on the old choice
    if (sel.getAttribute("data-now") !== String(now)) { cur = String(now); sel.setAttribute("data-now", String(now)); }
    var ok = opts.some(function (o) { return o.v === cur && !o.off; });
    sel.value = ok ? cur : String(now);
    return sel.value;
  }

  // Does a term belong to the chosen semester ("late" = the locked 2nd sem, waiting items only)?
  function inSem(term, semVal, waiting) {
    if (semVal === "all") return true;
    return semVal === "late" ? D.termSem(term) === 2 && waiting : D.termSem(term) === parseInt(semVal, 10);
  }

  // Two-step confirmation: the Treasurer confirms first, then the administrator gives the final confirmation.
  // stage: "treasurer" (waiting for the Treasurer), "admin" (waiting for you), "confirmed" (final) or "rejected"
  var STAGE_LABEL = { treasurer: "With Treasurer", admin: "To confirm", confirmed: "Confirmed", rejected: "Rejected" };
  // The tabs: Pending = confirmed by the Treasurer and waiting for the final confirmation
  var TAB_STAGE = { pending: "admin", verified: "confirmed", rejected: "rejected" };

  function renderPayments() {
    var tab = ui.paymentsTab;
    var year = $("#payments-year").value;
    var stageOf = function (p) { return D.paymentStage(p); };
    var lateCount = S().payments.filter(function (p) { return D.termSem(p.term) === 2 && stageOf(p) === "admin"; }).length;
    var semVal = fillSemSelect($("#payments-sem"), lateCount);

    // Payments of the chosen semester and year level (the year level of the term the payment was made in)
    var payments = S().payments.filter(function (p) {
      return inSem(p.term, semVal, stageOf(p) === "admin") && (!year || D.termYearLabel(p.term) === year);
    });
    var forTreasurer = payments.filter(function (p) { return stageOf(p) === "treasurer"; }).length;

    slot("payments-sub").textContent = "The Treasurer confirms each payment first. Then give the final confirmation here: Confirm sends the official receipt" +
      " and updates the student's settlements, or Reject it. Showing " + (semVal === "all" ? "all semesters" : semVal === "late" ? "the late 2nd sem payments" : "the " + D.SEM_LABEL[parseInt(semVal, 10)]) + ", " + (year ? year + " only." : "all year levels.") +
      (forTreasurer ? " " + forTreasurer + (forTreasurer === 1 ? " payment is" : " payments are") + " still waiting for the Treasurer (see All)." : "");

    var inStage = function (p) { return tab === "all" || stageOf(p) === TAB_STAGE[tab]; };
    var TOTAL_LABEL = { pending: "Waiting total", verified: "Confirmed total", rejected: "Unsettled total", all: "All total" };
    var inTab = payments.filter(inStage);
    var total = inTab.reduce(function (sum, p) { return sum + p.amount; }, 0);
    slot("payments-stats").innerHTML =
      '<article class="stat"><p class="stat-label">Waiting for your confirmation</p><p class="stat-value">' + payments.filter(function (p) { return stageOf(p) === "admin"; }).length + "</p>" +
      '<p class="mini">confirmed by the Treasurer</p></article>' +
      '<article class="stat"><p class="stat-label">Confirmed payments</p><p class="stat-value">' + payments.filter(function (p) { return stageOf(p) === "confirmed"; }).length + "</p>" +
      '<p class="mini">final, receipt sent</p></article>' +
      '<article class="stat"><p class="stat-label">' + TOTAL_LABEL[tab] + '</p><p class="stat-value stat-value--small">' + peso(total) + "</p>" +
      '<p class="mini">' + inTab.length + (inTab.length === 1 ? " payment" : " payments") + "</p></article>";

    // Order: year, then student name, then newest receipt first
    var list = inTab.sort(function (a, b) {
      var sa = D.student(a.studentId), sb = D.student(b.studentId);
      return yearRank(sa.year) - yearRank(sb.year) ||
        sa.name.localeCompare(sb.name) ||
        new Date(b.date) - new Date(a.date);
    });

    slot("payments-table").innerHTML =
      "<table class=\"table-payments\"><thead><tr><th scope=\"col\">Reference receipt no.</th><th scope=\"col\">Student</th><th scope=\"col\">Term</th>" +
      "<th scope=\"col\">Purpose</th><th scope=\"col\">Amount</th><th scope=\"col\">Status</th><th scope=\"col\">Action</th></tr></thead><tbody>" +
      (list.length ? list.map(function (p) {
        var stu = D.student(p.studentId), stage = stageOf(p);
        var actions = '<button class="btn btn-ghost btn-sm" type="button" data-action="view-receipt" data-id="' + p.id + '">View</button>';
        if (stage === "admin") {
          actions = '<button class="btn btn-gold btn-sm" type="button" data-action="verify-payment" data-id="' + p.id + '">Confirm</button>' + actions +
            '<button class="btn btn-danger-ghost btn-sm" type="button" data-action="reject-payment" data-id="' + p.id + '">Reject</button>';
        }
        var by = stage === "admin" && p.treasurer ? '<span class="sub">Treasurer confirmed (' + esc(p.treasurer.name) + ")</span>" : stage === "treasurer" ? '<span class="sub">Treasurer has not confirmed yet</span>' : "";
        // The method is under the reference no., and the date under the amount (fewer columns, one line of buttons)
        return "<tr><td>" + esc(p.receiptNo) + '<span class="sub">' + esc(p.method || "\u2014") + "</span></td><td>" + esc(stu.name) + '<span class="sub">' + esc(stu.number) + "</span></td><td>" + esc(D.termLabel(p.term)) + "</td><td>" +
          esc(p.purpose) + "</td><td>" + peso(p.amount) + '<span class="sub">' + fmtDate(p.date) + "</span></td><td>" + badge(STAGE_LABEL[stage]) + by +
          '</td><td><div class="btn-row">' + actions + "</div></td></tr>";
      }).join("") : empty(tab === "pending" ? "No payments are waiting for your confirmation. Payments appear here after the Treasurer confirms them." : "No payments to show.", 7)) + "</tbody></table>";

    // Show only the current view: payments table, requests list or receipt editor
    slot("payments-main").hidden = ui.paymentsView !== "main";
    slot("receipt-editor").hidden = ui.paymentsView !== "editor";
  }

  function viewReceipt(id) {
    var p = null;
    S().payments.forEach(function (x) { if (x.id === id) p = x; });
    var stu = D.student(p.studentId);
    openModal("Receipt " + p.receiptNo,
      '<dl class="details"><div><dt>Student</dt><dd>' + esc(stu.name) + " (" + esc(stu.number) + ")</dd></div>" +
      "<div><dt>Year level</dt><dd>" + esc(stu.year) + "</dd></div>" +
      "<div><dt>Purpose</dt><dd>" + esc(p.purpose) + itemsSub(p) + "</dd></div>" +
      "<div><dt>Amount</dt><dd>" + peso(p.amount) + "</dd></div>" +
      "<div><dt>Payment method</dt><dd>" + esc(p.method || "\u2014") + "</dd></div>" +
      "<div><dt>Date</dt><dd>" + fmtDate(p.date) + "</dd></div>" +
      "<div><dt>Status</dt><dd>" + badge(STAGE_LABEL[D.paymentStage(p)]) + "</dd></div>" +
      "<div><dt>Treasurer</dt><dd>" + (p.treasurer ? "Confirmed by " + esc(p.treasurer.name) + " on " + fmtDate(p.treasurer.at) : p.status === "rejected" ? "\u2014" : "Not confirmed yet") + "</dd></div>" +
      (p.gatewayPaymentId ? "<div><dt>Gateway payment ID</dt><dd>" + esc(p.gatewayPaymentId) + "</dd></div>" +
        "<div><dt>Checkout ID</dt><dd>" + esc(p.checkoutId) + "</dd></div>" : "") + "</dl>" +
      (p.note ? '<p class="modal-line">Note: ' + esc(p.note) + "</p>" : "") +
      (function () {
        var rec = D.receiptOfPayment(p.id);
        if (!rec) return "";
        return '<p class="modal-line">Official receipt: <strong>' + (rec.status === "issued" ? "issued</strong> on " + fmtDate(rec.issued) + (rec.confirmedBy ? " by " + esc(rec.confirmedBy.name) + " (" + esc(rec.confirmedBy.dept) + ")" : "") : "not sent yet</strong>. The final confirmation sends it to the student") + ".</p>";
      })(), (function () {
        // Check or edit the receipt while it is not sent; view it once it is sent
        var rec = D.receiptOfPayment(p.id);
        var buttons = [{ label: "Close", onClick: closeModal }];
        if (rec && rec.status === "issued") buttons.push({ label: "View official receipt", cls: "btn-gold", onClick: function () { closeModal(); viewOfficial(rec.id); } });
        else if (rec && D.paymentStage(p) === "admin") {
          buttons.push({ label: "Check or edit receipt", onClick: function () { closeModal(); openEditor(rec.id); } });
          buttons.push({ label: "Confirm", cls: "btn-gold", onClick: function () { closeModal(); reviewReceipt(rec.id); } });
        }
        return buttons;
      })());
  }

  function showPaymentsView(view) {
    ui.paymentsView = view;
    if (view !== "editor") ui.editingId = null;
    renderPayments();
    window.scrollTo(0, 0);
  }

  // Shows the receipt exactly as the student will get it, with the payment details to check, then confirms it
  function reviewReceipt(id) {
    var rec = D.receiptById(id);
    var pay = D.payment(rec.paymentId);
    var data = D.receiptDraft(id);
    var preview = {};
    Object.keys(rec).forEach(function (k) { preview[k] = rec[k]; });
    Object.keys(data).forEach(function (k) { preview[k] = data[k]; });
    preview.status = "draft";
    preview.issued = null;
    var total = D.receiptTotal(preview);

    openModal("Final confirmation of this payment",
      '<dl class="details">' +
        "<div><dt>Student</dt><dd>" + esc(data.name) + " (" + esc(data.number) + ")</dd></div>" +
        "<div><dt>Reference receipt no.</dt><dd>" + esc(pay.receiptNo) + "</dd></div>" +
        "<div><dt>Payment method</dt><dd>" + esc(pay.method) + "</dd></div>" +
        "<div><dt>Paid on</dt><dd>" + fmtDateTime(pay.date) + "</dd></div>" +
        "<div><dt>Amount paid</dt><dd>" + peso(pay.amount) + "</dd></div>" +
        "<div><dt>Payment status</dt><dd>" + badge(STAGE_LABEL[D.paymentStage(pay)]) + (pay.treasurer ? '<span class="sub">by ' + esc(pay.treasurer.name) + "</span>" : "") + "</dd></div>" +
      "</dl>" +
      (Math.abs(total - pay.amount) >= 0.005 ? '<p class="notice">The receipt total (' + peso(total) + ") does not match the amount paid. Use Edit receipt to fix it.</p>" : "") +
      D.receiptHtml(preview) +
      '<p class="modal-line">The Treasurer already confirmed this payment. By confirming it, this official receipt is sent to ' + esc(data.name) +
        ", who can view and download it in Receipts, and the student's settlements are updated. A sent receipt can no longer be edited.</p>",
      [
        { label: "Cancel", onClick: closeModal },
        { label: "Edit receipt", onClick: function () { closeModal(); openEditor(id); } },
        { label: "Confirm and send receipt", cls: "btn-gold", onClick: function () {
          closeModal();
          if (!D.issueReceipt(id, data)) { toast("This payment must be confirmed by the Treasurer first."); renderAll(); return; }
          showPaymentsView("main");
          renderAll();
          toast("Payment " + pay.receiptNo + " is confirmed. The receipt was sent to " + data.name + " and the settlements were updated.");
        } }
      ]);
  }

  function viewOfficial(id) {
    openModal("Official receipt", D.receiptHtml(D.receiptById(id)));
  }

  /* ---------- Official receipts: editor ---------- */

  function todayText() {
    var d = new Date();
    return d.getFullYear() + "-" + ("0" + (d.getMonth() + 1)).slice(-2) + "-" + ("0" + d.getDate()).slice(-2);
  }

  function openEditor(id) {
    var rec = D.receiptById(id);
    var pay = D.payment(rec.paymentId);
    ui.editingId = id;

    // A new request starts with the student's details and the payment as its first item
    var start = D.receiptDraft(id);

    slot("receipt-editor").innerHTML =
      '<div class="panel-bar"><button class="btn btn-ghost" type="button" data-action="cancel-editor">&larr; Back to payments</button></div>' +
      '<div class="editor-grid">' +
        '<section class="card"><div class="card-head"><h2>Edit receipt</h2><span class="mini">Payment ' + esc(pay.receiptNo) + " \u00b7 " + peso(pay.amount) + "</span></div>" +
          '<form id="receipt-edit" novalidate>' +
            '<p class="editor-label">Receipt details</p>' +
            '<div class="form-grid">' +
              '<div class="field"><label for="ed-date">Receipt date</label><input class="control" id="ed-date" type="date" value="' + esc(start.date) + '" aria-describedby="ed-date-error"><p class="field-error" id="ed-date-error" aria-live="polite"></p></div>' +
              '<div class="field"><label for="ed-method">Payment method</label><select class="control" id="ed-method">' +
                Object.keys(D.METHODS).map(function (m) { return "<option" + (m === start.method ? " selected" : "") + ">" + esc(m) + "</option>"; }).join("") +
              "</select></div>" +
            "</div>" +
            '<p class="editor-label">Student details</p>' +
            '<div class="form-grid">' +
              '<div class="field"><label for="ed-name">Received from</label><input class="control" id="ed-name" type="text" value="' + esc(start.name) + '" aria-describedby="ed-name-error"><p class="field-error" id="ed-name-error" aria-live="polite"></p></div>' +
              '<div class="field"><label for="ed-number">Student number</label><input class="control" id="ed-number" type="text" value="' + esc(start.number) + '"></div>' +
              '<div class="field"><label for="ed-yearblock">Year level</label><input class="control" id="ed-yearblock" type="text" value="' + esc(start.yearBlock) + '"></div>' +
            "</div>" +
            '<p class="editor-label">Breakdown</p>' +
            '<div data-slot="ed-items"></div>' +
            '<button class="btn btn-ghost btn-sm" type="button" data-action="add-item">+ Add item</button>' +
            '<p class="field-error" id="ed-items-error" aria-live="polite"></p>' +
            '<p class="editor-total">Total: <strong data-slot="ed-total"></strong></p>' +
            '<p class="notice" data-slot="ed-warning" hidden></p>' +
            '<div class="field"><label for="ed-remarks">Remarks (optional)</label><textarea class="control" id="ed-remarks" rows="2">' + esc(start.remarks) + "</textarea></div>" +
            '<div class="btn-row editor-actions">' +
              '<button class="btn btn-ghost" type="button" data-action="save-draft">Save draft</button>' +
              '<button class="btn btn-gold" type="button" data-action="send-receipt">Send to student</button>' +
            "</div>" +
          "</form>" +
        "</section>" +
        '<section class="card editor-preview"><div class="card-head"><h2>Preview</h2><span class="mini">What the student will receive</span></div><div data-slot="ed-preview"></div></section>' +
      "</div>";

    renderItems(start.items.length ? start.items : [{ desc: "", amount: "" }]);
    showPaymentsView("editor");
    ui.editingId = id;
    updatePreview();
  }

  function renderItems(items) {
    slot("ed-items").innerHTML = items.map(function (it, i) {
      return '<div class="item-row">' +
        '<label class="sr-only" for="ed-desc-' + i + '">Description ' + (i + 1) + "</label>" +
        '<input class="control" id="ed-desc-' + i + '" type="text" placeholder="Description" value="' + esc(it.desc) + '" data-item-desc>' +
        '<label class="sr-only" for="ed-amt-' + i + '">Amount ' + (i + 1) + "</label>" +
        '<input class="control" id="ed-amt-' + i + '" type="text" inputmode="decimal" placeholder="0.00" value="' + esc(it.amount === "" ? "" : Number(it.amount).toFixed(2)) + '" data-item-amount>' +
        '<button class="btn btn-danger-ghost btn-sm" type="button" data-action="remove-item" data-index="' + i + '"' + (items.length === 1 ? " disabled" : "") + ">Remove</button>" +
      "</div>";
    }).join("");
  }

  function readItems() {
    var descs = $$("[data-item-desc]");
    var amts = $$("[data-item-amount]");
    return descs.map(function (d, i) {
      var text = amts[i].value.trim().replace(/,/g, "");
      return { desc: d.value.trim(), amount: text === "" ? "" : text };
    });
  }

  function validAmount(text) { return /^\d+(\.\d{1,2})?$/.test(String(text)) && parseFloat(text) > 0; }

  // Reads the whole form into a receipt object
  function readEditor() {
    return {
      date: $("#ed-date").value,
      method: $("#ed-method").value,
      name: $("#ed-name").value.trim(),
      number: $("#ed-number").value.trim(),
      yearBlock: $("#ed-yearblock").value.trim(),
      items: readItems().map(function (it) { return { desc: it.desc, amount: validAmount(it.amount) ? Math.round(parseFloat(it.amount) * 100) / 100 : 0 }; }),
      remarks: $("#ed-remarks").value.trim()
    };
  }

  function updatePreview() {
    if (ui.paymentsView !== "editor") return;
    var rec = D.receiptById(ui.editingId);
    var data = readEditor();
    var preview = {};
    Object.keys(rec).forEach(function (k) { preview[k] = rec[k]; });
    Object.keys(data).forEach(function (k) { preview[k] = data[k]; });
    preview.status = "draft";
    preview.issued = null;

    var total = D.receiptTotal(preview);
    var paid = D.payment(rec.paymentId).amount;
    slot("ed-total").textContent = peso(total);
    var warn = slot("ed-warning");
    warn.hidden = Math.abs(total - paid) < 0.005;
    warn.textContent = "The total (" + peso(total) + ") does not match the verified payment (" + peso(paid) + "). Check the breakdown before sending.";
    slot("ed-preview").innerHTML = D.receiptHtml(preview);
  }

  // Checks the form before sending; returns true when everything is filled in correctly
  function checkEditor() {
    var ok = true;
    function check(id, bad, message) { setErr(id, bad ? message : ""); if (bad) ok = false; }
    check("ed-date", !$("#ed-date").value, "Choose the receipt date.");
    check("ed-name", !$("#ed-name").value.trim(), "Enter the name of the student.");
    var items = readItems();
    var badItem = items.some(function (it) { return !it.desc || !validAmount(it.amount); });
    $("#ed-items-error").textContent = badItem ? "Each item needs a description and an amount greater than zero, for example 150 or 150.50." : "";
    if (badItem) ok = false;
    return ok;
  }

  function sendReceipt() {
    if (!checkEditor()) { toast("Please fix the highlighted fields first."); return; }
    var data = readEditor();
    var rec = D.receiptById(ui.editingId);
    var pay = D.payment(rec.paymentId);
    var total = D.receiptTotal(data);
    openModal("Send receipt to student?",
      '<dl class="details"><div><dt>Student</dt><dd>' + esc(data.name) + " (" + esc(data.number) + ")</dd></div>" +
      "<div><dt>Reference receipt no.</dt><dd>" + esc(pay.receiptNo) + "</dd></div>" +
      "<div><dt>Total</dt><dd>" + peso(total) + "</dd></div>" +
      "<div><dt>Items</dt><dd>" + data.items.length + "</dd></div></dl>" +
      (Math.abs(total - pay.amount) >= 0.005 ? '<p class="notice">The total does not match the verified payment of ' + peso(pay.amount) + ".</p>" : "") +
      '<p class="modal-line">Once sent, the student is notified and the receipt can no longer be edited.</p>',
      [
        { label: "No, keep editing", onClick: closeModal },
        { label: "Yes, send receipt", cls: "btn-gold", onClick: function () {
          closeModal();
          var done = D.issueReceipt(ui.editingId, data);
          showPaymentsView("main");
          renderAll();
          toast(done ? "Payment " + pay.receiptNo + " is confirmed. The receipt was sent to " + data.name + " and the settlements were updated."
            : "This payment must be confirmed by the Treasurer first.");
        } }
      ]);
  }

  /* ---------- Settings ---------- */

  // The administrator's photo, or the first letter of the name when there is no photo
  function fillAvatar(el) {
    var m = me();
    if (m.photo) el.innerHTML = '<img src="' + m.photo + '" alt="">';
    else el.textContent = m.name.charAt(0).toUpperCase() || "A";
  }

  function longDate(value) {
    return new Date(value + "T00:00:00").toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
  }

  function renderSettings() {
    var m = me();

    // Account overview
    fillAvatar(slot("acct-avatar"));
    slot("acct-name").textContent = m.name;
    slot("photo-remove").hidden = !m.photo;
    slot("acct-id").textContent = m.employeeId;
    slot("acct-office").textContent = m.office;
    slot("acct-created").textContent = longDate(m.created);
    slot("acct-by").textContent = m.createdBy;
    slot("acct-status").textContent = m.status === "active" ? "Active" : "Inactive";

    // Security: when the password was last changed
    var today = new Date(); today.setHours(0, 0, 0, 0);
    var days = Math.max(0, Math.round((today - new Date(m.passwordChanged + "T00:00:00")) / 86400000));
    slot("pw-changed").textContent = "Last changed " + (days === 0 ? "today" : days === 1 ? "1 day ago" : days + " days ago");

    // Do not overwrite a form while the administrator is typing in it
    if (!$("#profile-form").contains(document.activeElement)) {
      $("#set-name").value = m.name;
      $("#set-email").value = m.email;
      $("#set-contact").value = m.contact || "";
      $("#set-recovery").value = m.recoveryEmail || "";
    }
    if (!$("#prefs-form").contains(document.activeElement)) {
      var p = m.prefs;
      $("#pref-request").checked = !!p.emailNewRequest;
      $("#pref-receipt").checked = !!p.emailReceipt;
      $("#pref-device").checked = !!p.emailNewDevice;
      $("#pref-logout").value = p.autoLogout;
      $("#pref-theme").value = p.theme;
    }
  }

  // Settings tabs: Profile and Security
  function showSettingsTab(name) {
    $$("[data-settings-tab]").forEach(function (t) {
      var on = t.getAttribute("data-settings-tab") === name;
      t.classList.toggle("is-active", on);
      t.setAttribute("aria-selected", String(on));
    });
    $$("[data-settings-view]").forEach(function (v) { v.hidden = v.getAttribute("data-settings-view") !== name; });
  }

  /* ---------- Fee Management ----------
     The administrator adds, edits and removes the settlements (fees). Who pays a fee:
     every year level, some year levels, or chosen students only. The fee then shows in
     My Clearance for each of those students in their current term. */

  var feeUi = { search: "" };

  function yearOptions(selected) {
    return D.YEARS.map(function (y) {
      return '<label><input type="checkbox" name="fee-year" value="' + esc(y) + '"' + (selected.indexOf(y) > -1 ? " checked" : "") + "> " + esc(y) + "</label>";
    }).join("");
  }

  function studentOptions(p, picked, search) {
    var q = (search || "").toLowerCase();
    var list = S().students.filter(function (s) { return s.status !== "archived"; })
      .filter(function (s) { return !q || (s.name + " " + s.number).toLowerCase().indexOf(q) > -1 || picked.indexOf(s.id) > -1; })
      .sort(function (a, b) { return a.name.localeCompare(b.name); });
    return list.length ? list.map(function (s) {
      return '<label><input type="checkbox" name="' + p + '-student" value="' + s.id + '"' + (picked.indexOf(s.id) > -1 ? " checked" : "") + "> " +
        esc(s.name) + " · " + esc(s.number) + '<span class="sub">' + esc(D.termLabel(s.term)) + "</span></label>";
    }).join("") : '<p class="empty">No students found.</p>';
  }

  // Add a fee: one row per settlement (name and amount), like the student's "What are you paying for?".
  // All the rows share the fee type, description, semester, who pays and deadline.
  function feeRowHtml(r, i, count) {
    return '<div class="fee-row" data-fee-row>' +
      '<label class="sr-only" for="fa-name-' + i + '">Settlement ' + (i + 1) + "</label>" +
      '<input class="control" id="fa-name-' + i + '" type="text" maxlength="60" placeholder="Type a settlement, for example Department shirt" value="' + esc(r.name) + '" data-fee-name>' +
      '<label class="sr-only" for="fa-amount-' + i + '">Amount ' + (i + 1) + "</label>" +
      '<input class="control" id="fa-amount-' + i + '" type="text" inputmode="decimal" placeholder="Amount" value="' + esc(String(r.amount)) + '" data-fee-amount>' +
      '<button class="btn btn-danger-ghost btn-sm" type="button" data-fee-row-remove="' + i + '"' + (count === 1 ? " disabled" : "") + ">Remove</button></div>";
  }

  function feeRowsHtml(rows) {
    return '<div class="fee-items"><p class="fee-items-label">Settlements</p>' +
      '<p class="hint">Type each settlement students pay for this fee, with its amount. Use + Add item for more.</p>' +
      '<div class="fee-row fee-row--head" aria-hidden="true"><span>Settlement</span><span>Amount (PHP)</span><span></span></div>' +
      '<div data-fee-rows>' + rows.map(function (r, i) { return feeRowHtml(r, i, rows.length); }).join("") + "</div>" +
      '<button class="btn btn-ghost btn-sm" type="button" data-fee-row-add>+ Add item</button>' +
      '<p class="field-error" id="fa-rows-error" aria-live="polite"></p>' +
      '<p class="fee-items-sum" data-fee-rows-sum></p></div>';
  }

  function readFeeRows(root) {
    return Array.prototype.map.call(root.querySelectorAll("[data-fee-row]"), function (row) {
      return { name: row.querySelector("[data-fee-name]").value, amount: row.querySelector("[data-fee-amount]").value };
    });
  }

  function drawFeeRows(root, rows) {
    root.querySelector("[data-fee-rows]").innerHTML = rows.map(function (r, i) { return feeRowHtml(r, i, rows.length); }).join("");
    var e = root.querySelector("#fa-rows-error"); if (e) e.textContent = "";
    updateFeeRowsSum(root);
  }

  function updateFeeRowsSum(root) {
    var total = 0, n = 0;
    readFeeRows(root).forEach(function (r) {
      var t = String(r.amount).trim().replace(/,/g, "");
      if (r.name.trim() && /^\d+(\.\d{1,2})?$/.test(t) && parseFloat(t) > 0) { total += parseFloat(t); n++; }
    });
    root.querySelector("[data-fee-rows-sum]").textContent = n ? n + (n === 1 ? " settlement" : " settlements") + ", total " + peso(total) + "." : "";
  }

  // The form (p = "fa" for Add a fee, "fe" for the Edit pop-up)
  function feeFormHtml(p, f) {
    f = f || {};
    var type = f.feeType || D.FEE_TYPES[0];
    var def = D.FEE_DEFAULTS[type];
    var sem = f.sem || def.sem;
    var assign = f.studentIds && f.studentIds.length ? "students" : f.years && f.years.length ? "years" : (f.id ? "all" : (def.years ? "years" : "all"));
    var years = f.years || (f.id ? [] : def.years || []);
    var picked = f.studentIds || [];
    var multi = p === "fa";
    return '<div class="form-grid">' +
        '<div class="field"><label for="' + p + '-type">Fee type</label><select class="control" id="' + p + '-type"' + (f.id ? " disabled" : "") + ">" +
          D.FEE_TYPES.map(function (t) { return "<option" + (t === type ? " selected" : "") + ">" + esc(t) + "</option>"; }).join("") + "</select>" +
          '<p class="field-error" id="' + p + '-type-error" aria-live="polite"></p></div>' +
        (multi ? "" : '<div class="field"><label for="' + p + '-name">Settlement name</label><input class="control" id="' + p + '-name" type="text" maxlength="60" placeholder="Example: Department shirt" value="' + esc(f.name || "") + '" aria-describedby="' + p + '-name-error">' +
          '<p class="field-error" id="' + p + '-name-error" aria-live="polite"></p></div>') +
      "</div>" +
      '<div class="field"><label for="' + p + '-desc">Description <span class="mini">(optional)</span></label><textarea class="control" id="' + p + '-desc" rows="2" maxlength="200" placeholder="What the fee is for">' + esc(f.description || "") + "</textarea></div>" +
      (multi ? feeRowsHtml([{ name: "", amount: "" }]) : "") +
      '<div class="form-grid">' +
        (multi ? "" : '<div class="field"><label for="' + p + '-amount">Amount (PHP)</label><input class="control" id="' + p + '-amount" type="text" inputmode="decimal" placeholder="Example: 350" value="' + (f.amount != null ? esc(String(f.amount)) : "") + '" aria-describedby="' + p + '-amount-error">' +
          '<p class="field-error" id="' + p + '-amount-error" aria-live="polite"></p></div>') +
        '<div class="field"><label for="' + p + '-sem">Semester</label><select class="control" id="' + p + '-sem">' +
          '<option value="1"' + (sem === 1 ? " selected" : "") + ">1st sem</option><option value=\"2\"" + (sem === 2 ? " selected" : "") + ">2nd sem</option></select></div>" +
      "</div>" +
      '<div class="field"><span class="field-label-text"><strong>Who pays</strong></span><div class="fee-who" role="radiogroup">' +
        '<label><input type="radio" name="' + p + '-assign" value="all"' + (assign === "all" ? " checked" : "") + "> Every year level</label>" +
        '<label><input type="radio" name="' + p + '-assign" value="years"' + (assign === "years" ? " checked" : "") + "> Specific year levels</label>" +
        '<label><input type="radio" name="' + p + '-assign" value="students"' + (assign === "students" ? " checked" : "") + "> Specific students</label>" +
      "</div>" +
      '<div class="fee-years" data-fee-years' + (assign === "years" ? "" : " hidden") + ">" + yearOptions(years).replace(/name="fee-year"/g, 'name="' + p + '-year"') + "</div>" +
      '<div data-fee-students' + (assign === "students" ? "" : " hidden") + '>' +
        '<input class="control" type="search" id="' + p + '-search" placeholder="Search by name or Student ID number">' +
        '<div class="fee-students-list" data-fee-student-list>' + studentOptions(p, picked, "") + "</div>" +
        '<p class="fee-picked" data-fee-picked>' + picked.length + " selected</p></div>" +
      '<p class="field-error" id="' + p + '-assign-error" aria-live="polite"></p></div>' +
      '<div class="field"><label for="' + p + '-deadline">Payment deadline <span class="mini">(optional)</span></label><input class="control" id="' + p + '-deadline" type="date" value="' + esc(f.deadline || "") + '"></div>';
  }

  // Reads and checks the form; returns the fee data or null (errors are shown)
  function readFeeForm(p, root) {
    var get = function (sel) { return root.querySelector(sel); };
    var rows = null, rowsErr = "";
    if (p === "fa") {
      // Every filled row needs a name and an amount; empty rows are skipped; no name twice
      rows = [];
      var seen = {};
      readFeeRows(root).forEach(function (r, i) {
        var n = r.name.trim(), t = String(r.amount).trim().replace(/,/g, "");
        if (rowsErr || (!n && !t)) return;
        if (!n) rowsErr = "Row " + (i + 1) + ": type the settlement name.";
        else if (!(/^\d+(\.\d{1,2})?$/.test(t) && parseFloat(t) > 0)) rowsErr = "Row " + (i + 1) + ": enter an amount more than 0, for example 350 or 1200.50.";
        else if (seen[n.toLowerCase()]) rowsErr = n + " is listed more than once.";
        else { seen[n.toLowerCase()] = true; rows.push({ name: n, amount: Math.round(parseFloat(t) * 100) / 100 }); }
      });
      if (!rowsErr && !rows.length) rowsErr = "Type at least one settlement and its amount.";
      get("#fa-rows-error").textContent = rowsErr;
    }
    var name = rows ? (rows[0] || {}).name || "" : get("#" + p + "-name").value.trim();
    var amountText = rows ? String((rows[0] || {}).amount || "") : get("#" + p + "-amount").value.trim().replace(/,/g, "");
    var amountOk = /^\d+(\.\d{1,2})?$/.test(amountText) && parseFloat(amountText) > 0;
    var assign = (get('input[name="' + p + '-assign"]:checked') || {}).value || "all";
    var years = Array.prototype.map.call(root.querySelectorAll('input[name="' + p + '-year"]:checked'), function (c) { return c.value; });
    var ids = Array.prototype.map.call(root.querySelectorAll('input[name="' + p + '-student"]:checked'), function (c) { return parseInt(c.value, 10); });
    if (!rows) {
      setErr(p + "-name", name ? "" : "Enter the settlement name.");
      setErr(p + "-amount", amountOk ? "" : "Enter an amount more than 0, for example 350 or 1200.50.");
    }
    var who = assign === "years" && !years.length ? "Choose at least one year level." : assign === "students" && !ids.length ? "Choose at least one student." : "";
    var err = get("#" + p + "-assign-error"); if (err) err.textContent = who;
    if (rowsErr || !name || !amountOk || who) return null;
    return {
      rows: rows,
      feeType: get("#" + p + "-type").value, name: name, description: get("#" + p + "-desc").value,
      amount: Math.round(parseFloat(amountText) * 100) / 100, sem: parseInt(get("#" + p + "-sem").value, 10),
      assign: assign, years: years, studentIds: ids, deadline: get("#" + p + "-deadline").value
    };
  }

  // Keeps the form in step: who-pays boxes, defaults of the fee type, student search
  function wireFeeForm(p, root, isNew) {
    if (root.getAttribute("data-fee-wired") === p) return;   // wired once (the Edit pop-up is reused)
    root.setAttribute("data-fee-wired", p);
    root.addEventListener("change", function (event) {
      var t = event.target;
      if (t.name === p + "-assign") {
        root.querySelector("[data-fee-years]").hidden = t.value !== "years";
        root.querySelector("[data-fee-students]").hidden = t.value !== "students";
        var err = root.querySelector("#" + p + "-assign-error"); if (err) err.textContent = "";
      }
      if (t.id === p + "-type" && isNew) {
        // The usual semester and year levels of the chosen fee type
        var def = D.FEE_DEFAULTS[t.value];
        root.querySelector("#" + p + "-sem").value = String(def.sem);
        var mode = def.years ? "years" : "all";
        root.querySelector('input[name="' + p + '-assign"][value="' + mode + '"]').checked = true;
        root.querySelector("[data-fee-years]").hidden = mode !== "years";
        root.querySelector("[data-fee-students]").hidden = true;
        Array.prototype.forEach.call(root.querySelectorAll('input[name="' + p + '-year"]'), function (c) { c.checked = !!def.years && def.years.indexOf(c.value) > -1; });
      }
      if (t.name === p + "-student") {
        root.querySelector("[data-fee-picked]").textContent = root.querySelectorAll('input[name="' + p + '-student"]:checked').length + " selected";
      }
    });
    root.addEventListener("input", function (event) {
      var t = event.target;
      if (t.id === p + "-search") {
        var picked = Array.prototype.map.call(root.querySelectorAll('input[name="' + p + '-student"]:checked'), function (c) { return parseInt(c.value, 10); });
        root.querySelector("[data-fee-student-list]").innerHTML = studentOptions(p, picked, t.value);
      }
      if (t.id === p + "-name" || t.id === p + "-amount") setErr(t.id, "");
      if (t.hasAttribute("data-fee-name") || t.hasAttribute("data-fee-amount")) {
        var e = root.querySelector("#fa-rows-error"); if (e) e.textContent = "";
        updateFeeRowsSum(root);
      }
    });
    root.addEventListener("click", function (event) {
      if (event.target.closest("[data-fee-row-add]")) {
        var rows = readFeeRows(root); rows.push({ name: "", amount: "" });
        drawFeeRows(root, rows);
        root.querySelector("#fa-name-" + (rows.length - 1)).focus();
      }
      var rm = event.target.closest("[data-fee-row-remove]");
      if (rm) {
        var list = readFeeRows(root); list.splice(parseInt(rm.getAttribute("data-fee-row-remove"), 10), 1);
        drawFeeRows(root, list.length ? list : [{ name: "", amount: "" }]);
      }
    });
  }

  function renderFeeForm() {
    var form = slot("fee-form");
    form.innerHTML = feeFormHtml("fa", null) +
      '<div class="fee-form-actions"><button class="btn btn-gold" type="submit">Add fee</button><span class="mini">Students it applies to are notified.</span></div>';
  }

  // Total per year level and semester (active fees for every student or for year levels)
  function renderFeeSummary() {
    var fees = (S().settlements || []).filter(function (f) { return !f.removed && !(f.studentIds && f.studentIds.length); });
    var total = function (year, sem) {
      return fees.filter(function (f) { return (f.sem || 1) === sem && (!f.years || !f.years.length || f.years.indexOf(year) > -1); })
        .reduce(function (t, f) { return t + f.amount; }, 0);
    };
    slot("fee-summary").innerHTML = '<table class="table-fee-sum"><thead><tr><th scope="col">Year level</th><th scope="col" class="num">1st sem</th><th scope="col" class="num">2nd sem</th></tr></thead><tbody>' +
      D.YEARS.map(function (y) { return "<tr><td>" + esc(y) + '</td><td class="num">' + peso(total(y, 1)) + '</td><td class="num">' + peso(total(y, 2)) + "</td></tr>"; }).join("") +
      "</tbody></table>";
  }

  function renderFeeTable() {
    var sem = $("#fees-sem").value, status = $("#fees-status").value;
    var order = D.FEE_TYPES;
    // An older version of an edited fee is kept for finished terms but not listed (only its newest version is)
    var replaced = {};
    (S().settlements || []).forEach(function (f) { (f.replaces || []).forEach(function (id) { replaced[id] = true; }); });
    var list = (S().settlements || []).filter(function (f) {
      return !replaced[f.id] && (!sem || String(f.sem || 1) === sem) && (!status || (status === "active" ? !f.removed : !!f.removed));
    }).sort(function (a, b) {
      return (a.sem || 1) - (b.sem || 1) || order.indexOf(a.feeType) - order.indexOf(b.feeType) || a.name.localeCompare(b.name);
    });
    slot("fees-table").innerHTML = '<table class="table-fees"><thead><tr><th scope="col">Settlement</th><th scope="col">Semester</th><th scope="col">Who pays</th>' +
      '<th scope="col" class="num">Amount</th><th scope="col">Deadline</th><th scope="col">Students now</th><th scope="col">Status</th><th scope="col">Action</th></tr></thead><tbody>' +
      (list.length ? list.map(function (f) {
        var now = f.removed ? [] : D.feeStudents(f);
        var actions = f.removed
          ? '<button class="btn btn-ghost btn-sm" type="button" data-fee-action="restore" data-fee="' + esc(f.id) + '">Restore</button>'
          : '<button class="btn btn-ghost btn-sm" type="button" data-fee-action="edit" data-fee="' + esc(f.id) + '">Edit</button>' +
            '<button class="btn btn-danger-ghost btn-sm" type="button" data-fee-action="remove" data-fee="' + esc(f.id) + '">Remove</button>';
        return "<tr><td>" + esc(f.name) + '<span class="sub">' + esc(f.feeType) + (f.description ? " · " + esc(f.description) : "") + "</span></td>" +
          "<td>" + esc(D.SEM_LABEL[f.sem || 1]) + "</td><td>" + esc(D.feeWho(f)) + '</td><td class="num">' + peso(f.amount) + "</td>" +
          "<td>" + (f.deadline ? fmtDate(f.deadline) : "—") + "</td>" +
          "<td>" + (f.removed ? "—" : now.length + (now.length === 1 ? " student" : " students")) + "</td>" +
          "<td>" + badge(f.removed ? "Removed" : "Active") + (f.removed ? '<span class="sub">Since ' + fmtDate(f.removed) + "</span>" : "") + "</td>" +
          '<td><div class="btn-row">' + actions + "</div></td></tr>";
      }).join("") : empty(status === "removed" ? "No removed fees." : "No fees yet. Add one above.", 8)) + "</tbody></table>";
  }

  function renderFees() {
    // The Add form is drawn once (so typing is never lost when the page redraws)
    if (!slot("fee-form").innerHTML) { renderFeeForm(); wireFeeForm("fa", slot("fee-form"), true); }
    renderFeeSummary();
    renderFeeTable();
  }

  slot("fee-form").addEventListener("submit", function (event) {
    event.preventDefault();
    var data = readFeeForm("fa", slot("fee-form"));
    if (!data) return;
    var added = [];
    data.rows.forEach(function (r) {
      var f = D.addFee(Object.assign({}, data, { name: r.name, amount: r.amount }));
      if (f) added.push(f);
    });
    if (!added.length) { toast("The fee could not be added. Check the details."); return; }
    var n = D.feeStudents(added[0]).length;
    renderFeeForm();
    renderAll();
    toast((added.length === 1 ? added[0].name + " was added. " : added.length + " settlements were added (" + data.feeType + "). ") +
      (n ? n + (n === 1 ? " student sees" : " students see") + " it in My Clearance now." : "It shows when students reach the " + D.SEM_LABEL[added[0].sem] + "."));
  });

  function editFee(id) {
    var f = D.feeById(id);
    if (!f) return;
    openModal("Edit fee", feeFormHtml("fe", f) +
      '<p class="mini">Changing the amount, semester or who pays starts a new version from today. Finished terms keep the old amount, and payments already made still count.</p>',
      [{ label: "Cancel", onClick: closeModal },
       { label: "Save changes", cls: "btn-gold", onClick: function () {
         var data = readFeeForm("fe", $("#modal-body"));
         if (!data) return;
         var g = D.updateFee(id, data);
         closeModal();
         if (!g) { toast("The fee could not be saved."); return; }
         renderAll();
         toast(g.name + " was updated.");
       } }]);
    wireFeeForm("fe", $("#modal-body"), false);
  }

  function askRemoveFee(id) {
    var f = D.feeById(id);
    if (!f) return;
    var now = D.feeStudents(f).length, paid = D.feePaidCount(f);
    openModal("Remove " + f.name + "?",
      "<p>Students will no longer need to pay <strong>" + esc(f.name) + "</strong> (" + esc(f.feeType) + ", " + peso(f.amount) + ").</p>" +
      '<ul class="check-list">' +
        "<li>" + now + (now === 1 ? " student has" : " students have") + " it in their current term now.</li>" +
        (paid ? '<li class="is-warn">' + paid + (paid === 1 ? " student already paid" : " students already paid") + " for it. Their payments stay in the records.</li>" : "") +
        "<li>Finished terms keep it in their history. You can restore it later.</li>" +
      "</ul>",
      [{ label: "Cancel", onClick: closeModal },
       { label: "Remove fee", cls: "btn-danger", onClick: function () { closeModal(); D.removeFee(id); renderAll(); toast(f.name + " was removed."); } }]);
  }

  $('[data-panel="fees"]').addEventListener("click", function (event) {
    var btn = event.target.closest("[data-fee-action]");
    if (!btn) return;
    var id = btn.getAttribute("data-fee"), act = btn.getAttribute("data-fee-action");
    if (act === "edit") editFee(id);
    else if (act === "remove") askRemoveFee(id);
    else if (act === "restore") { var g = D.restoreFee(id); renderAll(); if (g) toast(g.name + " was restored."); }
  });
  $("#fees-sem").addEventListener("change", renderFeeTable);
  $("#fees-status").addEventListener("change", renderFeeTable);

  /* ---------- Audit Trail ----------
     Every action in the system, newest first, organized by role: the Administrator, the signatories
     (Treasurer and Dean) and the Students. It is read-only: no record can be edited or deleted here,
     and "Clear all records" keeps it. Filters: category, words, and a date range. */
  var AUDIT_ROLES = [
    { key: "all", label: "All roles" },
    { key: "Administrator", label: "Administrator" },
    { key: "Treasurer", label: "Treasurer" },
    { key: "Dean", label: "Dean" },
    { key: "Student", label: "Students" }
  ];
  var AUDIT_TYPE = { security: "Sign-in and security", account: "Accounts", payment: "Payments", receipt: "Official receipts",
    request: "Clearance requests", certificate: "Clearance signing and release", rejection: "Returned and rejected",
    enrollment: "Enrollment", settings: "Settings and fees", approval: "Approvals" };

  // The role of a record, from who did it
  function auditRole(log) {
    var d = String(log.dept || "");
    if (/treasurer/i.test(d)) return "Treasurer";
    if (/dean/i.test(d)) return "Dean";
    if (/student/i.test(d)) return "Student";
    return "Administrator";
  }

  function auditDay(iso) {
    var d = new Date(iso);
    return d.getFullYear() + "-" + ("0" + (d.getMonth() + 1)).slice(-2) + "-" + ("0" + d.getDate()).slice(-2);
  }

  // The records that match the filters (role tab included unless noRole)
  function auditRows(noRole) {
    var q = $("#audit-search").value.trim().toLowerCase();
    var type = $("#audit-type").value;
    var from = $("#audit-from").value, to = $("#audit-to").value;
    return S().logs.filter(function (l) {
      if (!noRole && ui.auditTab !== "all" && auditRole(l) !== ui.auditTab) return false;
      if (type && l.type !== type && !(type === "rejection" && l.type === "approval" && /reject|return/i.test(l.action))) return false;
      var day = auditDay(l.time);
      if (from && day < from) return false;
      if (to && day > to) return false;
      if (q) {
        var stu = l.studentId ? D.student(l.studentId) : null;
        var hay = [l.actor, l.action, l.detail, auditRole(l), stu ? stu.name + " " + stu.number : ""].join(" ").toLowerCase();
        if (hay.indexOf(q) === -1) return false;
      }
      return true;
    }).sort(auditSorter());
  }

  // The order chosen in "Sort by". Every order ends with the newest first, so records stay in time order
  // inside each role, person, category or student.
  var ROLE_ORDER = { Administrator: 1, Treasurer: 2, Dean: 3, Student: 4 };
  var SORT_NOTE = { newest: "newest first", oldest: "oldest first", role: "by role, newest first in each role",
    person: "by who did it (A to Z), newest first for each person", category: "by category (A to Z), newest first in each",
    student: "by student (A to Z), newest first for each student; records about no student come last" };
  function auditSorter() {
    var by = $("#audit-sort") ? $("#audit-sort").value : "newest";
    var newest = function (a, b) { return new Date(b.time) - new Date(a.time) || b.id - a.id; };
    var text = function (x, y) { return String(x || "").localeCompare(String(y || "")); };
    var stuName = function (l) { var s = l.studentId ? D.student(l.studentId) : null; return s ? s.name : ""; };
    if (by === "oldest") return function (a, b) { return -newest(a, b); };
    if (by === "role") return function (a, b) { return ROLE_ORDER[auditRole(a)] - ROLE_ORDER[auditRole(b)] || newest(a, b); };
    if (by === "person") return function (a, b) { return text(a.actor, b.actor) || newest(a, b); };
    if (by === "category") return function (a, b) { return text(AUDIT_TYPE[a.type] || a.type, AUDIT_TYPE[b.type] || b.type) || newest(a, b); };
    if (by === "student") return function (a, b) {
      var x = stuName(a), y = stuName(b);
      if (!x !== !y) return x ? -1 : 1;
      return text(x, y) || newest(a, b);
    };
    return newest;
  }

  function renderAudit() {
    if (!$("[data-panel=\"audit\"]")) return;
    var all = auditRows(true);
    // The role tabs, each with how many records match the other filters
    slot("audit-tabs").innerHTML = AUDIT_ROLES.map(function (r) {
      var n = r.key === "all" ? all.length : all.filter(function (l) { return auditRole(l) === r.key; }).length;
      var on = ui.auditTab === r.key;
      return '<button class="tab' + (on ? " is-active" : "") + '" type="button" data-tab="' + r.key + '" aria-pressed="' + on + '">' +
        esc(r.label) + ' <span class="tab-count">' + n + "</span></button>";
    }).join("");

    var rows = auditRows(false);
    var today = auditDay(new Date().toISOString());
    var weekAgo = auditDay(new Date(Date.now() - 6 * 864e5).toISOString());
    var failed = S().logs.filter(function (l) { return /^Failed/.test(l.action) && auditDay(l.time) >= weekAgo; }).length;
    slot("audit-stats").innerHTML =
      '<article class="stat"><p class="stat-label">Records shown</p><p class="stat-value">' + rows.length + '</p><p class="mini">of ' + S().logs.length + " in the Audit Trail</p></article>" +
      '<article class="stat"><p class="stat-label">Actions today</p><p class="stat-value">' + S().logs.filter(function (l) { return auditDay(l.time) === today; }).length + '</p><p class="mini">all roles</p></article>' +
      '<article class="stat"><p class="stat-label">Failed sign-ins</p><p class="stat-value">' + failed + '</p><p class="mini">in the last 7 days</p></article>';

    // The printed report is named after the role tab (Administrator, Treasurer, Dean or Students)
    var roleTab = AUDIT_ROLES.filter(function (r) { return r.key === ui.auditTab; })[0];
    slot("audit-print-role").textContent = ui.auditTab === "all" ? " Report" : " Report \u00b7 " + roleTab.label;

    var shown = rows.slice(0, ui.auditShown);
    slot("audit-count").textContent = rows.length ? "Showing " + shown.length + " of " + rows.length + (rows.length === 1 ? " record" : " records") + ", " + SORT_NOTE[$("#audit-sort").value || "newest"] + "." : "";
    slot("audit-table").innerHTML =
      '<table class="table-audit"><thead><tr><th scope="col">Date and time</th><th scope="col">Role</th><th scope="col">Done by</th>' +
      '<th scope="col">Action</th><th scope="col">Details</th><th scope="col">Student</th></tr></thead><tbody>' +
      (shown.length ? shown.map(function (l) {
        var role = auditRole(l), stu = l.studentId ? D.student(l.studentId) : null;
        return "<tr" + (/^Failed/.test(l.action) ? ' class="is-failed"' : "") + "><td>" + fmtDateTime(l.time) + '</td><td><span class="role-chip role-chip--' + role.toLowerCase() + '">' + esc(role) + "</span></td>" +
          "<td>" + esc(l.actor || "\u2014") + "</td><td><strong>" + esc(l.action) + '</strong><span class="sub">' + esc(AUDIT_TYPE[l.type] || l.type || "") + "</span></td>" +
          "<td>" + esc(l.detail || "") + "</td><td>" + (stu ? esc(stu.name) + '<span class="sub">' + esc(stu.number) + "</span>" : "\u2014") + "</td></tr>";
      }).join("") : '<tr><td colspan="6" class="empty">No records match these filters.</td></tr>') + "</tbody></table>";
    slot("audit-more").innerHTML = rows.length > shown.length
      ? '<button class="btn btn-ghost btn-sm" type="button" data-action="audit-more">Show 100 more</button>' : "";
  }

  function auditCsv() {
    var rows = auditRows(false);
    var cell = function (v) { return '"' + String(v == null ? "" : v).replace(/"/g, '""') + '"'; };
    var lines = [["Date and time", "Role", "Done by", "Action", "Category", "Details", "Student", "Student ID number"].map(cell).join(",")];
    rows.forEach(function (l) {
      var stu = l.studentId ? D.student(l.studentId) : null;
      lines.push([fmtDateTime(l.time), auditRole(l), l.actor, l.action, AUDIT_TYPE[l.type] || l.type, l.detail, stu ? stu.name : "", stu ? stu.number : ""].map(cell).join(","));
    });
    var blob = new Blob(["\ufeff" + lines.join("\r\n")], { type: "text/csv;charset=utf-8" });
    var a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "audit-trail-" + auditDay(new Date().toISOString()) + ".csv";
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
    toast("The Audit Trail was downloaded (" + rows.length + " records).");
  }

  function auditPrint() {
    // Print every record that matches the filters, not only the first 100 on screen
    var before = ui.auditShown;
    ui.auditShown = 1e9;
    renderAudit();
    setTimeout(function () { ui.auditShown = before; renderAudit(); }, 800);
    body.classList.add("print-audit");
    window.print();
    setTimeout(function () { body.classList.remove("print-audit"); }, 500);
  }

  ["#audit-search", "#audit-sort", "#audit-type", "#audit-from", "#audit-to"].forEach(function (sel) {
    var el = $(sel);
    if (el) el.addEventListener(sel === "#audit-search" ? "input" : "change", function () { ui.auditShown = 100; renderAudit(); });
  });

  /* ---------- Render everything ---------- */

  function renderAll() {
    renderChrome();
    renderDashboard();
    renderStudents();
    renderClearance();
    renderPayments();
    renderFees();
    renderSettings();
    renderAudit();
  }

  /* ---------- Menu show / hide and section switching ---------- */

  var toggle = $("[data-sidebar-toggle]");
  var scrim = $("[data-nav-scrim]");
  var phone = window.matchMedia("(max-width: 900px)");
  var current = "dashboard";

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

  function showSection(name) {
    current = name;
    if (name === "payments" && ui.paymentsView !== "main") { ui.paymentsView = "main"; ui.editingId = null; renderPayments(); }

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
    if (goBtn) { showSection(goBtn.getAttribute("data-go")); return; }

    var tabBtn = event.target.closest(".tab");
    if (tabBtn) {
      var group = tabBtn.closest("[data-tabs]");
      var name = group.getAttribute("data-tabs");
      ui[name + "Tab"] = tabBtn.getAttribute("data-tab");
      $$(".tab", group).forEach(function (t) {
        var on = t === tabBtn;
        t.classList.toggle("is-active", on);
        t.setAttribute("aria-pressed", String(on));
      });
      if (name === "clearance") renderClearance();
      else if (name === "audit") { ui.auditShown = 100; renderAudit(); }
      else renderPayments();
      return;
    }

    var el = event.target.closest("[data-action]");
    if (!el) return;
    var action = el.getAttribute("data-action");
    var id = parseInt(el.getAttribute("data-id"), 10);
    if (action === "audit-more") { ui.auditShown += 100; renderAudit(); return; }
    if (action === "audit-csv") { auditCsv(); return; }
    if (action === "audit-print") { auditPrint(); return; }
    if (action === "audit-clear") {
      $("#audit-search").value = ""; $("#audit-type").value = ""; $("#audit-sort").value = "newest"; $("#audit-from").value = ""; $("#audit-to").value = "";
      ui.auditTab = "all"; ui.auditShown = 100; renderAudit(); return;
    }
    var reqId = parseInt(el.getAttribute("data-req"), 10);
    var dept = el.getAttribute("data-dept");

    if (action === "close-modal") closeModal();

    else if (action === "view-student") viewStudent(id, reqId || null);

    else if (action === "manage-student") manageStudent(id);

    else if (action === "enroll-open") {
      var esem = parseInt($("#enroll-sem").value, 10);
      // Opening the other semester ends the semester now: ask first, in case it was a mistake
      if (esem !== D.schoolSem() && !D.canStartSem(esem).ok) { toast("The " + D.SEM_LABEL[esem] + " is locked until the " + D.SEM_LABEL[D.schoolSem()] + " clearance requests open."); return; }
      askEnrollDates(esem);
    }

    else if (action === "show-unfinished") {
      $("#students-status").value = "unfinished";
      $("#students-search").value = "";
      $("#students-year").value = "";
      renderStudents();
      slot("students-table").scrollIntoView({ behavior: "smooth", block: "start" });
    }
    else if (action === "enroll-close") {
      D.setEnrollment(false, D.enrollment().sem);
      renderAll();
      toast("Enrollment is closed now.");
    }

    else if (action === "release-clearance") askRelease(reqId);

    else if (action === "photo-remove") {
      D.savePhoto(null);
      renderAll();
      toast("Your photo was removed.");
    }

    else if (action === "view-receipt") viewReceipt(id);


    else if (action === "back-to-payments") showPaymentsView("main");

    else if (action === "prepare-receipt") openEditor(id);

    else if (action === "review-receipt") reviewReceipt(id);

    else if (action === "view-official") viewOfficial(id);

    else if (action === "cancel-editor") showPaymentsView("main");

    else if (action === "add-item") {
      var items = readItems();
      items.push({ desc: "", amount: "" });
      renderItems(items);
      updatePreview();
      $$("[data-item-desc]").pop().focus();
    }

    else if (action === "remove-item") {
      var kept = readItems();
      kept.splice(parseInt(el.getAttribute("data-index"), 10), 1);
      renderItems(kept);
      updatePreview();
    }

    else if (action === "save-draft") {
      D.saveReceiptDraft(ui.editingId, readEditor());
      renderPayments();
      toast("Draft saved. Continue it later from the payment's Details.");
    }

    else if (action === "send-receipt") sendReceipt();

    // Confirm = the final confirmation, after the Treasurer's: check the receipt, then confirm and send it
    else if (action === "verify-payment") {
      var vrec = D.receiptOfPayment(id);
      if (vrec && vrec.status !== "issued" && D.paymentStage(D.payment(id)) === "admin") reviewReceipt(vrec.id);
    }

    else if (action === "reject-payment") {
      askReason("Reject receipt", "Explain why this receipt cannot be accepted.", "Reject receipt", function (reason) {
        D.decidePayment(id, "rejected", reason);
        toast("Receipt rejected.");
        renderAll();
      });
    }

    // Clear all records (cannot be undone). Kept: the administrator, Treasurer and Dean accounts, and the fees.
    else if (action === "start-real-data") {
      var c = S();
      openModal("Clear all records?",
        '<ul class="check-list">' +
          '<li class="is-warn"><strong>Removed:</strong> all ' + c.students.length + " students, " + c.payments.length + " payments, " +
            c.officialReceipts.length + " receipts, " + c.requests.length + " clearance requests, the history and all notifications.</li>" +
          "<li><strong>Kept:</strong> your administrator account, the Treasurer and Dean accounts (with the Dean's signature), and the active fees in Fee Management.</li>" +
          "<li>The request dates and enrollment start empty. Students register again on the main page.</li>" +
        "</ul>" +
        '<p class="modal-line">This cannot be undone. Type <strong>CLEAR</strong> to continue.</p>' +
        '<div class="field"><label for="clear-confirm">Type CLEAR</label><input class="control" id="clear-confirm" type="text" autocomplete="off">' +
        '<p class="field-error" id="clear-confirm-error" aria-live="polite"></p></div>',
        [
          { label: "Cancel", onClick: closeModal },
          { label: "Clear all records", cls: "btn-danger", onClick: function () {
            if ($("#clear-confirm").value.trim() !== "CLEAR") { setErr("clear-confirm", "Type CLEAR (in capital letters) to continue."); return; }
            closeModal();
            D.startRealData();
            renderAll();
            showSection("dashboard");
            toast("All records were cleared. Accounts and fees were kept.");
          } }
        ]);
    }
  });

  /* ---------- Search and filter inputs ---------- */

  $("#students-search").addEventListener("input", renderStudents);
  $("#students-year").addEventListener("change", renderStudents);
  $("#students-status").addEventListener("change", renderStudents);
  $("#enroll-sem").addEventListener("change", renderEnrollment);
  $("#clearance-search").addEventListener("input", renderClearance);
  $("#clearance-sem").addEventListener("change", renderClearance);
  $("#clearance-year").addEventListener("change", renderClearance);

  // The administrator saves the clearance request dates
  $("#req-dates-form").addEventListener("submit", function (event) {
    event.preventDefault();
    var now = D.schoolSem();
    D.saveRequestDate(now, $("#req-date-" + now).value);
    renderAll();   // the date also unlocks or locks the next semester in Student Records
    toast("The " + D.SEM_LABEL[now] + " clearance request date was saved.");
  });
  $("#payments-year").addEventListener("change", renderPayments);
  $("#payments-sem").addEventListener("change", renderPayments);

  // Receipt editor: refresh the preview while typing
  slot("receipt-editor").addEventListener("input", updatePreview);


  slot("receipt-editor").addEventListener("change", updatePreview);

  /* ---------- Live updates ---------- */
  // When another portal (or another computer) saves a change in the database,
  // this page reloads the data and redraws itself, so there is no need to press Refresh.

  function liveRefresh() {
    D.load();
    renderAll();
  }

  window.addEventListener("storage", function (event) {
    if (event.key === D.KEY) liveRefresh();
  });

  // Logout: ends the administrator session, then opens the private sign-in page
  $("[data-admin-logout]").addEventListener("click", function (event) {
    event.preventDefault();
    D.adminSignOut();
    window.location.replace("admin-login.html");
  });

  // Also catch up when you come back to this tab
  document.addEventListener("visibilitychange", function () {
    if (!document.hidden) liveRefresh();
  });

  /* ---------- Forms ---------- */

  // Settings tabs
  $$("[data-settings-tab]").forEach(function (tab) {
    tab.addEventListener("click", function () { showSettingsTab(tab.getAttribute("data-settings-tab")); });
  });

  // Change photo: the picture is made small (160 x 160) in the browser before it is saved
  $("#photo-file").addEventListener("change", function () {
    var file = this.files && this.files[0];
    this.value = "";
    setErr("photo-file", "");
    if (!file) return;
    if (!/^image\//.test(file.type)) { setErr("photo-file", "Choose a picture file (JPG or PNG)."); return; }
    if (file.size > 10 * 1024 * 1024) { setErr("photo-file", "The picture is too large. Use one smaller than 10 MB."); return; }
    var reader = new FileReader();
    reader.onload = function () {
      var img = new Image();
      img.onload = function () {
        var size = 160, side = Math.min(img.width, img.height);
        var canvas = document.createElement("canvas");
        canvas.width = size; canvas.height = size;
        canvas.getContext("2d").drawImage(img, (img.width - side) / 2, (img.height - side) / 2, side, side, 0, 0, size, size);
        D.savePhoto(canvas.toDataURL("image/jpeg", 0.85));
        renderAll();
        toast("Your photo was changed.");
      };
      img.onerror = function () { setErr("photo-file", "This picture could not be opened. Try another photo."); };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });

  // Profile: a changed institutional email asks for the current password first
  $("#profile-form").addEventListener("submit", function (event) {
    event.preventDefault();
    var data = {
      name: $("#set-name").value.trim(),
      email: $("#set-email").value.trim(),
      contact: $("#set-contact").value.trim(),
      recoveryEmail: $("#set-recovery").value.trim()
    };
    var ok = true;

    function check(id, bad, message) { setErr(id, bad ? message : ""); if (bad) ok = false; }
    check("set-name", !data.name, "Enter your full name.");
    check("set-email", !/@mabinicolleges\.edu\.ph$/i.test(data.email) || !validEmail(data.email), "Use your institutional email that ends with @mabinicolleges.edu.ph.");
    check("set-contact", data.contact && !/^(\+63|0)\s?9\d{2}\s?\d{3}\s?\d{4}$/.test(data.contact), "Enter a mobile number like +63 917 000 0000 or 09170000000.");
    check("set-recovery", data.recoveryEmail && !validEmail(data.recoveryEmail), "Enter a valid email address.");
    if (ok && data.recoveryEmail && data.recoveryEmail.toLowerCase() === data.email.toLowerCase()) {
      check("set-recovery", true, "Use a personal email that is different from your institutional email.");
    }
    if (!ok) return;

    function saveIt(message) {
      D.saveProfile(data);
      renderAll();
      toast(message);
    }

    if (data.email.toLowerCase() === me().email.toLowerCase()) { saveIt("Profile saved."); return; }

    openModal("Confirm your email change",
      "<p>Enter your current password to change your institutional email to <strong>" + esc(data.email) + "</strong>.</p>" +
      '<div class="field"><label for="email-pw">Current password</label><input class="control" id="email-pw" type="password" autocomplete="current-password" aria-describedby="email-pw-error"><p class="field-error" id="email-pw-error" aria-live="polite"></p></div>',
      [
        { label: "Cancel", onClick: closeModal },
        { label: "Change email", cls: "btn-gold", onClick: function () {
          if (!$("#email-pw").value) { setErr("email-pw", "Enter your current password."); return; }
          if ($("#email-pw").value !== me().password) { setErr("email-pw", "Your current password is not correct."); return; }
          closeModal();
          saveIt("Profile saved. Your institutional email was changed.");
        } }
      ]);
    $("#email-pw").focus();
  });

  // Notifications & preferences
  $("#prefs-form").addEventListener("submit", function (event) {
    event.preventDefault();
    D.savePreferences({
      emailNewRequest: $("#pref-request").checked,
      emailReceipt: $("#pref-receipt").checked,
      emailNewDevice: $("#pref-device").checked,
      autoLogout: $("#pref-logout").value,
      theme: $("#pref-theme").value
    });
    startIdleTimer();
    renderAll();
    toast("Your preferences were saved.");
  });

  // Security: password strength and rules, updated while typing
  function passwordRules(next, current_) {
    return {
      length: next.length >= 8,
      "case": /[a-z]/.test(next) && /[A-Z]/.test(next),
      number: /[\d\W_]/.test(next),
      different: next.length > 0 && next !== current_
    };
  }

  function updatePasswordMeter() {
    var next = $("#pw-new").value;
    var rules = passwordRules(next, $("#pw-current").value);
    var met = Object.keys(rules).filter(function (k) { return rules[k]; }).length;
    var level = next ? Math.max(1, met) : 0;
    $(".pw-meter").setAttribute("data-level", String(level));
    slot("pw-strength").textContent = !next ? "" : ["", "Weak", "Fair", "Good", "Strong"][level];
    $$("[data-rule]").forEach(function (li) { li.classList.toggle("is-met", !!rules[li.getAttribute("data-rule")]); });
  }
  $("#pw-new").addEventListener("input", updatePasswordMeter);
  $("#pw-current").addEventListener("input", updatePasswordMeter);

  $("#password-form").addEventListener("submit", function (event) {
    event.preventDefault();
    var current_ = $("#pw-current").value;
    var next = $("#pw-new").value;
    var again = $("#pw-confirm").value;
    var rules = passwordRules(next, current_);
    var ok = true;

    function check(id, bad, message) { setErr(id, bad ? message : ""); if (bad) ok = false; }
    check("pw-current", !current_, "Enter your current password.");
    check("pw-new", !(rules.length && rules["case"] && rules.number && rules.different), "Your new password must meet all the rules above.");
    check("pw-confirm", !again || next !== again, "The passwords do not match.");

    slot("pw-notice").hidden = true;
    if (!ok) return;
    if (!D.changePassword(current_, next)) { setErr("pw-current", "Your current password is not correct."); $("#pw-current").focus(); return; }
    slot("pw-notice").hidden = false;
    event.target.reset();
    updatePasswordMeter();
    renderAll();
    toast("Your password was changed.");
  });

  // Auto-logout when idle (Settings > Notifications & preferences). Any mouse, key or touch
  // activity in this tab starts the count again. When the time is up, the portal logs out.
  var idleTimer = null;
  function startIdleTimer() {
    clearTimeout(idleTimer);
    var minutes = parseInt(me().prefs.autoLogout, 10);
    if (!minutes) return;
    idleTimer = setTimeout(function () { D.adminSignOut(); window.location.replace("admin-login.html"); }, minutes * 60000);
  }
  ["mousemove", "keydown", "click", "scroll", "touchstart"].forEach(function (type) {
    document.addEventListener(type, startIdleTimer, { passive: true });
  });

  /* ---------- Start ---------- */

  renderAll();
  startIdleTimer();
})();