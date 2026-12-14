/* ==========================================================
   CloudClearance MC - Checkout page (test mode)
   Opened in a new tab by the Student portal. It stands in for the
   payment gateway's own checkout page (PayMongo):
     1 Account  - scan the QR code, open the app, or enter the mobile number
     2 Approve  - approve or cancel the payment
     3 Finish   - the gateway sends its event, then this tab goes to the return page
   Only gateway-mock.js decides the result (receiveEvent plays the webhook).
   Later phase: the real PayMongo checkout page replaces this file.
   ========================================================== */

(function () {
  "use strict";

  var G = CCGateway;
  var D = CCData;
  D.load();

  var card = document.querySelector('[data-slot="card"]');
  var checkoutId = new URLSearchParams(window.location.search).get("checkout");
  var checkout = checkoutId ? G.getCheckout(checkoutId) : null;
  var stu = checkout ? D.student(checkout.studentId) : null;
  var account = "";
  var sent = false;   // stops a second click from sending another event

  var WALLET = { "GCash": true, "Maya": true };

  document.querySelectorAll("[data-test-mode]").forEach(function (el) { el.hidden = G.MODE !== "test"; });

  function esc(value) {
    return String(value == null ? "" : value).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }

  function peso(amount) {
    return "₱" + Number(amount).toLocaleString("en-PH", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }

  // 09171234567 -> 0917 ••• 4567
  function masked(number) { return number.slice(0, 4) + " ••• " + number.slice(-4); }

  // Phones and tablets get "Open in app"; computers get the QR code
  function onPhone() { return window.matchMedia("(max-width: 640px), (pointer: coarse)").matches; }

  function setStep(name) {
    var order = ["account", "approve", "finish"];
    var at = order.indexOf(name);
    document.querySelectorAll("[data-step]").forEach(function (li) {
      var i = order.indexOf(li.getAttribute("data-step"));
      li.classList.toggle("is-done", i < at);
      li.classList.toggle("is-current", i === at);
      if (i === at) li.setAttribute("aria-current", "step");
      else li.removeAttribute("aria-current");
    });
  }

  function rows() {
    return '<dl class="gw-rows">' +
      "<div><dt>Pay to</dt><dd>College of Computer Studies, Mabini Colleges, Inc.</dd></div>" +
      "<div><dt>Fee type</dt><dd>" + esc(checkout.feeType) + "</dd></div>" +
      ((checkout.items || []).length ? "<div><dt>Paying for</dt><dd>" + checkout.items.map(function (it) { return esc(it.name) + " (" + peso(it.amount) + ")"; }).join("<br>") + "</dd></div>" : "") +
      "<div><dt>Student</dt><dd>" + esc(stu.name) + " (" + esc(stu.number) + ")</dd></div>" +
      "<div><dt>Pay with</dt><dd>" + esc(checkout.method) + (account ? " (" + esc(masked(account)) + ")" : "") + "</dd></div>" +
    "</dl>" +
    '<div class="gw-total"><span>Total payment</span><strong>' + peso(checkout.amount) + "</strong></div>";
  }

  // A QR pattern for the test checkout (a real QR code comes from PayMongo in live mode)
  function checkoutQr() {
    var size = 21, cells = "";
    var seed = 0;
    for (var k = 0; k < checkoutId.length; k++) seed = (seed * 31 + checkoutId.charCodeAt(k)) % 100000;
    function finder(x, y) { return (x < 7 && y < 7) || (x > 13 && y < 7) || (x < 7 && y > 13); }
    for (var y = 0; y < size; y++) {
      for (var x = 0; x < size; x++) {
        var on;
        if (finder(x, y)) {
          var fx = x > 13 ? x - 14 : x, fy = y > 13 ? y - 14 : y;
          on = fx === 0 || fx === 6 || fy === 0 || fy === 6 || (fx > 1 && fx < 5 && fy > 1 && fy < 5);
        } else {
          seed = (seed * 9301 + 49297) % 233280;
          on = seed / 233280 > 0.5;
        }
        if (on) cells += '<rect x="' + x + '" y="' + y + '" width="1" height="1"/>';
      }
    }
    return '<svg class="gw-qr" viewBox="-1 -1 23 23" role="img" aria-label="Checkout QR code"><rect x="-1" y="-1" width="23" height="23" fill="#fff"/><g fill="#0f2742">' + cells + "</g></svg>";
  }

  /* ---------- Step 1: Account ---------- */
  // The student confirms the payment with their own mobile number.
  // Only the Contact No. saved in their CloudClearance MC profile is accepted.

  function showAccount() {
    setStep("account");
    var m = checkout.method;
    var wallet = WALLET[m];
    var how = !wallet
      ? '<p class="gw-help">You approve this payment in your Land Bank online banking. Land Bank asks for your login there, not here.</p>'
      : onPhone()
        ? '<p class="gw-help">After you confirm your number, your ' + esc(m) + " app opens so you can approve the payment.</p>"
        : '<div class="gw-qr-box">' + checkoutQr() +
            "<p>Scan this code with your " + esc(m) + " app, or confirm your number below.</p>" +
          "</div>";

    card.innerHTML = "<h1>Pay with " + esc(m) + "</h1>" + rows() + how +
      '<form id="account-form" novalidate>' +
        '<div class="field"><label for="gw-mobile">Mobile number ' + (wallet ? "linked to your " + esc(m) + " account" : "registered with your Land Bank online banking") + "</label>" +
        '<input class="control" id="gw-mobile" type="tel" inputmode="numeric" maxlength="11" placeholder="09XXXXXXXXX" autocomplete="off" value="' + esc(account) + '" aria-describedby="gw-mobile-hint gw-mobile-error">' +
        '<p class="gw-help" id="gw-mobile-hint">Use your own number: the Contact No. saved in your CloudClearance MC profile (' + esc(masked(checkout.billingPhone)) + ").</p>" +
        '<p class="field-error" id="gw-mobile-error" aria-live="polite"></p></div>' +
        '<div class="gw-actions">' +
          '<button class="btn btn-ghost" type="button" data-do="cancel">Cancel</button>' +
          '<button class="btn btn-gold" type="submit">' + (wallet && onPhone() ? "Open in " + esc(m) + " app" : "Continue") + "</button>" +
        "</div>" +
      "</form>";
    document.getElementById("gw-mobile").focus();
  }

  /* ---------- Step 2: Approve ---------- */

  function showApprove() {
    setStep("approve");
    card.innerHTML =
      "<h1>Approve this payment</h1>" +
      '<p class="gw-lead">You are about to pay <strong>' + peso(checkout.amount) + "</strong> to Mabini Colleges, Inc. through " + esc(checkout.method) + ".</p>" +
      rows() +
      '<p class="gw-help">In the real system, you approve this inside your ' + esc(checkout.method) +
        (WALLET[checkout.method] ? " app" : " online banking") + ". In test mode, press Approve payment.</p>" +
      '<div class="gw-actions">' +
        '<button class="btn btn-danger-ghost" type="button" data-do="cancel">Cancel payment</button>' +
        '<button class="btn btn-gold" type="button" data-do="approve">Approve payment</button>' +
      "</div>";
  }

  /* ---------- Step 3: Finish ---------- */

  function showProcessing() {
    setStep("finish");
    card.innerHTML =
      '<div class="gw-center"><div class="gw-spinner" aria-hidden="true"></div>' +
      "<h1>Processing your payment</h1>" +
      '<p class="gw-lead">Please do not close this page.</p></div>';
  }

  function showStopped(title, text) {
    setStep("finish");
    card.innerHTML =
      '<div class="gw-center">' +
        '<div class="gw-icon gw-icon--no" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"><path d="M6 6l12 12M18 6 6 18"/></svg></div>' +
        "<h1>" + esc(title) + "</h1>" +
        '<p class="gw-lead">' + esc(text) + "</p>" +
      "</div>";
  }

  // The gateway sends its event (the webhook), then sends this tab to the school's return page.
  // amount: the amount the gateway reports (left out = the correct amount); repeat: send the same event twice
  function finish(type, amount, repeat) {
    if (sent) return;
    sent = true;
    showProcessing();
    setTimeout(function () {
      var c = G.getCheckout(checkoutId);
      if (c && c.status === "pending" && !c.review) {
        var event = G.makeEvent(checkoutId, type, amount);
        G.receiveEvent(event);
        if (repeat) G.receiveEvent(event);
      }
      window.location.href = "payment-return.html?checkout=" + encodeURIComponent(checkoutId);
    }, 1200);
  }

  /* ---------- Buttons and form ---------- */

  card.addEventListener("click", function (event) {
    var btn = event.target.closest("[data-do]");
    if (!btn) return;
    var what = btn.getAttribute("data-do");

    // The link may have expired while the page was open
    var c = G.getCheckout(checkoutId);
    if (what !== "to-account" && (!c || c.status !== "pending" || c.review)) { showEnded(); return; }

    if (what === "to-account") showAccount();
    else if (what === "approve") finish("payment.paid");
    else if (what === "cancel") finish("checkout.cancelled");
  });

  card.addEventListener("submit", function (event) {
    event.preventDefault();
    var input = document.getElementById("gw-mobile");
    var value = input.value.replace(/\s|-/g, "");
    // Only the student's own number (the Contact No. in their profile) can finish the payment
    var message = !/^09\d{9}$/.test(value) ? "Enter an 11-digit mobile number that starts with 09." :
      value !== checkout.billingPhone ? "This is not the Contact No. in your CloudClearance MC profile. Use your own number, or update it in Profile & Settings first." : "";
    document.getElementById("gw-mobile-error").textContent = message;
    input.setAttribute("aria-invalid", message ? "true" : "false");
    if (message) return;
    account = value;
    showApprove();
  });

  // A link that already ended: send the tab to the return page so the portal updates
  function showEnded() {
    var c = G.getCheckout(checkoutId);
    var words = { paid: "This payment is already complete.", failed: "This payment was declined.", cancelled: "This payment was cancelled.", expired: "This payment link has expired." };
    showStopped("This payment link is no longer active", c && c.review ? "This payment is being checked by the administrator." : (c ? words[c.status] : "") + " Go back to CloudClearance MC to continue.");
    card.insertAdjacentHTML("beforeend", '<div class="gw-actions gw-actions--center"><a class="btn btn-gold" href="payment-return.html?checkout=' + encodeURIComponent(checkoutId || "") + '">Return to CloudClearance</a></div>');
  }

  /* ---------- Start ---------- */

  if (checkout && !checkout.billingPhone) {
    document.querySelector('[data-slot="method-chip"]').hidden = true;
    showStopped("Add your Contact No. first", "Add your Contact No. in Profile & Settings of CloudClearance MC, then start the payment again.");
  } else if (!checkout || !stu) {
    document.querySelector('[data-slot="method-chip"]').hidden = true;
    showStopped("This payment link is not valid", "Start a new payment from the Payments page of CloudClearance MC.");
  } else {
    document.querySelector('[data-slot="method-chip"]').textContent = "Pay with " + checkout.method;
    if (checkout.status !== "pending" || checkout.review) showEnded();
    else showAccount();
  }
})();