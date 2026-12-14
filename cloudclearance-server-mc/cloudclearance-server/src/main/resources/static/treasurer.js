/* ==========================================================
   CloudClearance MC - Treasurer portal (CCS Student Council)
   ----------------------------------------------------------
   The Treasurer checks each student's payment for the
   settlements and confirms it, or returns it with a reason.
   A confirmed payment then goes to the administrator, who gives
   the final confirmation in Payments & Receipts: the official
   receipt is sent and the payment counts toward the student's
   settlements.
   Panels: Dashboard, Payments, Settings, Logout.
   ========================================================== */

(function () {
  "use strict";

  var D = SP.D, $ = SP.$, slot = SP.slot, esc = SP.esc, peso = SP.peso, badge = SP.badge;
  var tab = "waiting";

  // Every payment with its receipt and student. A payment is "waiting" until the Treasurer confirms it,
  // "confirmed" after that (first waiting for the administrator's final confirmation, then final),
  // and "returned" if it was rejected.
  function rows() {
    return D.get().payments.map(function (p) {
      var rec = D.receiptOfPayment(p.id);
      var stage = D.paymentStage(p);
      var state = stage === "rejected" ? "returned" : stage === "treasurer" ? "waiting" : "confirmed";
      return { pay: p, rec: rec, stu: D.student(p.studentId), state: state, stage: stage };
    });
  }

  var STATE_LABEL = { waiting: "Waiting", confirmed: "Confirmed", returned: "Returned" };

  function studentCell(r) {
    return esc(r.stu.name) + '<span class="sub">' + esc(r.stu.number) + " · " + esc(D.termLabel(r.pay.term || r.stu.term)) + "</span>";
  }

  function actionCell(r) {
    if (r.state === "waiting" && r.rec) {
      return '<div class="btn-row"><button class="btn btn-gold btn-sm" type="button" data-act="confirm" data-id="' + r.pay.id + '">Confirm</button>' +
        '<button class="btn btn-danger-ghost btn-sm" type="button" data-act="return" data-id="' + r.pay.id + '">Return</button></div>';
    }
    if (r.stage === "confirmed") return '<button class="btn btn-ghost btn-sm" type="button" data-act="receipt" data-id="' + r.pay.id + '">View receipt</button>';
    if (r.stage === "admin") return '<span class="mini">Sent to the administrator for the final confirmation</span>';
    return '<span class="mini">' + esc(r.pay.note || "Returned") + "</span>";
  }

  function tableHtml(list, columns) {
    return '<table class="table-treasurer"><thead><tr><th scope="col">Paid on</th><th scope="col">Student</th><th scope="col">Fee type</th>' +
      '<th scope="col">Reference no.</th><th scope="col" class="num">Amount</th><th scope="col">Status</th><th scope="col">Action</th></tr></thead><tbody>' +
      (list.length ? list.map(function (r) {
        return "<tr><td>" + SP.fmtDate(r.pay.date) + "</td><td>" + studentCell(r) + "</td><td>" + esc(r.pay.purpose) + SP.itemsSub(r.pay) + "</td><td>" +
          esc(r.pay.receiptNo) + '<span class="sub">' + esc(r.pay.method || "—") + '</span></td><td class="num">' + peso(r.pay.amount) + "</td><td>" +
          badge(STATE_LABEL[r.state]) + (r.stage === "admin" ? '<span class="sub">Waiting for the administrator</span>'
            : r.stage === "confirmed" ? '<span class="sub">Final: confirmed by the administrator</span>' : "") +
          "</td><td>" + actionCell(r) + "</td></tr>";
      }).join("") : SP.empty(columns, 7)) + "</tbody></table>";
  }

  function renderDashboard() {
    var all = rows();
    var waiting = all.filter(function (r) { return r.state === "waiting"; });
    var confirmed = all.filter(function (r) { return r.state === "confirmed"; });
    slot("dash-sub").textContent = "Welcome back, " + SP.me().name + ". You confirm the students' payments for their settlements (Department, Intrams, Expo and Graduation fees).";
    $('[data-stat="waiting"]').textContent = waiting.length;
    $('[data-stat="confirmed"]').textContent = confirmed.length;
    $('[data-stat="total"]').textContent = peso(confirmed.reduce(function (t, r) { return t + r.pay.amount; }, 0));
    $('[data-stat="returned"]').textContent = all.filter(function (r) { return r.state === "returned"; }).length;
    waiting.sort(function (a, b) { return new Date(a.pay.date) - new Date(b.pay.date); });
    slot("dash-table").innerHTML = tableHtml(waiting.slice(0, 6), "No payments are waiting for you. Well done!");
  }

  // Semester filter (same rule as the administrator's Payments & Receipts): it starts on the semester now;
  // while the school is in the 1st sem the 2nd sem is locked, and "Late" shows waiting payments of students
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

  function renderPayments() {
    var q = $("#pay-search").value.trim().toLowerCase();
    var year = $("#pay-year").value;
    var all = rows();
    var semVal = fillSemSelect($("#pay-sem"), all.filter(function (r) { return D.termSem(r.pay.term) === 2 && r.state === "waiting"; }).length);
    var list = all.filter(function (r) {
      var text = (r.stu.name + " " + r.stu.number + " " + r.pay.receiptNo).toLowerCase();
      var semOk = semVal === "all" || (semVal === "late" ? D.termSem(r.pay.term) === 2 && r.state === "waiting" : D.termSem(r.pay.term) === parseInt(semVal, 10));
      return semOk && (!year || D.termYearLabel(r.pay.term) === year) &&
        (tab === "all" || r.state === tab) && (!q || text.indexOf(q) > -1);
    }).sort(function (a, b) {
      return tab === "waiting" ? new Date(a.pay.date) - new Date(b.pay.date) : new Date(b.pay.date) - new Date(a.pay.date);
    });
    slot("pay-table").innerHTML = tableHtml(list, tab === "waiting" ? "No payments are waiting for you." : "No payments to show.");
  }

  function findRow(payId) {
    return rows().filter(function (r) { return r.pay.id === payId; })[0];
  }

  function askConfirm(payId) {
    var r = findRow(payId);
    if (!r || r.state !== "waiting" || !r.rec) return;
    SP.openModal("Confirm this payment?",
      '<dl class="details">' +
        "<div><dt>Student</dt><dd>" + esc(r.stu.name) + " (" + esc(r.stu.number) + ")</dd></div>" +
        "<div><dt>Term</dt><dd>" + esc(D.termLabel(r.pay.term)) + "</dd></div>" +
        "<div><dt>Fee type</dt><dd>" + esc(r.pay.purpose) + "</dd></div>" +
        "<div><dt>Amount</dt><dd>" + peso(r.pay.amount) + "</dd></div>" +
        "<div><dt>Method</dt><dd>" + esc(r.pay.method || "—") + "</dd></div>" +
        "<div><dt>Reference no.</dt><dd>" + esc(r.pay.receiptNo) + "</dd></div>" +
        '<div class="details-wide"><dt>Paying for</dt><dd>' + ((r.pay.items || []).map(function (it) { return esc(it.name) + " (" + peso(it.amount) + ")"; }).join(", ") || esc(r.pay.purpose)) + "</dd></div>" +
      "</dl>" +
      '<p class="modal-line">Check that the amount matches the reference no. in the payment records. Once you confirm it, the payment goes to the administrator for the final confirmation. The official receipt is then sent to the student and the payment counts toward their settlements.</p>',
      [
        { label: "Cancel", onClick: SP.closeModal },
        { label: "Confirm payment", cls: "btn-gold", onClick: function () {
          SP.closeModal();
          if (!D.treasurerConfirm(r.rec.id)) { SP.toast("This payment could not be confirmed."); return; }
          SP.renderAll();
          SP.toast("Payment " + r.pay.receiptNo + " of " + r.stu.name + " was confirmed and sent to the administrator.");
        } }
      ]);
  }

  function askReturn(payId) {
    var r = findRow(payId);
    if (!r || r.state !== "waiting") return;
    SP.askReason("Return this payment", "Tell " + esc(r.stu.name) + " why payment " + esc(r.pay.receiptNo) + " (" + peso(r.pay.amount) + ") cannot be confirmed.", "Return payment", function (reason) {
      D.treasurerReturn(r.pay.id, reason);
      SP.renderAll();
      SP.toast("Payment " + r.pay.receiptNo + " was returned to " + r.stu.name + ".");
    });
  }

  function viewReceipt(payId) {
    var r = findRow(payId);
    if (!r || !r.rec) return;
    SP.openModal("Official receipt", D.receiptHtml(r.rec), [
      { label: "Close", onClick: SP.closeModal },
      { label: "Print or save as PDF", cls: "btn-gold", onClick: function () { SP.body.classList.add("print-doc"); window.print(); } }
    ]);
  }

  document.addEventListener("click", function (event) {
    var el = event.target.closest("[data-act]");
    if (!el) return;
    var id = parseInt(el.getAttribute("data-id"), 10);
    var act = el.getAttribute("data-act");
    if (act === "confirm") askConfirm(id);
    else if (act === "return") askReturn(id);
    else if (act === "receipt") viewReceipt(id);
  });

  SP.bindTabs("payments", function (name) { tab = name; renderPayments(); });
  $("#pay-search").addEventListener("input", renderPayments);
  $("#pay-sem").addEventListener("change", renderPayments);
  $("#pay-year").addEventListener("change", renderPayments);

  SP.onRender(renderDashboard);
  SP.onRender(renderPayments);
  SP.renderAll();
})();
