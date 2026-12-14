/* ==========================================================
   CloudClearance MC - Payment checkout (test mode)
   ----------------------------------------------------------
   This file plays the role of the payment gateway (PayMongo)
   AND of the future Java back end that talks to it. It has the
   same three functions the back end will have later:

     createCheckout(...)  ->  POST /api/payments/checkout
     getStatus(id)        ->  GET  /api/payments/{id}/status
     receiveEvent(event)  ->  POST /api/payments/webhook
                              (the verified PayMongo webhook)

   Later phase: the pages call the Java back end instead of this
   file, and the screens stay the same. No secret key is ever
   placed in front-end code.

   The checkout steps are kept in this browser while the payment
   is in progress (localStorage). The payment record itself is
   saved in the Supabase database through the Java server.
   ========================================================== */

var CCGateway = (function () {
  "use strict";

  // "test": the checkout runs without a PayMongo account, so no real money is moved
  // (a small "Test mode" note is shown on the checkout page).
  // "live": real payments through PayMongo (needs the school's PayMongo keys on the Java server).
  var MODE = "test";

  var KEY = "cc_gateway_v1";          // checkouts and processed event IDs
  var PING_KEY = "cc_gateway_ping";   // backup signal between tabs (storage event)
  var CHANNEL = "cc-payments";        // BroadcastChannel name shared by the tabs
  var LIFETIME_MIN = 10;              // a checkout link expires after 10 minutes

  // Methods shown to the student. All three are supported by PayMongo:
  // GCash and Maya are e-wallets; Land Bank is online banking.
  var METHODS = [
    { name: "GCash", kind: "E-wallet", how: "Approve in your GCash app." },
    { name: "Maya", kind: "E-wallet", how: "Approve in your Maya app." },
    { name: "Land Bank", kind: "Online banking", how: "Approve in your Land Bank online banking." }
  ];

  // Final states: once a checkout reaches one of these, it never changes again
  var FINAL = ["paid", "failed", "cancelled", "expired"];

  /* ---------- Storage ---------- */

  function read() {
    var data = null;
    try { data = JSON.parse(localStorage.getItem(KEY)); } catch (e) { data = null; }
    if (!data || !data.checkouts) data = { checkouts: {}, processedEventIds: [] };
    return data;
  }

  function write(data) {
    try { localStorage.setItem(KEY, JSON.stringify(data)); } catch (e) { /* storage unavailable */ }
  }

  function randomId(prefix, length) {
    var chars = "abcdefghijklmnopqrstuvwxyz0123456789";
    var t = "";
    while (t.length < length) t += chars.charAt(Math.floor(Math.random() * chars.length));
    return prefix + t;
  }

  function now() { return new Date().toISOString(); }

  function isFinal(status) { return FINAL.indexOf(status) !== -1; }

  // A checkout that is still pending after its time is up becomes expired
  function checkExpiry(c) {
    if (c.status === "pending" && !c.review && Date.now() > new Date(c.expiresAt).getTime()) {
      c.status = "expired";
      c.updatedAt = now();
      return true;
    }
    return false;
  }

  /* ---------- 1. Create a checkout ---------- */
  // Later phase: the Java back end calls PayMongo's Checkout API with the secret key
  // and returns the checkout URL. Here, the URL points to the checkout page.

  // items: the settlements being paid, [{ settlementId, name, amount }]
  function createCheckout(studentId, feeType, amount, method, items) {
    var data = read();
    var created = new Date();
    var c = {
      checkoutId: randomId("cs_test_", 16),
      studentId: studentId,
      feeType: feeType,
      items: items || [],
      amount: amount,
      method: method,
      // The student's Contact No. from the profile; the checkout page only accepts this number.
      // Later phase: the back end sends it to PayMongo as the billing phone.
      billingPhone: (CCData.student(studentId) || {}).contact || "",
      status: "pending",
      review: false,            // true when the paid amount did not match (administrator checks it)
      gatewayPaymentId: null,
      referenceNo: null,
      paymentId: null,          // the school's payment record, made once when paid
      createdAt: created.toISOString(),
      expiresAt: new Date(created.getTime() + LIFETIME_MIN * 60000).toISOString(),
      paidAt: null,
      updatedAt: created.toISOString(),
      events: []                // events received for this checkout (kept for checking)
    };
    data.checkouts[c.checkoutId] = c;
    write(data);
    return { checkoutId: c.checkoutId, checkoutUrl: "payment-gateway.html?checkout=" + encodeURIComponent(c.checkoutId) };
  }

  /* ---------- 2. Check the status ---------- */
  // The pages never decide the result by themselves; they always ask here.

  function getCheckout(checkoutId) {
    var data = read();
    var c = data.checkouts[checkoutId];
    if (!c) return null;
    if (checkExpiry(c)) write(data);
    return c;
  }

  function getStatus(checkoutId) {
    var c = getCheckout(checkoutId);
    if (!c) return null;
    return {
      status: c.status,
      review: c.review,
      referenceNo: c.referenceNo,
      amount: c.amount,
      method: c.method,
      feeType: c.feeType,
      paidAt: c.paidAt,
      expiresAt: c.expiresAt,
      paymentId: c.paymentId,
      updatedAt: c.updatedAt
    };
  }

  /* ---------- 3. Receive an event (the webhook) ---------- */
  // Later phase: PayMongo sends these to the Java back end, which first checks the
  // webhook signature. Only an event that passes here can change a payment.
  //
  // event = { id, type, data: { checkoutId, amount, gatewayPaymentId, referenceNo } }
  // type  = "payment.paid" | "payment.failed" | "checkout.cancelled" | "checkout.expired"

  function makeReference(method) {
    function digits(n) { var t = ""; while (t.length < n) t += Math.floor(Math.random() * 10); return t; }
    function mixed(n) {
      var chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
      var t = "";
      while (t.length < n) t += chars.charAt(Math.floor(Math.random() * chars.length));
      return t;
    }
    if (method === "GCash") return "50" + digits(11);
    if (method === "Maya") return mixed(12);
    return "LB" + digits(12);
  }

  // Builds an event the way the gateway would send it (the event the gateway sends after Approve or Cancel)
  function makeEvent(checkoutId, type, amount) {
    var c = getCheckout(checkoutId);
    return {
      id: randomId("evt_test_", 16),
      type: type,
      data: {
        checkoutId: checkoutId,
        amount: amount == null ? (c ? c.amount : 0) : amount,
        gatewayPaymentId: type === "payment.paid" ? randomId("pay_test_", 16) : null,
        referenceNo: type === "payment.paid" && c ? makeReference(c.method) : null
      }
    };
  }

  function receiveEvent(event) {
    var data = read();

    // The same event twice is recorded only once (idempotent)
    if (data.processedEventIds.indexOf(event.id) !== -1) {
      var seen = data.checkouts[event.data.checkoutId];
      if (seen) {
        seen.events.push({ id: event.id, type: event.type, time: now(), result: "duplicate, ignored" });
        write(data);
      }
      return { ok: true, duplicate: true };
    }
    data.processedEventIds.push(event.id);

    var c = data.checkouts[event.data.checkoutId];
    if (!c) { write(data); return { ok: false, reason: "unknown checkout" }; }
    checkExpiry(c);

    function done(result) {
      c.events.push({ id: event.id, type: event.type, time: now(), result: result });
      c.updatedAt = now();
      write(data);
      return { ok: true, result: result };
    }

    // A checkout that already ended never changes again
    if (isFinal(c.status)) return done("ignored, the checkout is already " + c.status);

    if (event.type === "payment.paid") {
      // The amount paid must match the amount in the school's records
      if (Math.round(event.data.amount * 100) !== Math.round(c.amount * 100)) {
        c.review = true;
        c.events.push({ id: event.id, type: event.type, time: now(), result: "amount mismatch, sent to the administrator" });
        c.updatedAt = now();
        write(data);
        CCData.load();
        CCData.flagPaymentReview(c.studentId, {
          feeType: c.feeType, method: c.method, expected: c.amount,
          received: event.data.amount, checkoutId: c.checkoutId
        });
        return { ok: true, result: "review" };
      }

      c.status = "paid";
      c.review = false;
      c.gatewayPaymentId = event.data.gatewayPaymentId;
      c.referenceNo = event.data.referenceNo;
      c.paidAt = now();

      // Save the school's payment record ONCE; this also sends the receipt request to the administrator
      if (!c.paymentId) {
        write(data);
        CCData.load();
        var pay = CCData.addReceipt(c.studentId, {
          method: c.method, purpose: c.feeType, amount: c.amount, items: c.items || [],
          receiptNo: c.referenceNo, gatewayPaymentId: c.gatewayPaymentId,
          checkoutId: c.checkoutId, paidAt: c.paidAt
        });
        data = read();
        c = data.checkouts[event.data.checkoutId];
        c.paymentId = pay.id;
      }
      return done("paid");
    }

    if (event.type === "payment.failed") { c.status = "failed"; return done("failed"); }
    if (event.type === "checkout.cancelled") { c.status = "cancelled"; return done("cancelled"); }
    if (event.type === "checkout.expired") { c.status = "expired"; return done("expired"); }
    return done("ignored, unknown event type");
  }

  // The student pressed "Cancel payment" in the portal.
  // Later phase: the back end asks PayMongo to expire the checkout session.
  function cancelCheckout(checkoutId) {
    var data = read();
    var c = data.checkouts[checkoutId];
    if (!c || isFinal(c.status)) return;
    c.status = "cancelled";
    c.updatedAt = now();
    c.events.push({ id: "portal", type: "cancelled from the portal", time: now(), result: "cancelled" });
    write(data);
  }

  /* ---------- Signals between tabs ---------- */
  // The return page tells the portal tab to check the status. It sends only
  // the checkout ID, never the result, so the portal still asks getStatus.

  function notifyTabs(checkoutId) {
    try {
      var ch = new BroadcastChannel(CHANNEL);
      ch.postMessage({ type: "check-status", checkoutId: checkoutId });
      ch.close();
    } catch (e) { /* BroadcastChannel not supported */ }
    try { localStorage.setItem(PING_KEY, JSON.stringify({ checkoutId: checkoutId, time: Date.now() })); } catch (e) { /* storage unavailable */ }
  }

  return {
    MODE: MODE,
    KEY: KEY,
    PING_KEY: PING_KEY,
    CHANNEL: CHANNEL,
    LIFETIME_MIN: LIFETIME_MIN,
    METHODS: METHODS,
    isFinal: isFinal,
    createCheckout: createCheckout,
    getStatus: getStatus,
    getCheckout: getCheckout,
    makeEvent: makeEvent,
    receiveEvent: receiveEvent,
    cancelCheckout: cancelCheckout,
    notifyTabs: notifyTabs
  };
})();