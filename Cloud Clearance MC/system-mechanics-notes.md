# CloudClearance MC — System mechanics notes

Saved: November 25, 2026. Current phase: live system (Java Spring Boot server + Supabase database, real data only). See 6.12.

This file keeps the mechanics of the **offices**, the **Dean** and the **signature**, and how each one
connects to the students. They were taken out of the Administrator portal on November 18, 2026, and
will be used again in a separate part called **Signatories** (to be discussed later).

The full code from before the removal is saved in
`CloudClearance_MC_2026-11-18_receipts-dropdown.zip` (and the folder `saved-2026-11-18-receipts-dropdown`).

---

## 1. The three parts of the system

| Part | Who uses it | Purpose |
|---|---|---|
| **Student portal** | BSCS students of the College of Computer Studies | Register, pay settlements, request clearance, view receipts and download the clearance |
| **Administrator portal** | The administrator | Processes and updates the data and statuses of each student: payments, official receipts, settlements and clearance requests for the 1st sem and the 2nd sem |
| **Signatories** (not built yet) | The offices, especially the Dean | Will hold the office list, the Dean's signature, the clearance request dates and the signing of student clearances |

---

## 2. The offices (the old "Office" drop-down in Settings)

The drop-down had these options, in this order:

1. Library
2. Cashier
3. Guidance
4. Property Custodian
5. Department Chair
6. Registrar
7. Dean
8. IT/MIS

In the code:

- `DEPTS` = Library, Cashier, Guidance, Property Custodian, Department Chair, Registrar
  (the six offices on a clearance request).
- `OFFICES` = `DEPTS` + Dean + IT/MIS (every office an account could belong to).
- `ALL_ACCESS` = Registrar and IT/MIS (full access).
- The signed-in account's office was saved in `state.me.dept`. Choosing another office and pressing
  **Save profile** switched what the portal allowed (practice mode only).

### 2.1 What each office could do

| Office | Payments & Receipts | Official receipts | Clearance Management | Request dates | Signature |
|---|---|---|---|---|---|
| Library | View only | View issued receipts only | View only | View only | Could upload, not used on clearances |
| **Cashier** | **Verify or reject payments** | **Confirm (and edit) receipts** | View only | View only | Could upload, not used on clearances |
| Guidance | View only | View issued receipts only | View only | View only | Could upload, not used on clearances |
| Property Custodian | View only | View issued receipts only | View only | View only | Could upload, not used on clearances |
| Department Chair | View only | View issued receipts only | View only | View only | Could upload, not used on clearances |
| **Registrar** | View (full access) | **Confirm (and edit) receipts** | View only | View only | Could upload, not used on clearances |
| **Dean** | View only | View issued receipts only | **Edit, sign and confirm clearances** | **Set the dates** | **Placed on every clearance** |
| **IT/MIS** | View (full access) | **Confirm (and edit) receipts** | View only | View only | Could upload, not used on clearances |

Notes:

- "View only" showed as a **View only** label in the tables.
- The Dashboard said "Showing all offices" for Registrar and IT/MIS, and
  "<office> (view only for clearance)" for the others.
- Each clearance request still keeps one item for each of the six `DEPTS` offices
  (`req.items`: dept, status, remarks, by, date). They are all marked approved when the clearance
  is confirmed.
- Practice accounts in the data (one for each office): Library Staff, Cashier Staff, Guidance Staff,
  Property Custodian Staff, Department Chair Staff, IT/MIS Officer, Registrar Staff and CCS Dean
  (dean.ccs@mabinicolleges.edu.ph).

---

## 3. The Dean (Dean of the College of Computer Studies)

### 3.1 Signs and confirms student clearances

- Only the Dean could confirm a clearance request. Anyone else who pressed **Confirm** or
  **Edit clearance** saw the pop-up "Only the Dean can confirm".
- Flow for the Dean:
  1. **Confirm** on a waiting request opens **Review clearance request**: student information, the
     semester, the purpose, the payments made for that semester and any missing requirement.
     Buttons: Cancel, Return to student (with a reason), Edit clearance.
  2. **Edit clearance** opens the editor: date issued, purpose, school year, semester, remarks, and the
     **Dean's signature** field, with a live preview of the clearance.
  3. **Confirm and send to student** asks "Are you sure all of this information is correct?", then
     issues the clearance (certificate number `CC-2026-0001`, `CC-2026-0002`, and so on) and notifies
     the student.
- **View** on a waiting request also showed **Edit clearance** and **Confirm** (quick confirm using the
  saved signature).
- A clearance could never be confirmed without the Dean's signature
  (`confirmClearance` checked that the office was Dean and that the signature was placed).
- The confirmed clearance shows the Dean's name in capital letters under the signature line, with
  "Dean, College of Computer Studies".

