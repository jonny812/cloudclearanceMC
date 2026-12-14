/* ==========================================================
   CloudClearance MC - Dean portal (College of Computer Studies)
   ----------------------------------------------------------
   The Dean reviews each clearance request, places the saved
   signature on the clearance (it can be dragged anywhere on the
   paper) and signs it, or returns the request with a reason.
   The administrator then releases the signed clearance to the
   student. Panels: Dashboard, Clearance, Settings, Logout.
   ========================================================== */

(function () {
  "use strict";

  var D = SP.D, $ = SP.$, slot = SP.slot, esc = SP.esc, peso = SP.peso, badge = SP.badge;
  var tab = "pending";
  var ui = { view: "main", reqId: null, doc: null };

  var STATUS_LABEL = { pending: "Waiting", signed: "Signed", confirmed: "Released", returned: "Returned" };

  function requestRows() {
    return D.get().requests.filter(function (r) { return r.term != null; }).map(function (r) {
      return { req: r, stu: D.student(r.studentId) };
    });
  }

  function reqById(id) { return D.get().requests.filter(function (r) { return r.id === id; })[0]; }

  function paymentsTableHtml(list) {
    if (!list.length) return SP.empty("No confirmed payments.");
    var total = list.reduce(function (t, p) { return t + p.amount; }, 0);
    return '<div class="table-wrap"><table class="or-table"><thead><tr><th>Reference no.</th><th>Method</th><th>Purpose</th><th>Date paid</th><th class="or-amt">Amount</th></tr></thead><tbody>' +
      list.map(function (p) {
        return "<tr><td>" + esc(p.receiptNo) + "</td><td>" + esc(p.method || "—") + "</td><td>" + esc(p.purpose) + SP.itemsSub(p) + "</td><td>" + SP.fmtDate(p.date) +
          '</td><td class="or-amt">' + peso(p.amount) + "</td></tr>";
      }).join("") + '</tbody><tfoot><tr><th colspan="4">TOTAL PAID</th><th class="or-amt">' + peso(total) + "</th></tr></tfoot></table></div>";
  }

  function tableHtml(list, emptyText) {
    return '<table class="table-dean"><thead><tr><th scope="col">Student</th><th scope="col">Term</th><th scope="col">Purpose</th>' +
      '<th scope="col">Requested</th><th scope="col">Payments</th><th scope="col">Status</th><th scope="col">Action</th></tr></thead><tbody>' +
      (list.length ? list.map(function (r) {
        var paid = D.confirmedPaymentsOf(r.stu.id, r.req.term);
        var action = r.req.status === "pending"
          ? '<button class="btn btn-gold btn-sm" type="button" data-act="review" data-id="' + r.req.id + '">Review and sign</button>'
          : r.req.status === "returned" ? '<span class="mini">' + esc(r.req.note) + "</span>"
          : '<button class="btn btn-ghost btn-sm" type="button" data-act="view" data-id="' + r.req.id + '">View</button>';
        var when = r.req.status === "signed" ? '<span class="sub">Signed ' + SP.fmtDate(r.req.signed) + "</span>"
          : r.req.status === "confirmed" ? '<span class="sub">Released ' + SP.fmtDate(r.req.decided) + "</span>" : "";
        return "<tr><td>" + esc(r.stu.name) + '<span class="sub">' + esc(r.stu.number) + "</span></td><td>" + esc(D.termLabel(r.req.term)) + "</td><td>" + esc(r.req.purpose) +
          "</td><td>" + SP.fmtDate(r.req.date) + "</td><td>" + peso(paid.reduce(function (t, p) { return t + p.amount; }, 0)) +
          '<span class="sub">' + paid.length + (paid.length === 1 ? " payment" : " payments") + "</span></td><td>" + badge(STATUS_LABEL[r.req.status] || r.req.status) + when +
          "</td><td>" + action + "</td></tr>";
      }).join("") : SP.empty(emptyText, 7)) + "</tbody></table>";
  }

  function renderDashboard() {
    var all = requestRows();
    function count(s) { return all.filter(function (r) { return r.req.status === s; }).length; }
    slot("dash-sub").textContent = "Welcome back, " + SP.me().name + ". You review and sign the students' clearance requests.";
    $('[data-stat="waiting"]').textContent = count("pending");
    $('[data-stat="signed"]').textContent = count("signed");
    $('[data-stat="released"]').textContent = count("confirmed");
    $('[data-stat="returned"]').textContent = count("returned");
    var alertBox = slot("sig-alert");
    alertBox.hidden = !!SP.me().signature;
    alertBox.innerHTML = '<p><strong>Add your signature first.</strong> A clearance cannot be signed without it. Upload a photo of your signature in Settings.</p>' +
      '<button class="btn btn-gold btn-sm" type="button" data-go="settings">Go to Settings</button>';
    var waiting = all.filter(function (r) { return r.req.status === "pending"; }).sort(function (a, b) { return new Date(a.req.date) - new Date(b.req.date); });
    slot("dash-table").innerHTML = tableHtml(waiting.slice(0, 6), "No clearance requests are waiting for your signature.");
  }

  // Semester filter (same rule as the administrator and the Treasurer): it starts on the semester now; while the
  // school is in the 1st sem the 2nd sem is locked, and "Late" shows requests waiting for the Dean from students
  // who are still in the 2nd sem, so they are never hidden.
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

  function renderClearance() {
    var q = $("#cl-search").value.trim().toLowerCase();
    var year = $("#clf-year").value;
    var all = requestRows();
    var semVal = fillSemSelect($("#clf-sem"), all.filter(function (r) { return D.termSem(r.req.term) === 2 && r.req.status === "pending"; }).length);
    var list = all.filter(function (r) {
      var semOk = semVal === "all" || (semVal === "late" ? D.termSem(r.req.term) === 2 && r.req.status === "pending" : D.termSem(r.req.term) === parseInt(semVal, 10));
      return semOk && (!year || D.termYearLabel(r.req.term) === year) &&
        (tab === "all" || r.req.status === tab) && (!q || (r.stu.name + " " + r.stu.number).toLowerCase().indexOf(q) > -1);
    }).sort(function (a, b) { return tab === "pending" ? new Date(a.req.date) - new Date(b.req.date) : new Date(b.req.date) - new Date(a.req.date); });
    // Requests in this tab that the Semester filter hides (for example after the semester changed)
    var hidden = semVal === "all" ? 0 : all.filter(function (r) {
      return (tab === "all" || r.req.status === tab) && (!year || D.termYearLabel(r.req.term) === year) &&
        (!q || (r.stu.name + " " + r.stu.number).toLowerCase().indexOf(q) > -1);
    }).length - list.length;
    slot("clearance-table").innerHTML = (hidden > 0 ? '<p class="filter-hint">' + hidden + " request" + (hidden === 1 ? " is" : "s are") +
        ' in another semester and not shown here. <button class="link-btn" type="button" data-show-all-sem>Show all semesters</button></p>' : "") +
      tableHtml(list, tab === "pending" ? "No clearance requests are waiting for your signature." : "No clearance requests to show.");
    var showAll = slot("clearance-table").querySelector("[data-show-all-sem]");
    if (showAll) showAll.addEventListener("click", function () { $("#clf-sem").value = "all"; renderClearance(); });
  }

  /* ---------- Review, then edit and sign ---------- */

  function review(reqId) {
    var req = reqById(reqId);
    var stu = D.student(req.studentId);
    var paid = D.confirmedPaymentsOf(stu.id, req.term);
    var ready = D.clearanceReadiness(stu.id, req.term);
    SP.openModal("Review clearance request",
      '<p class="editor-label">Student information</p><dl class="details">' +
        "<div><dt>Full name</dt><dd>" + esc(stu.name) + "</dd></div>" +
        "<div><dt>Student ID number</dt><dd>" + esc(stu.number) + "</dd></div>" +
        "<div><dt>Department</dt><dd>BSCS (College of Computer Studies)</dd></div>" +
        "<div><dt>Term</dt><dd>" + esc(D.termLabel(req.term)) + "</dd></div>" +
        "<div><dt>Purpose</dt><dd>" + esc(req.purpose) + "</dd></div>" +
        "<div><dt>Requested on</dt><dd>" + SP.fmtDateTime(req.date) + "</dd></div>" +
      "</dl>" +
      '<p class="editor-label">Payments confirmed for this term</p>' + paymentsTableHtml(paid) +
      (ready.ok ? "" : '<p class="notice">' + ready.reasons.map(esc).join(" ") + "</p>"),
      [
        { label: "Cancel", onClick: SP.closeModal },
        { label: "Return to student", cls: "btn-danger-ghost", onClick: function () {
          SP.closeModal();
          SP.askReason("Return clearance request", "Tell " + esc(stu.name) + " what must be settled before the clearance can be signed.", "Return request", function (reason) {
            D.returnClearance(reqId, reason, { name: SP.me().name, dept: "Dean" });
            SP.renderAll();
            SP.toast("The clearance request of " + stu.name + " was returned.");
          });
        } },
        { label: "Edit and sign", cls: "btn-gold", onClick: function () { SP.closeModal(); openEditor(reqId); } }
      ]);
  }

  function showView(view) {
    ui.view = view;
    slot("clearance-main").hidden = view !== "main";
    slot("clearance-editor").hidden = view !== "editor";
    if (view === "main") { ui.reqId = null; ui.doc = null; slot("clearance-editor").innerHTML = ""; }
    window.scrollTo(0, 0);
  }

  // A new signature, placed in the middle of the signature line
  function newSignature() { return { src: SP.me().signature, dx: 0, dy: 40, size: 100 }; }

  function openEditor(reqId) {
    var req = reqById(reqId);
    var stu = D.student(req.studentId);
    ui.reqId = reqId;
    ui.doc = D.clearanceDraft(reqId);
    ui.doc.dean = { name: SP.me().name, title: "Dean, College of Computer Studies" };
    // Your saved signature appears by itself; hold and drag it to place it
    if (!ui.doc.signature && SP.me().signature) ui.doc.signature = newSignature();
    var doc = ui.doc;

    slot("clearance-editor").innerHTML =
      '<div class="panel-bar"><button class="btn btn-ghost" type="button" data-act="back">&larr; Back to clearance requests</button></div>' +
      '<div class="editor-grid">' +
        '<section class="card"><div class="card-head"><h2>Edit and sign</h2><span class="mini">' + esc(stu.name) + " · " + esc(D.termLabel(req.term)) + "</span></div>" +
          '<form id="clearance-edit" novalidate>' +
            '<p class="editor-label">Clearance details</p>' +
            '<div class="field"><label for="cl-year">Academic year</label><input class="control" id="cl-year" type="text" value="' + esc(doc.schoolYear) + '" aria-describedby="cl-year-error"><p class="field-error" id="cl-year-error" aria-live="polite"></p></div>' +
            '<p class="editor-label">Clearance text</p>' +
            '<div data-slot="cl-text"></div>' +
            '<p class="editor-label">Your signature</p>' +
            '<div data-slot="cl-sign"></div>' +
            '<p class="field-error" id="cl-sig-error" aria-live="polite"></p>' +
            '<div class="btn-row editor-actions">' +
              '<button class="btn btn-ghost" type="button" data-act="save-draft">Save draft</button>' +
              '<button class="btn btn-gold" type="button" data-act="sign" data-slot="cl-confirm">Sign clearance</button>' +
            "</div>" +
          "</form>" +
        "</section>" +
        '<section class="card editor-preview"><div class="card-head"><h2>Preview</h2><span class="mini">What the student will receive</span></div><div data-slot="cl-preview"></div></section>' +
      "</div>";
    showView("editor");
    renderText(false);
    renderSign();
    updatePreview();
  }

  /* ---------- The wording of the clearance ----------
     The text stays as it is. Only "Edit the clearance text" opens it for changes, and the preview
     follows every word. "Edit text" holds the whole wording after the student's name, program and year;
     a blank line starts a new paragraph. The wording is saved with Save draft or Sign clearance, and
     the next clearances start with the wording of the last signed one. */
  function joinedText(tx) {
    return [tx.body1, tx.body2].filter(function (s) { return s && s.trim(); }).join("\n\n");
  }

  function renderText(editing) {
    var tx = ui.doc.text || D.clearanceTextDefault();
    ui.doc.text = tx;
    ui.textEditing = editing;
    var std = D.CLEARANCE_TEXT;
    var changed = tx.lead !== std.lead || joinedText(tx) !== joinedText(std);
    slot("cl-text").innerHTML = editing
      ? '<div class="field"><label for="cl-tx-lead">Opening line</label><input class="control" id="cl-tx-lead" type="text" value="' + esc(tx.lead) + '"></div>' +
        '<div class="field"><label for="cl-tx-body1">Edit text</label><textarea class="control" id="cl-tx-body1" rows="7" aria-describedby="cl-tx-body1-error">' + esc(joinedText(tx)) + "</textarea>" +
          '<p class="field-error" id="cl-tx-body1-error" aria-live="polite"></p></div>'
      : '<p class="mini">' + (changed ? "Your own wording is used on this clearance." : "The standard wording is used on this clearance.") + " You can see it in the preview.</p>" +
        '<div class="btn-row"><button class="btn btn-ghost btn-sm" type="button" data-act="text-edit">Edit the clearance text</button></div>';
  }

  // Reads the wording from the open fields (when the text is being edited)
  function readText() {
    if (!ui.textEditing || !$("#cl-tx-body1")) return;
    var body = $("#cl-tx-body1").value.trim();
    // An empty text is not kept (the clearance keeps its last wording until something is written)
    if (!body) return;
    ui.doc.text = { lead: $("#cl-tx-lead").value.trim(), body1: body, body2: "" };
  }

  // After signing: the next clearances start with this wording (when the Dean changed it)
  function keepTextForNext(tx) {
    var now = D.clearanceTextDefault();
    if (tx && (tx.lead !== now.lead || joinedText(tx) !== joinedText(now))) D.saveClearanceText(tx);
  }

  // The signature field: empty (click to add) or placed (size, remove)
  function renderSign() {
    var sig = ui.doc.signature;
    slot("cl-sign").innerHTML = sig
      ? '<div class="sig-field is-signed"><span class="sig-field-img"><img src="' + sig.src + '" alt="Your signature"></span>' +
          '<span class="sig-field-text"><strong>Signed by ' + esc(SP.me().name) + "</strong>Hold and drag the signature on the preview to place it anywhere on the clearance.</span></div>" +
        '<div class="field"><label for="cl-sig-size">Signature size</label><input id="cl-sig-size" type="range" min="60" max="160" step="5" value="' + sig.size + '"></div>' +
        '<button class="btn btn-danger-ghost btn-sm" type="button" data-act="sig-remove-placed">Remove signature</button>'
      : '<button class="sig-field" type="button" data-act="sig-place">' +
          '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>' +
          '<span class="sig-field-text"><strong>Click to add your signature</strong>' + (SP.me().signature ? "Your saved signature from Settings is placed on the clearance." : "You have no saved signature yet. Upload it in Settings first.") + "</span></button>";
    slot("cl-confirm").disabled = !sig;
  }

  function readForm() {
    var d = ui.doc;
    // The date signed, the purpose and the semester are kept with the record (not shown on the paper)
    var t = new Date();
    d.date = t.getFullYear() + "-" + ("0" + (t.getMonth() + 1)).slice(-2) + "-" + ("0" + t.getDate()).slice(-2);
    d.schoolYear = $("#cl-year").value.trim();
    readText();
    d.dean = { name: SP.me().name, title: "College Dean" };
    return d;
  }

  function updatePreview() {
    if (ui.view !== "editor") return;
    slot("cl-preview").innerHTML = D.clearanceHtml(reqById(ui.reqId), readForm(), { editable: true });
    var img = $("[data-sig-img]", slot("cl-preview"));
    if (img) makeDraggable(img);
  }

  // Click and hold the signature to move it anywhere on the clearance; arrow keys move it too.
  // The position is saved in pixels from the middle top of the signature area.
  function makeDraggable(img) {
    var area = img.closest("[data-sig-area]");
    var paper = img.closest(".cl-doc");
    img.classList.add("is-draggable");
    img.setAttribute("tabindex", "0");
    img.setAttribute("title", "Hold and drag to move the signature");
    var sig = ui.doc.signature;
    var start = null;
    function place(dx, dy) {
      var a = area.getBoundingClientRect(), d = paper.getBoundingClientRect();
      var hw = img.offsetWidth / 2, hh = img.offsetHeight / 2, cx = a.left + a.width / 2;
      dx = Math.max(d.left + hw - cx, Math.min(d.right - hw - cx, dx));
      dy = Math.max(d.top + hh - a.top, Math.min(d.bottom - hh - a.top, dy));
      sig.dx = Math.round(dx);
      sig.dy = Math.round(dy);
      img.style.left = "calc(50% + " + sig.dx + "px)";
      img.style.top = sig.dy + "px";
    }
    img.addEventListener("pointerdown", function (event) {
      event.preventDefault();
      img.setPointerCapture(event.pointerId);
      img.classList.add("is-dragging");
      start = { px: event.clientX, py: event.clientY, dx: sig.dx, dy: sig.dy };
    });
    img.addEventListener("pointermove", function (event) {
      if (start) place(start.dx + event.clientX - start.px, start.dy + event.clientY - start.py);
    });
    function stop() { start = null; img.classList.remove("is-dragging"); }
    img.addEventListener("pointerup", stop);
    img.addEventListener("pointercancel", stop);
    img.addEventListener("keydown", function (event) {
      var step = { ArrowLeft: [-6, 0], ArrowRight: [6, 0], ArrowUp: [0, -6], ArrowDown: [0, 6] }[event.key];
      if (!step) return;
      event.preventDefault();
      place(sig.dx + step[0], sig.dy + step[1]);
    });
  }

  function placeSignature() {
    if (!SP.me().signature) {
      $("#cl-sig-error").innerHTML = 'You have not saved your signature yet. <button class="link-btn" type="button" data-go="settings">Upload it in Settings</button>, then come back.';
      return;
    }
    $("#cl-sig-error").textContent = "";
    ui.doc.signature = newSignature();
    renderSign();
    updatePreview();
  }

  function checkForm() {
    var ok = SP.setErr("cl-year", /^\d{4}\s*[–-]\s*\d{4}$/.test($("#cl-year").value.trim()) ? "" : "Enter the academic year, for example 2026–2027.");
    if (!ui.doc.signature) { $("#cl-sig-error").textContent = "Add your signature before signing the clearance."; ok = false; }
    return ok;
  }

  function askSign() {
    if (!checkForm()) { SP.toast("Please complete the clearance first."); return; }
    var doc = readForm();
    var req = reqById(ui.reqId);
    var stu = D.student(req.studentId);
    var paid = D.confirmedPaymentsOf(stu.id, req.term);
    SP.openModal("Sign this clearance?",
      "<p>Are you sure all of this information is correct?</p>" +
      '<ul class="check-list">' +
        "<li>The student is <strong>" + esc(stu.name) + "</strong> (" + esc(stu.number) + "), BSCS, " + esc(D.termLabel(req.term)) + ".</li>" +
        "<li>The purpose is <strong>" + esc(doc.purpose) + "</strong>, Academic Year " + esc(doc.schoolYear) + ".</li>" +
        "<li><strong>" + paid.length + (paid.length === 1 ? " payment" : " payments") + "</strong> worth <strong>" + peso(paid.reduce(function (t, p) { return t + p.amount; }, 0)) + "</strong> are confirmed with official receipts.</li>" +
        "<li>The clearance is signed by <strong>" + esc(SP.me().name) + "</strong>, College Dean.</li>" +
      "</ul>" +
      '<p class="modal-line">After you sign, the administrator releases the clearance to the student. This cannot be undone.</p>',
      [
        { label: "No, keep editing", onClick: SP.closeModal },
        { label: "Yes, sign it", cls: "btn-gold", onClick: function () {
          SP.closeModal();
          var done = D.deanSign(ui.reqId, doc);
          if (done) keepTextForNext(doc.text);
          if (!done) { SP.toast("The clearance could not be signed. Check your signature and try again."); return; }
          showView("main");
          SP.renderAll();
          SP.toast("The clearance of " + stu.name + " was signed. The administrator will release it to the student.");
        } }
      ]);
  }

  function viewSigned(reqId) {
    var req = reqById(reqId);
    var stu = D.student(req.studentId);
    SP.openModal("Clearance of " + stu.name, D.clearanceHtml(req), [
      { label: "Close", onClick: SP.closeModal },
      { label: "Print or save as PDF", cls: "btn-gold", onClick: function () { SP.body.classList.add("print-doc"); window.print(); } }
    ]);
  }

  // Leaving the editor keeps the work as a draft
  SP.setBeforeShow(function () {
    if (ui.view === "editor") {
      D.saveClearanceDraft(ui.reqId, readForm());
      showView("main");
      SP.toast("Your clearance draft was saved. Open it again with Review and sign.");
    }
  });

  /* ---------- Settings: the Dean's signature ---------- */
  // The photo of a handwritten signature is cleaned in the browser: the light paper becomes
  // transparent, only the ink stays, and the empty space around it is cut off.

  var sigPhoto = null, sigResult = null;

  function renderSignature() {
    var m = SP.me();
    slot("sig-current").innerHTML = m.signature
      ? '<div class="sig-checker"><img src="' + m.signature + '" alt="Your saved signature"></div>' +
        '<div class="btn-row"><button class="btn btn-danger-ghost btn-sm" type="button" data-act="sig-remove">Remove signature</button></div>'
      : '<p class="mini">No signature saved yet.</p>';
  }

  function processSignature() {
    if (!sigPhoto) return;
    var strength = parseInt($("#sig-strength").value, 10);
    var scale = Math.min(1, 1400 / Math.max(sigPhoto.naturalWidth, sigPhoto.naturalHeight));
    var w = Math.max(1, Math.round(sigPhoto.naturalWidth * scale)), h = Math.max(1, Math.round(sigPhoto.naturalHeight * scale));
    var cv = document.createElement("canvas");
    cv.width = w; cv.height = h;
    var cx = cv.getContext("2d");
    cx.drawImage(sigPhoto, 0, 0, w, h);
    var img = cx.getImageData(0, 0, w, h), px = img.data;
    // The paper color: the brightness that most of the photo has (90th percentile)
    var sample = [];
    for (var i = 0; i < px.length; i += 16) sample.push(0.299 * px[i] + 0.587 * px[i + 1] + 0.114 * px[i + 2]);
    sample.sort(function (a, b) { return a - b; });
    var paper = sample[Math.floor(sample.length * 0.9)] || 255;
    var cut = paper - (10 + strength * 1.2), soft = 28;
    var minX = w, minY = h, maxX = -1, maxY = -1;
    for (var y = 0; y < h; y++) {
      for (var x = 0; x < w; x++) {
        var k = (y * w + x) * 4;
        var lum = 0.299 * px[k] + 0.587 * px[k + 1] + 0.114 * px[k + 2];
        var a = Math.max(0, Math.min(1, (cut - lum) / soft));
        px[k] = Math.round(px[k] * 0.7); px[k + 1] = Math.round(px[k + 1] * 0.7); px[k + 2] = Math.round(px[k + 2] * 0.7);
        px[k + 3] = Math.round(a * 255);
        if (a > 0.25) { if (x < minX) minX = x; if (x > maxX) maxX = x; if (y < minY) minY = y; if (y > maxY) maxY = y; }
      }
    }
    cx.putImageData(img, 0, 0);
    if (maxX < 0 || (maxX - minX) < 10 || (maxY - minY) < 5) {
      sigResult = null;
      $("#sig-file-error").textContent = "No signature was found. Move the Background removal slider to the left, or take a clearer photo.";
      slot("sig-result").removeAttribute("src");
      return;
    }
    $("#sig-file-error").textContent = "";
    var pad = 10;
    minX = Math.max(0, minX - pad); minY = Math.max(0, minY - pad); maxX = Math.min(w - 1, maxX + pad); maxY = Math.min(h - 1, maxY + pad);
    var cw = maxX - minX + 1, ch = maxY - minY + 1, fit = Math.min(1, 700 / cw, 260 / ch);
    var out = document.createElement("canvas");
    out.width = Math.round(cw * fit); out.height = Math.round(ch * fit);
    out.getContext("2d").drawImage(cv, minX, minY, cw, ch, 0, 0, out.width, out.height);
    sigResult = out.toDataURL("image/png");
    slot("sig-result").src = sigResult;
  }

  function clearSignatureUpload() {
    sigPhoto = null; sigResult = null;
    $("#sig-file").value = "";
    $("#sig-file-error").textContent = "";
    slot("sig-edit").hidden = true;
  }

  $("#sig-file").addEventListener("change", function () {
    var file = this.files && this.files[0];
    if (!file) return;
    if (!/^image\//.test(file.type)) { $("#sig-file-error").textContent = "Choose a picture file (JPG or PNG)."; return; }
    if (file.size > 10 * 1024 * 1024) { $("#sig-file-error").textContent = "The picture is too large. Use one smaller than 10 MB."; return; }
    var reader = new FileReader();
    reader.onload = function () {
      var img = new Image();
      img.onload = function () { sigPhoto = img; slot("sig-edit").hidden = false; processSignature(); };
      img.onerror = function () { $("#sig-file-error").textContent = "This picture could not be opened. Try another photo."; };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
  $("#sig-strength").addEventListener("input", processSignature);

  /* ---------- Clicks and inputs ---------- */

  document.addEventListener("click", function (event) {
    var el = event.target.closest("[data-act]");
    if (!el) return;
    var act = el.getAttribute("data-act");
    var id = parseInt(el.getAttribute("data-id"), 10);
    if (act === "review") review(id);
    else if (act === "view") viewSigned(id);
    else if (act === "back") { D.saveClearanceDraft(ui.reqId, readForm()); showView("main"); SP.renderAll(); }
    else if (act === "save-draft") { D.saveClearanceDraft(ui.reqId, readForm()); SP.toast("Draft saved. You can continue it later with Review and sign."); }
    else if (act === "sign") askSign();
    else if (act === "sig-place") placeSignature();
    else if (act === "sig-remove-placed") { ui.doc.signature = null; renderSign(); updatePreview(); }
    else if (act === "text-edit") { renderText(true); $("#cl-tx-body1").focus(); }
    else if (act === "sig-cancel") clearSignatureUpload();
    else if (act === "sig-save") {
      if (!sigResult) { $("#sig-file-error").textContent = "Upload a photo of your signature first."; return; }
      D.saveSignatorySignature("dean", sigResult);
      clearSignatureUpload();
      SP.renderAll();
      SP.toast("Your signature was saved.");
    }
    else if (act === "sig-remove") { D.saveSignatorySignature("dean", null); SP.renderAll(); SP.toast("Your signature was removed."); }
  });

  // The preview follows every change; the size slider only resizes the signature
  slot("clearance-editor").addEventListener("input", function (event) {
    if (event.target.id === "cl-sig-size") {
      ui.doc.signature.size = parseInt(event.target.value, 10);
      var img = $("[data-sig-img]", slot("cl-preview"));
      if (img) img.style.height = Math.round(64 * ui.doc.signature.size / 100) + "px";
      return;
    }
    updatePreview();
  });
  slot("clearance-editor").addEventListener("change", function (event) { if (event.target.id !== "cl-sig-size") updatePreview(); });

  SP.bindTabs("clearance", function (name) { tab = name; renderClearance(); });
  $("#cl-search").addEventListener("input", renderClearance);
  $("#clf-sem").addEventListener("change", renderClearance);
  $("#clf-year").addEventListener("change", renderClearance);

  SP.onRender(renderDashboard);
  SP.onRender(function () { if (ui.view === "main") renderClearance(); });
  SP.onRender(renderSignature);
  SP.renderAll();
})();
