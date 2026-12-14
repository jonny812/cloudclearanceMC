/* ==========================================================
   CloudClearance MC - Return page (after the payment page)
   The payment gateway sends the payment tab here. This page:
     1. tells the CloudClearance MC tab to check the status
        (BroadcastChannel, with the storage event as a backup);
     2. closes itself with window.close();
     3. if the browser does not allow that, shows "You can close this tab".
   It never reads the result from its own address. The status shown
   here comes from getStatus (later phase: the Java back end).
   ========================================================== */

(function () {
  "use strict";

  var G = CCGateway;
  var card = document.querySelector('[data-slot="card"]');
  var checkoutId = new URLSearchParams(window.location.search).get("checkout") || "";

  document.querySelectorAll("[data-test-mode]").forEach(function (el) { el.hidden = G.MODE !== "test"; });

  function esc(value) {
    return String(value == null ? "" : value).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }

  var WORDS = {
    paid: "Your payment was received.",
    failed: "Your payment was declined. No money was taken.",
    cancelled: "Your payment was cancelled. No money was taken.",
    expired: "Your payment link expired. No money was taken.",
    pending: "Your payment is still being processed."
  };

  // Shown only when the tab could not close itself
  function showCloseMessage() {
    var c = G.getCheckout(checkoutId);
    var text = !c ? "This payment link is not valid." : c.review ? "Your payment is being checked by the administrator." : WORDS[c.status];
    card.innerHTML =
      '<div class="gw-center">' +
        "<h1>You can close this tab</h1>" +
        '<p class="gw-lead">' + esc(text) + " Go back to your CloudClearance MC tab to see the result.</p>" +
        '<div class="gw-actions gw-actions--center"><a class="btn btn-gold" href="student-dashboard.html">Open CloudClearance MC</a></div>' +
      "</div>";
  }

  G.notifyTabs(checkoutId);
  setTimeout(function () {
    window.close();
    // Some browsers do not let a page close its own tab
    setTimeout(showCloseMessage, 300);
  }, 600);
})();