### 3.2 Sets the clearance request dates

- In Clearance Management, the card **Clearance request dates** had one date for the **1st sem** and one
  for the **2nd sem**: "students can request from".
- Only the Dean could change and save them; other offices saw them read-only.
- Before the date, the student's **Request Clearance** button stays closed, even when every settlement is
  paid. With no date set, students see "the Dean has not set the date for clearance requests yet".
- Stored in `state.settings.requestOpen = { 1: "YYYY-MM-DD", 2: "YYYY-MM-DD" }` ("" = not set).

---

## 4. The signature

- Uploaded in **Settings → Signature** as a photo of a handwritten signature
  (clean white paper, black or blue pen, good light, picture under 10 MB).
- The white background was removed automatically in the browser:
  the paper brightness was measured (90th percentile), light pixels became transparent,
  a **Background removal** slider set the strength, and the result was cropped and saved as a PNG
  (`state.me.signature`).
- In the clearance editor, the saved signature appeared by itself on the signature line. It could be
  held and dragged **anywhere on the clearance paper** (it stays inside the paper), moved with the arrow
  keys, resized with a slider (60% to 160%), or removed.
- Its position is stored with the clearance: `doc.signature = { src, dx, dy, size }`
  (dx, dy = pixels from the middle top of the signature area).

---

## 5. How the offices and the Dean connect to the students

### 5.1 Settlements and semesters

| Year level | 1st sem | 2nd sem |
|---|---|---|
| 1st, 2nd and 3rd Year | Department fee, Intrams fee | Expo fee |
| 4th Year | Department fee, Intrams fee | Expo fee, Graduation fee |

Settlement items (practice data):

| Fee type | Settlement | Amount | Semester |
|---|---|---|---|
| Department fee | Department membership fee | ₱150 | 1st sem |
| Department fee | Department shirt | ₱350 | 1st sem |
| Intrams fee | Intrams registration | ₱100 | 1st sem |
| Intrams fee | Intrams t-shirt | ₱300 | 1st sem |
| Expo fee | Expo fee | ₱200 | 2nd sem |
| Graduation fee (4th Year only) | Graduation fee | ₱1,200 | 2nd sem |
| Graduation fee (4th Year only) | Yearbook | ₱800 | 2nd sem |

- A fee type is **Cleared** only when every settlement in it is fully paid; otherwise **Unsettled**.
- One payment amount is spread over the settlements the student lists, in the order listed.

### 5.2 The flow from payment to clearance

