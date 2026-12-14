# CloudClearance MC — Payment gateway notes

Saved: November 13, 2026. Current phase: front-end design (practice gateway, sandbox).

## 1. How the practice flow works now

| Tab | File | Plays the role of |
|---|---|---|
| Student portal (original tab) | `student-dashboard.html`, `student.js` | CloudClearance MC |
| Practice checkout (new tab) | `payment-gateway.html`, `gateway.js` | PayMongo's checkout page |
| Return page (same new tab) | `payment-return.html`, `payment-return.js` | CloudClearance MC return URL |
| Practice gateway module | `gateway-mock.js` | PayMongo + the future Java back end |

Steps: **1 Review → 2 Method → 3 Processing → 4 Done**

1. The student enters the fee type, amount, student number and year (block is filled in).
2. The student chooses GCash, Maya or Land Bank and presses **Pay**.
3. The new tab opens on the click, then goes to the checkout page.
4. The student approves (or cancels) on the checkout page.
5. `receiveEvent` (the "webhook") decides the result.
6. The tab goes to the return page, which tells the portal to check the status and closes itself.
7. The portal also checks the status every 3 seconds. A link left unpaid expires after 10 minutes.
8. When paid: the payment is saved once, the receipt request goes to the administrator, and Step 4 shows the reference no.

## 2. Test list (sandbox)

Open the Student portal with Live Server, go to **Payments**.

| # | Test | Expected result |
|---|---|---|
| 1 | Press Continue with empty fields | Error under each field |
| 2 | Wrong student number or year | "This is not your student number / year level" |
| 3 | Press Pay without a method | "Choose how you want to pay." |
| 4 | Pay → I scanned the code → Approve payment | Tab closes; portal shows **Payment successful** with the reference no.; payment in Receipts; receipt request in Payments & Receipts (admin) |
| 5 | Use mobile number instead → enter `0917` | "Enter an 11-digit mobile number that starts with 09." |
| 6 | Double-click Pay | Only one checkout and one tab |
| 7 | Sandbox: **Send the same event twice** | Paid, but only ONE payment and ONE receipt request |
| 8 | Sandbox: **Decline (failed)** | "Payment failed" + Try again |
| 9 | **Cancel payment** (checkout page or portal) | "Payment cancelled" + Try again |
| 10 | Sandbox: **Let it expire** | "Payment link expired" + Try again |
| 11 | Sandbox: **Amount mismatch** | "Your payment is being checked"; NO payment saved; admin gets a notification |
| 12 | Block pop-ups in the browser, press Pay | "Your browser blocked the payment page" + **Continue to payment** |
| 13 | Close the checkout tab early | Portal keeps waiting with a countdown; expires after 10 minutes |
| 14 | Reload the portal while paying | Portal returns to Step 3 and continues |
| 15 | Land Bank | No mobile number asked; "Continue to online banking" |

Tip: "Reset practice data" in the portal clears the school data. To clear the practice gateway too,
run `localStorage.removeItem("cc_gateway_v1")` in the browser console.

## 3. Later phase notes (text only, no code yet)

### 3.1 The three back-end endpoints (Java Spring Boot)

1. **Create checkout** — `POST /api/payments/checkout`
   - Input: student ID, fee type, amount, method. The server re-checks the amount against its own records.
   - Calls PayMongo's Checkout Session API with the **secret key** (server only).
   - Sets `success_url` and `cancel_url` to `payment-return.html?checkout=...`.
   - Saves the payment as `pending` and returns `{ checkoutId, checkoutUrl }`.
   - Replaces `CCGateway.createCheckout` in `student.js`.

2. **Webhook** — `POST /api/payments/webhook`
   - Receives PayMongo events (for example `checkout_session.payment.paid`, payment failed).
   - **Checks the `Paymongo-Signature` header** with the webhook secret. Rejects anything that fails.
   - Idempotent: stores each event ID; an event already stored is ignored.
   - Compares the paid amount with the saved amount; a mismatch is flagged for the administrator, not marked paid.
   - When paid: saves the reference no. and gateway payment ID, then creates the receipt request.
   - Replaces `CCGateway.receiveEvent`.

3. **Status** — `GET /api/payments/{checkoutId}/status`
   - Returns `{ status, referenceNo, amount, method, paidAt, expiresAt }` from the database.
   - Used by the portal's polling and by the return page.
   - Replaces `CCGateway.getStatus`.

### 3.2 Environment variables (`.env.example`, never commit the real `.env`)

```
PAYMONGO_SECRET_KEY=sk_test_xxxxxxxxxxxxxxxx
PAYMONGO_PUBLIC_KEY=pk_test_xxxxxxxxxxxxxxxx
PAYMONGO_WEBHOOK_SECRET=whsk_xxxxxxxxxxxxxxxx
APP_BASE_URL=http://localhost:8080
PAYMENT_MODE=sandbox
CHECKOUT_LIFETIME_MINUTES=10
```

### 3.3 Testing the webhook on your computer (ngrok)

1. Run the Spring Boot app on port 8080.
2. Run `ngrok http 8080` and copy the `https://...ngrok-free.app` address.
3. In the PayMongo dashboard (test mode), create a webhook pointing to
   `https://<your-ngrok-address>/api/payments/webhook` and copy its secret into `PAYMONGO_WEBHOOK_SECRET`.
4. Make a test payment. Use PayMongo's test-mode screens to approve or fail it.
5. Check the server log: the signature passes, the event is saved once, and the status changes.
6. Send the same event again from the dashboard: it must be ignored.

### 3.4 Live-mode checklist

- [ ] PayMongo account verified, and GCash, Maya and online banking (Land Bank) activated (Land Bank and some banks need approval).
- [ ] Live keys (`sk_live_`, `pk_live_`) set only in the server's environment variables.
- [ ] Live webhook created with the live URL (HTTPS) and its own secret.
- [ ] `PAYMENT_MODE=live` and `MODE = "live"`, so the practice banner and sandbox test controls are hidden.
- [ ] `payment-gateway.html`, `gateway.js` and `gateway-mock.js` removed or no longer loaded.
- [ ] One small real payment tested from start to finish, including the official receipt.
- [ ] Refund and dispute steps agreed with the Cashier's office.