1. The **student** pays a fee through the payment page (GCash, Maya or Land Bank; the mobile number must
   be the student's own Contact No.).
2. The payment creates an **official receipt request** for the administrator.
   (Before: the **Cashier**, **Registrar** or **IT/MIS** confirmed it.)
3. When the receipt is confirmed, the payment counts as verified and the student can view the receipt.
4. When every settlement of the semester is paid and confirmed, the student is told they can request
   clearance once the request date has come.
5. The **student** presses **Request Clearance** (purpose: End of term, Transfer or Graduation). It works
   only when: the student is BSCS, all the semester's settlements are paid, no payment for it is waiting,
   and the **Dean's request date** for that semester has come.
6. The **Dean** reviews, signs and confirms (or returns it with a reason).
7. The **student** is notified, then views and downloads the signed clearance in My Clearance.

### 5.3 The 1st sem and 2nd sem rule (replaced by 5.4 on November 21, 2026)

- A student is in the **1st sem** until it is finished: all 1st sem settlements paid **and** the 1st sem
  clearance signed and confirmed by the Dean. Then the student moves to the **2nd sem**.
- In **My Clearance**, the Semester drop-down starts on the current semester. Choosing a locked 2nd sem
  shows the pop-up "You can't open the 2nd sem yet" with what is missing, and goes back to 1st sem.
- In **Receipts**, the Semester drop-down only filters the table; an empty semester shows
  "No records for the 2nd sem yet." (no lock pop-up).
- Each semester has its own clearance request and its own clearance paper, which lists only that
  semester's payments.

---

### 5.4 The student's 4-year cycle (from November 21, 2026)

Agreed with the groupmates on November 21, 2026:

1. **Who allows the enrollment:** the administrator opens the enrollment period, then the students enroll
   themselves when they sign in.
2. **A student who does not finish a semester** stays in that semester. Only the administrator can change it.
3. **After 4th Year · 2nd sem:** the account is **archived** (deactivated): the student can no longer sign in,
   but every record is kept.

**Terms.** The 4 years have 8 terms, in order:
1st Year · 1st sem, 1st Year · 2nd sem, 2nd Year · 1st sem, 2nd Year · 2nd sem,
3rd Year · 1st sem, 3rd Year · 2nd sem, 4th Year · 1st sem, 4th Year · 2nd sem.
Each student has a **current term** and the term they **started** in (the year level chosen at registration,
1st sem). Every payment and clearance request belongs to the term it was made in.

**The cycle (same for every term):**

1. **Register once** → the Student ID number is made. It never changes.
2. **Sign in** with the Student ID number and password → the dashboard shows the current term.
3. **Requirements:** pay all the term's settlements, then request the clearance and get it confirmed.
   Payments show only the current term's fee types.
4. **Term finished** (all paid + clearance confirmed): the dashboard says to wait for enrollment.
   The clearance can still be viewed and downloaded.
5. **The administrator opens enrollment** (Student Records → Enrollment period) for the 1st sem or 2nd sem.
6. **Next sign-in: Enroll.** The "Enroll in …" window opens by itself (there is also an Enroll button on the
   dashboard). Enrolling in a 1st sem moves the student up one year level.
7. After **4th Year · 2nd sem** is cleared, the dashboard says the 4 years are finished. The administrator
   archives the account (Student Records → Manage → Archive account). An archived student who signs in sees:
   "This account is archived because the 4 years are finished. Your records are kept."

**Student rules added November 22, 2026:**

- **Request Clearance → Purpose:** "Graduation" appears only for **4th Year** students. 1st to 3rd Year see only
  "End of term" and "Transfer".
- **Payments → Fee type:** a fee type disappears from the list once all its settlements in the current term are
  fully paid (Cleared), so only the fees left to pay are shown.
- **Payments closed:** when every settlement of the current term is fully paid, clicking Payments (the menu or
  any "Open Payments" link) shows the notice "Payments are closed" with the Cleared fees and the next step,
  instead of opening the panel. Payments open again after enrolling in the next term.

**History (4 years).** My Clearance → My settlements and Receipts each have a **Year and semester**
dropdown with all 8 terms:

| Term | What the student sees |
|---|---|
| Before they started using the system | "No records" |
| Earlier terms | History, read only (settlements, payments, the clearance to view and download) |
| Current term | The working view (pay, request clearance) |
| Later terms (My Clearance) | Locked: pop-up "You can't open … yet" |
| Later terms (Receipts) | "No records for … yet." (no pop-up) |

**Administrator tools (Student Records):** the Enrollment period card (open or close, for the 1st sem or 2nd sem),
the Current term column ("Finished: can enroll in …", "Finished all 4 years", "Account archived"),
and **Manage** for each student: change the current term (irregular students), archive or restore the account.

## 6. What the Administrator portal does now (from November 18, 2026)

- No **Office** drop-down and no **Signature** card in Settings. The account is simply "Administrator".
- The administrator has full access: verifies payments, confirms official receipts, reviews, edits and
  confirms clearance requests, returns requests, and sets the clearance request dates.
- No Dean-only check and no signature requirement. The clearance paper keeps an empty signature line for
  "Dean, College of Computer Studies", ready for the Signatories part.

### 6.1 Administrator Settings (from November 19, 2026)

Two tabs, **Profile** and **Security**:

- **Profile**
  - **Account overview**: photo (Change photo / Remove photo), name, "Administrator · Full access",
    Employee ID (MC-ADM-0001), Office (**Department Office**), Account created (Aug 5, 2026),
    Created by (System setup), Status (Active), and a note that the role cannot be changed here.
  - **Profile**: Full name, Institutional email (must end with @mabinicolleges.edu.ph; changing it asks
    for the current password), Contact number, Recovery email (must be different from the institutional
    email). Save profile.
  - **Notifications & preferences** (below the two cards): Email me when a new clearance request is
    submitted / a student uploads a payment receipt / someone signs in from a new device;
    Auto-logout when idle (Never, 5, 15 or 30 minutes); Theme (Light; Dark comes later).
    The emails are sent in a later phase.
- **Security**: **Change password** only (current password, new password with a strength meter and
  4 rules, confirm). Shows "Last changed ... days ago".
- Left out on purpose: Last login, Weekly summary email, Security checkup, Two-step verification,
  Passkey sign-in, and "Where you're signed in".

### 6.2 How the administrator opens the admin panel (from November 19, 2026)

The administrator signs in **privately**, apart from the students. The student main page
(`frontindex.html`) has no link to the admin pages.

| | Students | Administrator |
|---|---|---|
| Address (later phase) | `clearance.mabinicolleges.edu.ph` (public) | `192.168.10.5/admin` (campus network only) |
| Address (practice now) | `frontindex.html` | `admin-login.html` |
| Signs in with | Student ID number and password | Institutional email and password |

Steps (no two-step code):

1. **Type the address in Chrome** on a school computer: `192.168.10.5/admin` (practice: `admin-login.html`).
2. **Admin sign-in loads**: "Administrator access only · Restricted area". Enter the institutional email and
   password, then **Continue**. Wrong details show "Incorrect email or password."
3. **Admin dashboard**: the session and the admin role are checked, then the full admin panel opens.

Who can open it:

- **Allowed — inside the school network**: the admin office PC on the campus LAN or Wi-Fi. The sign-in loads normally.
- **Blocked — outside the school network**: from home or mobile data, the private IP cannot be reached
  ("This site can't be reached"). This is done by the campus server and firewall in the later phase, not by the web pages.
- **Blocked — a student account**: if a student enters their Student ID number on the admin sign-in, the page shows
  **"403 · Access denied. This account doesn't have administrator access. The attempt has been logged."**
  The attempt is saved in the history (type "security").

Account details:

- There is no ready-made administrator account. The first visit to `admin-login.html` shows **Register the
  administrator account** (full name, institutional email, Employee ID number, password). After that, the page
  always shows Sign in. The password can be changed in Settings > Security (the current password must be right).
- `admin-guard.js` (loaded at the top of `admin-dashboard.html`) sends anyone without an admin session to
  `admin-login.html`. Later phase: the Java back end checks the session and role on the server for every admin page.
- The session is saved only for **one browser tab** (`cc_admin_session` in sessionStorage). Opening the admin
  sign-in address **always** shows the sign-in form first (any earlier sign-in is ended), and a new tab or a
  reopened browser cannot open the dashboard without signing in. **Logout** ends it and
  opens the admin sign-in page. Auto-logout when idle also ends it.

### 6.3 Signatories: the Treasurer and the Dean (from November 22, 2026)

Agreed on November 22, 2026: there are **two signatories**. Each has their own private sign-in and dashboard,
like the administrator.

| | Treasurer (CCS Student Council) | Dean (College of Computer Studies) |
|---|---|---|
| Job | Confirms (or returns) each student's **payments** for the settlements | Reviews and **signs** each clearance request with their signature |
| Private page (practice) | `treasurer-login.html` → `treasurer-dashboard.html` | `dean-login.html` → `dean-dashboard.html` |
| Private address (later) | `192.168.10.5/treasurer` (campus network only) | `192.168.10.5/dean` (campus network only) |
| Register (first time only) | Student ID number, Name of the student, New password, Confirm password → **Registered Account** | Name of the Dean, Department ID number, Create password, Confirm password → **Registered Account** |
| Sign in (after registering, always) | Student ID number and password | Department ID number and password |
| Panels | Dashboard, Payments, Settings, Logout | Dashboard, Clearance, Settings, Logout |

Sign-in rules (copied from the administrator): registering opens the dashboard; Logout and every new visit show the
Sign in form (the register form never appears again once the account exists); opening the sign-in page ends any
earlier sign-in; the session lasts for one browser tab; opening a dashboard without signing in goes to its sign-in page.

**The full flow:**

1. **Student** pays the settlements of the term.
2. **Treasurer** confirms each payment (its official receipt is issued and it counts toward the settlements), or
   returns it with a reason. The administrator monitors the same payments.
3. When all the term's settlements are paid and confirmed, the **student requests the clearance**.
4. **Dean** reviews it, edits the details, places the saved signature (it appears by itself and can be dragged
   anywhere on the paper, resized or removed) and **signs** it, or returns it with a reason.
   A clearance cannot be signed without the Dean's signature (uploaded in the Dean's Settings, background removed).
5. **Administrator** checks the signed clearance and presses **Release** (Clearance Management → Signed tab).
6. **Student** is notified and downloads the clearance signed by the Dean (stamp "CLEARED", the Dean's name and signature).

**Signatory Settings (November 22, 2026):** the details are read only, like the student's "Student details"
(no Save profile button):

- Treasurer details: Full name, Student ID number, Position (Treasurer), Organization (CCS Student Council),
  Handles (students' payments and settlements), Account created.
- Dean details: Full name, Department ID number, Position (Dean), Department (College of Computer Studies),
  Signs (student clearances), Account created.
- To change them: remove the account and register again.

**Remove account** (for handing the role to the next Treasurer or Dean): asks for the password, then removes the
account (and the Dean's saved signature), signs out and opens the Register form. The records stay, because they
belong to the students and the school: confirmed payments, official receipts (they still show who confirmed them)
and signed clearances (they keep the Dean's name and signature). Unsigned drafts lose the removed Dean's signature.

Clearance status: Waiting for the Dean → Signed by the Dean (waiting for release) → Clearance confirmed (released),
or Returned. The administrator no longer edits or confirms clearances; the Dean signs them and the administrator releases them.

### 6.4 Clearance request dates and the semester now (from November 23, 2026)

The connection of the three layers: **Admin → Student → Dean → Admin → Student**.

1. **Admin → Student.** The administrator sets the clearance request date in Clearance Management. One date
   per semester, the same for every year level (1st to 4th Year).
2. The student's **Request Clearance** button (My Clearance) opens only when **all** of these are true:
   - every settlement of the student's current term is paid, and no payment is waiting for the Treasurer;
   - the administrator's date for that semester has come.
   Paying early does not open it early: the student waits for the date. A student who has not paid
   everything cannot request, even after the date. When the administrator saves a date, the students in that
   semester get a notification with the exact date.
3. **Student → Dean.** The request goes to the Dean, who reviews it and signs it with the saved signature
   (or returns it with a reason).
4. **Dean → Admin.** The signed clearance appears in the administrator's "Signed" tab.
5. **Admin → Student.** The administrator releases it; the student views and downloads it.

**The semester now (safety against a wrong date):**

- The system keeps the semester the school is in now (`state.settings.schoolSem`), shown as
  "Semester now: 1st sem" on the Clearance request dates card.
- Only the semester now can be set. The other semester's date is locked.
- The semester changes only when the administrator opens the other semester's enrollment (Student Records).
  Before it changes, a pop-up asks "Start the 2nd sem?" and shows how many students have not finished the
  semester yet, by year level. Cancel keeps everything as it was.
- When the semester changes, the new semester's date starts empty, so an old date from last school year
  cannot open the requests early.
- Students who are late (still in the semester before) can still request with that semester's date once
  they finish paying.

**Fixed order of semesters (from November 23, 2026):** 1st sem → 2nd sem → next school year's 1st sem.

- In Student Records, the other semester in the "Enrollment for" drop-down is **locked** until the clearance
  requests of the semester now have opened (the administrator's own date in Clearance Management). The
  option shows "(opens after Dec 15, 2026)", or "(locked)" when no date is set yet.
- It does not wait for every student to finish, so a few unpaid students never block the whole school.
- A box under the card shows the readiness of all year levels: "Ready for the 2nd sem: 5 students. Not
  finished yet: 3 (1st Year: 1, 3rd Year: 2)", with a "Show them" link that filters the student table
  (status "Not finished (semester now)"). The table itself does not change when a semester is chosen.
- The "Start the 2nd sem?" pop-up still asks before the semester changes.

**Enrollment dates (from November 23, 2026):**

- Open enrollment asks for two dates: **Enrollment starts on** and **Enrollment ends on**. They are the same for
  every year level. The end date must be on or after the start date and cannot be in the past.
- Enrollment opens by itself on the start date and closes by itself after the end date. The status shows
  "Opens Dec 1, 2026", "Open until Dec 15, 2026", "Ended Dec 15, 2026" or "Closed".
- While a period is set, the button is **Change dates** and the semester drop-down is locked; **Close enrollment**
  ends it right away.
- When the semester changes, the dates are asked first, then the "Start the 2nd sem?" pop-up.
- Students who finished their term get a notification with the exact dates. Their dashboard shows
  "Enrollment for the 2nd sem is from … to …" before it opens, "Enrollment is open until …" while open, and
  "ended on …" after it ends.

### 6.5 The clearance paper (from November 23, 2026)

- The format follows the approved sample (without the school logo): MABINI COLLEGES, INC., Daet, Camarines Norte,
  STUDENT CLEARANCE, Academic Year; "This is to certify that", the student's name, Bachelor of Science in
  Computer Science, the year level in words (First Year to Fourth Year); the two certifying sentences;
  "Approved by:", the Dean's signature, the Dean's name and "College Dean".
- No certificate number (CC-2026-…) and no payments on the clearance. The student's payments are in the
  official receipts. The certificate number is also no longer shown to the student or in the notifications.
- The Dean's editor has only the Academic year and the signature. The date signed, purpose and semester are
  still saved with the record.
- Previews show "PREVIEW · NOT YET SIGNED" or "SIGNED · NOT YET RELEASED"; the released copy has no tag.

### 6.6 Payments & Receipts: semester filter (from November 24, 2026)

- The administrator keeps processing payments and receipts (Verify, Reject, Confirm) together with the
  Treasurer, because the administrator processes the students' data and updates their status.
- **One step, like the Treasurer (from November 24, 2026):** the separate "Receipt requests" page is removed.
  **Verify** shows the official receipt to check, then verifies the payment and sends the receipt in one step,
  so the payment counts toward the clearance right away. **Details** has "Check or edit receipt" (before it is
  sent) and "View official receipt" (after). Reject is unchanged.
- The Payments table has a **Semester** drop-down that starts on the semester now,
  plus the **Year level** drop-down (the year level of the term the payment was made in). A **Term** column
  shows the term of each payment.
- Fixed order: while the school is in the 1st sem, "2nd sem (locked)" cannot be chosen. In the 2nd sem, the
  1st sem stays open as the semester before.
- "Late: 2nd sem (n waiting)" appears only when a student who is still in the 2nd sem has a payment or a
  receipt waiting, so it is never hidden.
- Details, Verify and Reject sit side by side on one line.
- The Dean's Clearance panel and the administrator's Clearance Management have the same Semester and Year
  level drop-downs (same rule; "Late" shows requests still waiting from students in the 2nd sem). The Dean's
  Dashboard still lists every request waiting for the Dean's signature.
- The Treasurer's Payments panel has the same Semester and Year level drop-downs (same rule and "Late"
  option), and Confirm and Return sit side by side. The Treasurer has no separate Receipts panel: the
  Confirmed tab already lists every confirmed payment with View receipt. The Treasurer's Dashboard still
  lists every waiting payment.

### 6.7 Enrolling in the next semester (from November 24, 2026)

The same steps repeat for every term, 1st Year 1st sem up to 4th Year 2nd sem, for every student.

1. The student finishes the term: every settlement is paid and confirmed, and the clearance is released by the administrator.
2. The administrator opens enrollment for the next semester (Student Records, with the start and end dates).
3. When the student opens the dashboard, a pop-up says **"You are ready to proceed"** (for example, 3rd Year 1st sem to 3rd Year 2nd sem), with two buttons:
   - **Not now** closes it. The dashboard banner keeps a **Proceed to enrollment** button, and the pop-up shows again the next time the dashboard opens.
   - **Proceed to enrollment** signs the student out and opens the enrollment form on the main page.
4. The enrollment form asks for the **Student ID number** (filled in already), the **Year level and semester**, and the **Password**. The button is **Enroll**.
5. The system checks: the account exists and is not archived, the password is correct, the term is finished, enrollment is open today, and the chosen year level and semester is the student's next term. Any other choice shows "You can only enroll in …".
6. **Enroll** moves the student to the next term and opens the dashboard. My Clearance shows the new term's settlements; earlier clearances and receipts stay in My Clearance and Receipts.
7. While enrollment is open, the Sign in page also shows "Enrollment is open. Enroll for the next semester", so a student can enroll without signing in first.

When the Java server and database are running, the note at the top of every portal says **Live data** instead of Practice data.

### 6.8 Records never disappear when the semester changes (from November 24, 2026)

- Every Semester filter (administrator Clearance Management and Payments & Receipts, Dean Clearance, Treasurer Payments) has an **All semesters** choice.
- When the semester now changes, every Semester filter jumps to the new semester now instead of staying on the old choice.
- If the filter hides requests in the open tab, a yellow line says "1 request is in another semester and not shown here" with a **Show all semesters** button (administrator and Dean Clearance).
- Before the administrator opens the other semester's enrollment, the confirm box also counts the clearance requests that are not finished (waiting for the Dean or for Release) and says where to find them.
- If the administrator goes back to a semester by mistake, its clearance request date is kept when it was set in the last 4 months. An older date (last school year) is still cleared.
- Nothing is deleted: signed and released clearances stay in the records whatever the dates are.

### 6.9 Fixes before the defense (from November 24, 2026)

- **Newest data before every change.** Each portal reloads the newest data right before it saves anything, so a page that was open for a while (for example the administrator's) can no longer undo what another portal just did (for example the Dean's signature).
- **Student sign-in is required.** The student dashboard opens only for the student who signed in on that browser. Opening it directly, pressing Back after Logout, or an archived or removed account goes to the Sign in page. Logout and "Proceed to enrollment" really sign the student out.
- **Any computer.** Register has "Already have an account? Sign in" and Sign in has "New student? Register your account", so a student is never stuck on a computer someone else used.
- **Signatory account removed elsewhere.** If the Dean or Treasurer account is removed (or the data is reset) on another computer, the open page ends its session and goes to the sign-in page.
- **Philippine date.** The sample request date uses the local date, never the UTC date (which is one day behind before 8:00 AM).
- Tested: all menus, tabs and filters of the 4 portals with no errors; one student through all 8 terms (pay, verify, receipt, request, Dean sign, release, enroll); enrollment form; a stale administrator page saving after the Dean signed.

### 6.10 Fee Management (from November 24, 2026)

The administrator sets every settlement students pay, in **Fee Management** (admin menu).

- **Add a fee:** fee type (Department, Intrams, Expo or Graduation fee), description (optional), the **settlements** (one row each: the settlement name the administrator types, for example Department shirt, and its amount; **+ Add item** adds more rows), semester (1st or 2nd sem), who pays, and a payment deadline (optional). Each row becomes its own settlement in the student's My Clearance.
- **Who pays:** every year level, specific year levels, or specific students (chosen one by one, with search). Choosing a fee type fills in its usual semester: Department and Intrams fee = 1st sem; Expo fee = 2nd sem; Graduation fee = 2nd sem, 4th Year only. The administrator can change them.
- **Students see it right away** in My Clearance (My settlements) in their current term, and get a notification. Every fee must be paid before the student can request clearance.
- **Edit:** changing only the name, description or deadline edits the fee. Changing the amount, semester or who pays starts a new version from today: finished terms keep the old amount, and payments already made for it still count.
- **Remove / Restore:** a removed fee is no longer paid from now on. Finished terms keep it in their history; payments stay in the records. It can be restored.
- **Finished terms never change:** a fee added after a term's clearance was released does not count in that term.
- **Fees per year level:** a small table shows the total each year level pays in each semester.
- If a fee is added after a student already requested, the Release confirm box warns that not all settlements are paid.
- Database: the **settlements** table holds every fee (with status active, removed or replaced), and **settlement_students** lists the chosen students of a fee for specific students only.

### 6.11 Real data and Java for every role (from November 25, 2026)

- **Live data only.** With the Java server and Supabase running, every portal (Student, Administrator, Dean, Treasurer) reads and saves the same database. A brand-new database starts empty, with no sample records.
- **Clear sample data (start real data).** While the old sample records are still there, the administrator's Live data note has this button. After typing CLEAR, it removes all students (test accounts too), payments, receipts, clearance requests, history and notifications. It keeps the administrator account, the Treasurer and Dean accounts (with the Dean's signature) and the active fees. It cannot be undone, and the button disappears afterwards.
- **No reset for others.** In live mode the Student, Dean and Treasurer portals have no reset button, so no one can wipe the shared database.
- **Java reads the real tables for each role** (RoleController.java):
  - Student: /api/student/{Student ID number}: profile, payments, what each paid for, receipts, clearance requests, notifications
  - Treasurer: /api/treasurer/payments (add ?status=pending for the ones to confirm)
  - Dean: /api/dean/clearance-requests (add ?status=pending for the ones to sign)
  - Administrator: /api/admin/summary (dashboard numbers) and /api/admin/students
- Payments still go through the practice payment gateway (test mode). A real GCash/Maya/Land Bank gateway needs a merchant account and internet; that is for after the defense.

### 6.12 Pure live data, register first (from November 25, 2026)

- **No sample records anywhere.** The data module starts empty. A database saved in the older format (version 20,
  with the sample students) is cleared once, automatically, the first time a new page opens it: students, fees,
  payments, receipts, requests, history, notifications, and the administrator, Treasurer and Dean accounts.
- **Register first on every portal.** With no accounts in the database:
  - `admin-login.html`: Register the administrator account (then Sign in from the next visit)
  - `dean-login.html` and `treasurer-login.html`: Register your Dean / Treasurer account
  - `frontindex.html`: Register your Student Account (Sign in once this browser has a registered account)
- **Live only, on both addresses.** `127.0.0.1:5500` (Go Live, student pages) and `localhost:8080` (all pages) both
  read and save the Supabase database through the Java server. Nothing is saved in the browser. When the Java
  server cannot be reached, every page shows "The CloudClearance server is not running" with a Try again button.
- **Removed:** the Practice data banners, Reset practice data buttons, the student "Practice mode / View the portal
  as" card, the admin "Practice only" sign-in hint, the "Design preview only" notices, and the checkout's sandbox
  test controls.
- **Real password change for students** (My Account > Change password checks the current password and saves).
  The administrator's email change now checks the current password too.
- **Clear all records** (administrator only, type CLEAR): removes students, payments, receipts, requests, history
  and notifications; keeps the administrator, Treasurer and Dean accounts and the fees.
- **Payments** run in **Test mode** (a one-line note on the checkout page): there is no PayMongo merchant account,
  so no real money moves. The payment records themselves are real database records.
- Every page loads its files with `?v=21`, so browsers do not keep the older files.

### 6.13 After the defense (from November 30, 2026)

- **Student Notifications panel removed** (the instructor's request): no Notifications menu item, panel or badge
  on the student portal. The messages are still saved in the `student_notifications` table.
- **Two-step payment confirmation (restored):**
  1. The student pays. The settlement shows **Waiting for confirmation** (nothing left to pay, not yet counted).
  2. The **Treasurer** confirms the payment (Payments panel). It moves to the Treasurer's Confirmed tab as
     "Waiting for the administrator" and appears in the administrator's Payments & Receipts.
  3. The **administrator** gives the final confirmation (Payments & Receipts > Pending > **Confirm**): the official
     receipt is sent and the student's settlement becomes **Paid**. Only then is the fee Cleared and can the student
     request clearance.
- Payments & Receipts tabs: **Pending** (confirmed by the Treasurer, waiting for the administrator), **Confirmed**
  (final), **Unsettled** (rejected), **All** (also shows payments still with the Treasurer). The administrator cannot
  confirm a payment the Treasurer has not confirmed yet. Both can still return or reject a payment.
- Pages load their files with `?v=22`.

### 6.14 Student ID number typed at registration (from December 2, 2026)

- The Register form has a **Student ID number** field. The number is no longer generated by the system.
- **1st Year (new applicants):** the batch year is already in the field: the last 2 digits of the calendar year
  now (2026 = **26**; from January 2027 it is 27). The applicant types the other 4 digits (26 + 0001 = 260001).
- **Recommendation:** while the administrator's **1st sem enrollment** is open (from its start date to its end
  date), the form shows "Recommended for you: 260007" (the next free number after the highest one used in that
  batch) and puts 0007 as the placeholder. Before the start date, after the end date, or for another semester,
  no number is recommended.
- **2nd to 4th Year:** no batch year in front; the student types the whole 6-digit Student ID number the school gave them.
- A number already taken is refused ("This Student ID number is already taken. The next available one is
  260008."). The number becomes the student's permanent Student ID and shows in Profile & Settings.
- Form layout: Full name; Year level and Contact No. side by side; Student ID number; Password and Confirm password.
- Pages load their files with `?v=23`.

### 6.15 The Dean edits the clearance text (from December 2, 2026)

- In **Clearance > Review and sign > Edit and sign**, a **Clearance text** section shows whether the standard or the
  Dean's own wording is used. The text does not change until the Dean presses **Edit the clearance text**.
- The Dean can then change the opening line ("This is to certify that"), the first paragraph and the optional second
  paragraph. The preview follows every word. **Use the standard text** brings back the original wording.
- With **Use this text for the next clearances too** (ticked by default), the next clearances start with the new
  wording. A signed clearance keeps the wording it was signed with, so older clearances never change.
- Pages load their files with `?v=24`.

### 6.16 Audit Trail (administrator, from December 2, 2026)

- New menu item **Audit Trail** in the Administration Portal: every action in the system, newest first, showing
  **who** did it (name and role), **what** they did (action, category, details, the student it concerns) and
  **when** (date and time).
- Organized by role with tabs: **All roles, Administrator, Treasurer, Dean, Students**, each with its count.
  Filters: category (sign-in and security, accounts, payments, official receipts, clearance requests, signing and
  release, returned and rejected, enrollment, settings and fees), search words, and a From/To date range.
- Also recorded now: every sign-in, sign-out and failed sign-in of the administrator, the Treasurer, the Dean and
  students (failed ones are highlighted in red).
- Read-only: records cannot be edited or deleted, and **Clear all records** keeps the Audit Trail.
- **Download CSV** (opens in Excel) and **Print** the filtered records. The same records are in the `activity_log` table.
- **Sort by** switch: Newest first, Oldest first, Role (Administrator, Treasurer, Dean, Students), Done by (A to Z),
  Category (A to Z) or Student (A to Z). Inside each group the newest come first. The CSV follows the same order.
- Pages load their files with `?v=26`.

### 6.17 Clean Audit Trail reports and a simpler Dean text editor (December 6, 2026)

- **Audit Trail > Print or save as PDF** prints only the table of the role tab that is open (Date and time, Role,
  Done by, Action, Details, Student) with every matching record. The page title, the three counts, the description,
  the "Showing ... records" line and the browser's date, page title, link and page numbers at the page edges are not
  printed. In portrait the table fits the page width (no scroll bar) and long reports continue on the next page
  with the column names repeated.
- **Download CSV** is the same list as a spreadsheet file for Excel; the printable report is the PDF.
- **Dean > Edit the clearance text:** only "Opening line" and one **Edit text** box (the whole wording after the
  student's name, program and year; a blank line starts a new paragraph). The second paragraph box, "Use this text
  for the next clearances too", Done and "Use the standard text" were removed. The wording is saved with Save
  draft or Sign clearance, and after signing, the next clearances start with that wording.
- Pages load their files with `?v=27`.

### 6.18 No "Live data" note (December 8, 2026)

- The yellow "Live data. Records are saved ..." note at the top of the Student, Dean, Treasurer and Administrator
  pages was removed: the system always works with live data.
- **Clear all records** (administrator) moved from that note to **Settings > Security**, with the same CLEAR check.
- Pages load their files with `?v=28`.

## 7. Saved for later (not started)

- **REMINDER — Dark theme**: Settings > Profile > Notifications & preferences > Theme has only "Light"
  for now ("Dark (coming later)" cannot be chosen). Build the Dark theme **after** the system is finalized,
  once all the additions, changes and removals from the groupmates are done.
- **Signatories**: done on November 22, 2026 (see 6.3). The office list in section 2 stays saved in case
  more signatories are added later.
- **CCS Student Council** role: council members sign in on the student side and help handle the
  Department fee and Intrams fee.
- Later phases: Supabase database and Java Spring Boot.
