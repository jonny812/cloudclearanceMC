/* ==========================================================
   CloudClearance MC - shared live data
   (used by the Student, Administrator, Treasurer and Dean portals)
   ----------------------------------------------------------
   Every record is read from and saved to the Supabase database
   through the Java Spring Boot server (/api/state). All portals
   share the same data: a request a student sends appears for the
   Dean and the administrator, a payment the Treasurer confirms
   appears for the student, and so on. There are no sample
   records: the system starts empty and every account and record
   comes from real use.
   ========================================================== */

var CCData = (function () {
  "use strict";

  var KEY = "cc_live_data";
  // The data format. A database saved with an older format (the one with sample records) is
  // cleared once and starts empty, so the system holds only real records.
  var VERSION = 21;
  var DEPTS = ["Library", "Cashier", "Guidance", "Property Custodian", "Department Chair", "Registrar"];
  // Every office of the school. The Administrator portal no longer uses them (no Office choice);
  // they are kept for the Signatories part (see system-mechanics-notes.md).
  var OFFICES = DEPTS.concat(["Dean", "IT/MIS"]);

  // The two semesters of a school year. Each settlement belongs to one of them:
  // 1st sem: Department fee and Intrams fee. 2nd sem: Expo fee (and Graduation fee for 4th Year).
  var SEMS = [1, 2];
  var SEM_LABEL = { 1: "1st sem", 2: "2nd sem" };
  var SEM_NAME = { 1: "First Semester", 2: "Second Semester" };

  // Payment methods a student can choose
  var METHODS = { "GCash": "GCash", "Maya": "Maya", "Land Bank": "Land Bank" };

  var STAFF = {
    "Library": "Library Staff",
    "Cashier": "Cashier Staff",
    "Guidance": "Guidance Staff",
    "Property Custodian": "Property Custodian Staff",
    "Department Chair": "Department Chair Staff",
    "Registrar": "Registrar Staff"
  };

  var state = null;

  /* ---------- The starting data (empty: every record comes from real use) ---------- */

  // A date in this computer's own time zone, as YYYY-MM-DD (daysFromToday: 0 = today, -1 = yesterday)
  function localDate(daysFromToday) {
    var d = new Date();
    d.setDate(d.getDate() + (daysFromToday || 0));
    return d.getFullYear() + "-" + ("0" + (d.getMonth() + 1)).slice(-2) + "-" + ("0" + d.getDate()).slice(-2);
  }

  // The administrator account (Settings > Profile). Empty until the administrator registers on
  // admin-login.html (the first visit shows "Register the administrator account").
  function meDefaults() {
    return {
      registered: false,
      name: "",
      email: "",
      dept: "Administrator",
      employeeId: "",
      office: "College of Computer Studies",
      created: "",
      createdBy: "",
      status: "active",
      contact: "",
      recoveryEmail: "",
      photo: null,                    // a small picture (data URL) from "Change photo"
      password: "",                   // saved in the database through the Java server
      passwordChanged: "",            // shown as "Last changed ... days ago" in Settings > Security
      // Settings > Profile > Notifications & preferences
      prefs: { emailNewRequest: true, emailReceipt: true, emailNewDevice: true, autoLogout: "never", theme: "light" }
    };
  }

  // A new system: no records at all
  function seed() {
    return cleanState();
  }

  /* ---------- Saving and loading ---------- */
  // LIVE DATA ONLY: all the data is read from and saved to the Supabase database through the Java
  // Spring Boot server's /api/state address, so every portal and every computer shares the same records.
  // Nothing is kept in the browser. When the Java server cannot be reached, the page shows
  // "The CloudClearance server is not running" and does not work until the server is started.

  // The Java server's address. Opened from the Java server itself (port 8080): the same address.
  // Opened another way (VS Code "Go Live" on port 5500, or a double-clicked file): the Java server on
  // port 8080 of the same computer, so those pages share the same live data too.
  var API = (location.port === "8080")
    ? "api/state"
    : (/^https?:$/.test(location.protocol) ? location.protocol + "//" + location.hostname : "http://localhost") + ":8080/api/state";
  var remote = null;          // true = the Java server answered; false = no server (the page is blocked)
  var remoteVersion = 0;      // the database version this page last saw

  // One request to the Java server. It waits for the answer, so the rest of the code stays the same.
  function serverCall(method, url, body) {
    try {
      var xhr = new XMLHttpRequest();
      xhr.open(method, url, false);
      if (body != null) xhr.setRequestHeader("Content-Type", "application/json");
      xhr.send(body);
      return xhr;
    } catch (e) { return null; }
  }

  function serverReady() {
    if (remote === null) {
      var x = serverCall("GET", API + "/version");
      remote = !!(x && x.status === 200 && /"version"/.test(x.responseText));
    }
    return remote;
  }

  function save() {
    if (serverReady()) {
      var x = serverCall("PUT", API, JSON.stringify(state));
      if (x && x.status === 200) {
        try { remoteVersion = JSON.parse(x.responseText).version; } catch (e) { /* keep the old version */ }
        return;
      }
      alert("The data could not be saved to the server. Check that the Java server and Supabase are running, then try again.");
    }
    // No server: nothing is saved (the page shows that the server is not running)
  }

  function readSaved() {
    if (serverReady()) {
      var x = serverCall("GET", API);
      if (x && x.status === 200 && x.responseText) {
        try {
          var answer = JSON.parse(x.responseText);
          remoteVersion = answer.version || 0;
          return answer.data ? (typeof answer.data === "string" ? answer.data : JSON.stringify(answer.data)) : null;
        } catch (e) { return null; }
      }
      return null;
    }
    return null;
  }

  // Live updates between computers: every 3 seconds the page asks the server for the data version.
  // When another computer saved something, the page reloads the data and redraws itself (the pages
  // already listen for the same "storage" signal that the browser sends between tabs).
  function startLiveSync() {
    if (!serverReady()) return;
    setInterval(function () {
      var x = new XMLHttpRequest();
      x.open("GET", API + "/version", true);
      x.onload = function () {
        try {
          var v = JSON.parse(x.responseText).version;
          if (v !== remoteVersion) {
            remoteVersion = v;
            window.dispatchEvent(new StorageEvent("storage", { key: KEY }));
          }
        } catch (e) { /* ignore */ }
      };
      x.send();
    }, 3000);
  }

  function load() {
    if (!serverReady()) {
      // No Java server: an empty, unsaved copy so the page can draw behind the "server is not running" notice
      state = cleanState();
      showServerDown();
      return state;
    }
    var raw = readSaved();
    state = null;
    if (raw) {
      try { state = JSON.parse(raw); } catch (e) { state = null; }
    }
    if (state && state.version > VERSION) {
      // This browser still has an older copy of the pages: it must not overwrite the newer data
      showServerDown("old");
      return state;
    }
    if (!state || state.version !== VERSION) {
      // A new database, or one saved with the older format (sample records): it starts empty
      state = cleanState();
      save();
    }
    // Adds any account detail that the saved data does not have yet (keeps the rest of the data)
    var defaults = meDefaults(), added = false;
    Object.keys(defaults).forEach(function (k) {
      if (state.me[k] === undefined) { state.me[k] = defaults[k]; added = true; }
    });
    // The two signatories (Treasurer and Dean): no account until each one registers
    if (!state.signatories) { state.signatories = { treasurer: null, dean: null }; added = true; }
    if (state.settings.schoolSem !== 1 && state.settings.schoolSem !== 2) { state.settings.schoolSem = 1; added = true; }
    if (added) save();
    return state;
  }

  // A full-page notice when the Java server (and so the database) cannot be reached.
  // kind "old": the page files in this browser are older than the data (press Ctrl+F5).
  function showServerDown(kind) {
    if (typeof document === "undefined") return;
    function draw() {
      if (document.getElementById("cc-server-down")) return;
      var box = document.createElement("div");
      box.id = "cc-server-down";
      box.setAttribute("role", "alertdialog");
      box.setAttribute("aria-modal", "true");
      box.style.cssText = "position:fixed;inset:0;z-index:99999;display:flex;align-items:center;justify-content:center;" +
        "padding:16px;background:rgba(15,39,66,.92);font-family:inherit";
      var title = kind === "old" ? "Please reload this page" : "The CloudClearance server is not running";
      var text = kind === "old"
        ? "This browser still has an older copy of the CloudClearance pages. Press <strong>Ctrl + F5</strong> to load the newest version."
        : "CloudClearance MC works only with live data from the database. Start Docker (Supabase) and the Java server " +
          "(<code>./mvnw spring-boot:run</code> in the cloudclearance-server folder), then press Try again.";
      box.innerHTML = '<div style="max-width:460px;width:100%;background:#fff;border-radius:14px;padding:28px 24px;color:#0f2742;' +
        'box-shadow:0 20px 50px rgba(0,0,0,.3)"><h2 style="margin:0 0 10px;font-size:1.3rem">' + title + "</h2>" +
        '<p style="margin:0 0 18px;line-height:1.55;color:#44546a">' + text + "</p>" +
        '<button type="button" style="border:0;border-radius:10px;padding:12px 18px;font:inherit;font-weight:700;' +
        'background:#e0a82e;color:#0f2742;cursor:pointer" onclick="location.reload()">Try again</button></div>';
      document.body.appendChild(box);
    }
    if (document.body) draw();
    else document.addEventListener("DOMContentLoaded", draw);
  }

  // "Clear all records" (administrator only)
  function reset() {
    return startRealData();
  }

  /* ---------- A clean system ----------
     A new database starts empty: no administrator, Treasurer or Dean account (each one registers
     on their own page), no students, fees, payments, receipts, clearance requests, history or
     notifications. Every record is made by real use: the administrator registers and sets the fees;
     the Treasurer and Dean register; students register, pay and request; the Treasurer confirms;
     the Dean signs; the administrator releases.
     keep (optional, used by "Clear all records"): the accounts and fees to keep. */
  function cleanState(keep) {
    keep = keep || {};
    var fees = (keep.settlements || []).filter(function (f) { return !f.removed; }).map(function (f) {
      // The kept fees start fresh (no history of older versions)
      return { id: f.id, feeType: f.feeType, name: f.name, description: f.description || "", amount: f.amount, sem: f.sem || 1,
        years: f.years || null, studentIds: null, deadline: f.deadline || "", created: f.created || "", removed: null, replaces: [] };
    });
    // The Audit Trail is never cleared: "Clear all records" keeps it and adds one more record
    var logs = (keep.logs || []).slice();
    if (keep.me) logs.push({ id: logs.reduce(function (m, l) { return Math.max(m, l.id); }, 0) + 1, time: new Date().toISOString(), actor: keep.me.name, dept: "Administrator", type: "settings",
      action: "All records cleared", detail: "Students, payments, receipts, requests and notifications were cleared. Accounts, fees and the Audit Trail were kept.", studentId: null });
    return {
      version: VERSION,
      me: keep.me || meDefaults(),
      signatories: keep.signatories || { treasurer: null, dean: null },
      studentMe: null,
      settings: { requestOpen: { 1: "", 2: "" }, enrollment: { open: false, sem: 2 }, schoolSem: 1 },
      nextCert: 1,
      students: [],
      requests: [],
      settlements: fees,
      payments: [],
      officialReceipts: [],
      users: [],
      logs: logs,
      notifications: [],
      studentNotifications: []
    };
  }

  // The administrator clears every record (Clear all records) and keeps the accounts and fees.
  // It cannot be undone.
  function startRealData() {
    state = cleanState({ me: state.me, signatories: state.signatories, settlements: state.settlements, logs: state.logs });
    save();
    return state;
  }

  // True when there are records that "Clear all records" would remove
  function hasSampleData() {
    return state.students.length > 0 || state.payments.length > 0 || state.requests.length > 0 || state.logs.length > 1;
  }

  /* ---------- Administrator account (first visit: Register) ---------- */

  function adminRegistered() {
    return !!(state.me && state.me.registered && state.me.email && state.me.password);
  }

  // Creates the one administrator account. Returns false when one is already registered.
  function registerAdmin(data) {
    if (adminRegistered()) return false;
    var me = meDefaults();
    me.registered = true;
    me.name = data.name;
    me.email = data.email;
    me.employeeId = data.employeeId || "";
    me.contact = data.contact || "";
    me.password = data.password;
    me.created = localDate(0);
    me.createdBy = "Registered on the administrator page";
    me.passwordChanged = localDate(0);
    state.me = me;
    try {
      sessionStorage.setItem(ADMIN_SESSION_KEY, JSON.stringify({ email: me.email, role: "admin", signedIn: new Date().toISOString() }));
    } catch (e) { /* storage unavailable */ }
    addLog("account", "Administrator registered", me.name + " (" + me.email + ") registered the administrator account.");
    save();
    return true;
  }

  /* ---------- Student numbers ---------- */
  // A student number has 6 digits: the first 2 are the batch year (26 for 2026),
  // the last 4 are the sequence in that batch (0001, 0002, ...). Example: 260001.

  function validStudentNumber(value) {
    var text = String(value || "");
    if (!/^\d{6}$/.test(text)) return false;
    var batch = parseInt(text.slice(0, 2), 10);
    var thisYear = new Date().getFullYear() % 100;
    return batch <= thisYear && text.slice(2) !== "0000";
  }

  // The next number in a batch, for example 260003 after 260001 and 260002.
  function nextStudentNumber(batchYear) {
    var batch = ("0" + ((batchYear || new Date().getFullYear()) % 100)).slice(-2);
    var last = 0;
    state.students.forEach(function (s) {
      if (s.number.slice(0, 2) === batch) last = Math.max(last, parseInt(s.number.slice(2), 10));
    });
    return batch + ("000" + (last + 1)).slice(-4);
  }

  /* ---------- Lookups ---------- */

  function student(id) {
    for (var i = 0; i < state.students.length; i++) {
      if (state.students[i].id === id) return state.students[i];
    }
    return null;
  }

  /* ---------- Terms: the 8 semesters of the 4 years ---------- */
  // A term is one semester of one year level, numbered in order:
  //   1 = 1st Year · 1st sem, 2 = 1st Year · 2nd sem, 3 = 2nd Year · 1st sem, ... 8 = 4th Year · 2nd sem.
  // Each student has a current term (stu.term) and the term they started in (stu.startTerm).
  // Every payment (p.term) and clearance request (req.term) belongs to the term it was made in,
  // so the settlements of each term are counted apart and kept as the student's history.

  var YEARS = ["1st Year", "2nd Year", "3rd Year", "4th Year"];
  var LAST_TERM = 8;

  function termYear(t) { return Math.ceil(t / 2); }                 // 1 to 4
  function termSem(t) { return t % 2 === 1 ? 1 : 2; }              // 1 or 2
  function termYearLabel(t) { return YEARS[termYear(t) - 1]; }      // "1st Year" ...
  function termLabel(t) { return termYearLabel(t) + " · " + SEM_LABEL[termSem(t)]; }   // "1st Year · 1st sem"
  function firstTermOf(yearLabel) { return YEARS.indexOf(yearLabel) * 2 + 1; }
  function currentTerm(studentId) { var s = student(studentId); return s ? s.term : 1; }

  // The clearance request of a student for one term (left out = the student's current term)
  function requestOf(studentId, term) {
    if (term == null) term = currentTerm(studentId);
    for (var i = 0; i < state.requests.length; i++) {
      var r = state.requests[i];
      if (r.studentId === studentId && r.term === term) return r;
    }
    return null;
  }

  // A term is finished when all its settlements are paid AND its clearance is confirmed
  function termDone(studentId, t) {
    var req = requestOf(studentId, t);
    return settlementSummary(studentId, t).allPaid && !!req && req.status === "confirmed";
  }

  // How a term looks to the student: "before" (before they used the system), "past" (finished,
  // read only), "current" (where they are now) or "future" (locked)
  function termState(studentId, t) {
    var s = student(studentId);
    if (t < s.startTerm) return "before";
    if (t < s.term) return "past";
    if (t === s.term) return "current";
    return "future";
  }

  /* ---------- Enrollment (opened by the administrator) ---------- */
  // The administrator opens the enrollment period for the 1st sem or the 2nd sem. A student whose
  // current term is finished then enrolls in the next term on their next sign-in, with the same
  // Student ID and password. Enrolling in a 1st sem moves the student up one year level.

  function enrollment() {
    return state.settings.enrollment || { open: false, sem: 2 };
  }

  // Fixed order (1st sem, then 2nd sem, then the next 1st sem): the other semester stays locked until
  // the clearance requests of the semester now have opened (the administrator's own date), so the
  // semester cannot end before students could request. A few unfinished students never block it.
  // Returns { ok, date, ready, late }: ready = students who finished the semester now (any year level).
  function canStartSem(sem) {
    var now = schoolSem();
    var date = requestOpenDate(now);
    var ready = state.students.filter(function (s) {
      return s.status !== "archived" && termSem(s.term) === now && termDone(s.id, s.term);
    }).length;
    return { ok: sem === now || (!!date && requestsOpen(now)), date: date, ready: ready, late: unfinishedIn(now) };
  }

  // Where the enrollment period is today: "closed" (not set), "scheduled" (before the start date),
  // "open" (from the start date to the end date) or "ended" (after the end date)
  function enrollPhase() {
    var e = enrollment();
    if (!e.open) return "closed";
    if (!e.start || !e.end) return "open";          // older saved data without dates
    var today = localDate(0);
    if (today < e.start) return "scheduled";
    if (today > e.end) return "ended";
    return "open";
  }

  // The administrator sets the enrollment period of a semester: a start date and an end date, the same
  // for every year level. Closing (open = false) ends it right away. Returns false when not allowed.
  function setEnrollment(open, sem, start, end) {
    if (open && !canStartSem(sem).ok) return false;
    if (open && (!start || !end || end < start || end < localDate(0))) return false;
    var before = enrollment();
    state.settings.enrollment = open
      ? { open: true, sem: sem, start: start, end: end, changed: new Date().toISOString() }
      : { open: false, sem: sem, start: before.start || "", end: before.end || "", changed: new Date().toISOString() };
    // Opening the other semester's enrollment starts that semester for the whole school: its
    // clearance request date starts empty, so an old date (from last school year) cannot open it early.
    if (open && sem !== schoolSem()) {
      state.settings.schoolSem = sem;
      if (!state.settings.requestOpen) state.settings.requestOpen = {};
      // A date set in the last 4 months belongs to this school year (the administrator went back by
      // mistake), so it is kept. An older date (last school year) is cleared so it cannot open requests early.
      var old = state.settings.requestOpen[sem] || "";
      var keep = old && old >= localDate(-120);
      if (!keep) state.settings.requestOpen[sem] = "";
      addLog("settings", "Semester changed", "The school is now in the " + SEM_LABEL[sem] + "." +
        (keep ? " Its clearance request date (" + dateText(old) + ") is kept." : " Its clearance request date must be set again."));
    }
    var period = open ? dateText(start) + " to " + dateText(end) : "";
    addLog("enrollment", open ? "Enrollment period set" : "Enrollment closed",
      open ? "Enrollment for the " + SEM_LABEL[sem] + ": " + period + "." : "Enrollment is closed.");
    if (open) {
      // Tell every student (all year levels) who finished their term and enrolls in this semester
      state.students.forEach(function (s) {
        if (s.status !== "archived" && s.term < LAST_TERM && termDone(s.id, s.term) && termSem(s.term + 1) === sem)
          addStudentNotification(s.id, "Enrollment for the " + SEM_LABEL[sem] + " is from " + period + ". Sign in during these dates and enroll in " + termLabel(s.term + 1) + ".");
      });
    }
    save();
    return true;
  }

  // Can the student enroll now? Returns { can, next, reason }:
  // reason = "archived", "last" (finished all 4 years), "not-finished", "closed" (not set, not started yet
  // or ended: see enrollPhase), "other-sem" or "ok"
  function enrollStatus(studentId) {
    var s = student(studentId);
    var next = s.term + 1;
    var e = enrollment();
    if (s.status === "archived") return { can: false, next: next, reason: "archived" };
    if (!termDone(studentId, s.term)) return { can: false, next: next, reason: "not-finished" };
    if (s.term >= LAST_TERM) return { can: false, next: null, reason: "last" };
    if (enrollPhase() !== "open") return { can: false, next: next, reason: "closed" };
    if (e.sem !== termSem(next)) return { can: false, next: next, reason: "other-sem" };
    return { can: true, next: next, reason: "ok" };
  }

  function enroll(studentId) {
    var st = enrollStatus(studentId);
    if (!st.can) return null;
    var s = student(studentId);
    var was = termLabel(s.term);
    s.term = st.next;
    s.year = termYearLabel(s.term);
    addLog("enrollment", "Student enrolled", s.name + " (" + s.number + ") enrolled in " + termLabel(s.term) + ".", s.id, s.name, "Student", { before: was, after: termLabel(s.term) });
    addNotification(s.name + " enrolled in " + termLabel(s.term) + ".", "students");
    addStudentNotification(s.id, "You are enrolled in " + termLabel(s.term) + ". Your settlements for this term are in My Clearance.");
    save();
    return s;
  }

  // Only the administrator changes a student's term (for example, an irregular student)
  function setStudentTerm(studentId, t) {
    var s = student(studentId);
    if (!s || t < 1 || t > LAST_TERM) return null;
    var was = termLabel(s.term);
    s.term = t;
    if (t < s.startTerm) s.startTerm = t;
    s.year = termYearLabel(t);
    addLog("enrollment", "Term changed", s.name + " (" + s.number + ") was moved to " + termLabel(t) + ".", s.id, null, null, { before: was, after: termLabel(t) });
    addStudentNotification(s.id, "The administrator moved you to " + termLabel(t) + ".");
    save();
    return s;
  }

  // Archive = the account is deactivated: the student can no longer sign in, but every record stays
  function archiveStudent(studentId) {
    var s = student(studentId);
    if (!s) return null;
    s.status = "archived";
    s.archived = new Date().toISOString();
    addLog("account", "Student archived", s.name + " (" + s.number + ") was archived. The records are kept.", s.id, null, null, { before: "Active", after: "Archived" });
    save();
    return s;
  }

  function restoreStudent(studentId) {
    var s = student(studentId);
    if (!s) return null;
    s.status = "active";
    s.archived = null;
    addLog("account", "Student restored", s.name + " (" + s.number + ") can sign in again.", s.id, null, null, { before: "Archived", after: "Active" });
    save();
    return s;
  }

  // The semester the school is in now (1 or 2)
  function schoolSem() {
    return state.settings.schoolSem === 2 ? 2 : 1;
  }

  // Students in a semester who have not finished it yet (active accounts only), by year level
  function unfinishedIn(sem) {
    var list = state.students.filter(function (s) {
      return s.status !== "archived" && termSem(s.term) === sem && !termDone(s.id, s.term);
    });
    var byYear = {};
    list.forEach(function (s) { var y = termYearLabel(s.term); byYear[y] = (byYear[y] || 0) + 1; });
    return { count: list.length, byYear: byYear };
  }

  // The date the administrator set for students to start requesting clearance ("" = not set yet).
  // It is the same for every year level in that semester.
  function requestOpenDate(sem) {
    var dates = state.settings.requestOpen || {};
    return dates[sem] || "";
  }

  // The semester now: open once its date has come. The semester before: its date was already reached
  // during that semester, so students who are late (still in it) can still request.
  function requestsOpen(sem) {
    var date = requestOpenDate(sem);
    if (!date) return false;
    if (sem !== schoolSem()) return true;
    var d = new Date();
    var today = d.getFullYear() + "-" + ("0" + (d.getMonth() + 1)).slice(-2) + "-" + ("0" + d.getDate()).slice(-2);
    return today >= date;
  }

  // The administrator sets the request date of a semester
  // Only the semester the school is in now can be set (the other one is locked).
  function saveRequestDate(sem, date) {
    if (sem !== schoolSem()) return false;
    if (!state.settings.requestOpen) state.settings.requestOpen = {};
    var before = state.settings.requestOpen[sem] || "";
    date = date || "";
    if (date === before) return true;
    state.settings.requestOpen[sem] = date;
    addLog("settings", "Clearance request date set", SEM_LABEL[sem] + ": " + (date || "not set"), null, null, null,
      { before: before ? dateText(before) : "Not set", after: date ? dateText(date) : "Not set" });
    // Tell the students in this semester (every year level) the exact date
    if (date) {
      var shown = new Date(date + "T00:00:00").toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
      state.students.forEach(function (s) {
        if (s.status !== "archived" && termSem(s.term) === sem) addStudentNotification(s.id, "Clearance requests for the " + SEM_LABEL[sem] + " open on " + shown + ". Pay all your settlements before then.");
      });
    }
    save();
    return true;
  }

  function requestStatus(req) {
    if (req.status === "confirmed") return "Cleared";
    if (req.status === "signed") return "Signed";
    if (req.status === "returned") return "Rejected";
    if (req.status === "pending") return "Pending";
    var approved = 0;
    var rejected = 0;
    req.items.forEach(function (it) {
      if (it.status === "approved") approved++;
      if (it.status === "rejected") rejected++;
    });
    if (rejected) return "Rejected";
    if (approved === req.items.length) return "Cleared";
    return "Pending";
  }

  function waitingOn(req) {
    for (var i = 0; i < req.items.length; i++) {
      if (req.items[i].status !== "approved") return req.items[i].dept;
    }
    return null;
  }

  function nextId(list) {
    var max = 0;
    list.forEach(function (x) { if (x.id > max) max = x.id; });
    return max + 1;
  }

  /* ---------- Shared helpers (each one is saved by the action that calls it) ---------- */

  // actor/dept default to the signed-in administrator
  /* ---------- Audit Trail ----------
     Every record answers: WHO (actor and role), WHAT (action, details, and the value before and after
     a change), WHEN (date and time), WHERE (the portal and the browser and device used) and WHY (the
     reason, when one was given). Each record is chained to the one before it with a fingerprint
     (hash), so a record changed or deleted outside the system shows up as "changed" in the Audit Trail. */

  // A short fingerprint of a text (cyrb53: the same text always gives the same fingerprint)
  function fingerprint(str) {
    var h1 = 0xdeadbeef, h2 = 0x41c6ce57;
    for (var i = 0; i < str.length; i++) {
      var ch = str.charCodeAt(i);
      h1 = Math.imul(h1 ^ ch, 2654435761);
      h2 = Math.imul(h2 ^ ch, 1597334677);
    }
    h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
    h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
    return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(16);
  }

  // What a record's fingerprint is made of: everything except the fingerprint itself
  function logContent(l) {
    return [l.id, l.time, l.actor, l.dept, l.type, l.action, l.detail, l.studentId, l.before, l.after, l.reason, l.where, l.device, l.prev].join("|");
  }

  // Where the action came from: the portal (page) and the browser and device
  function logWhere() {
    if (typeof location === "undefined") return { where: "", device: "" };
    var page = location.pathname.split("/").pop() || "frontindex.html";
    var portal = /^admin/.test(page) ? "Administrator portal" : /^dean/.test(page) ? "Dean portal" : /^treasurer/.test(page) ? "Treasurer portal"
      : /payment/.test(page) ? "Payment page" : "Student portal";
    var ua = typeof navigator !== "undefined" ? navigator.userAgent : "";
    var browser = /Edg\//.test(ua) ? "Edge" : /OPR\//.test(ua) ? "Opera" : /Chrome\//.test(ua) ? "Chrome" : /Firefox\//.test(ua) ? "Firefox" : /Safari\//.test(ua) ? "Safari" : "Browser";
    var os = /Windows/.test(ua) ? "Windows" : /Android/.test(ua) ? "Android" : /iPhone|iPad/.test(ua) ? "iPhone/iPad" : /Mac OS/.test(ua) ? "Mac" : /Linux/.test(ua) ? "Linux" : "";
    return { where: portal + " (" + location.host + ")", device: browser + (os ? " on " + os : "") };
  }

  // change (optional): { before, after, reason }
  function addLog(type, action, detail, studentId, actor, dept, change) {
    change = change || {};
    var last = state.logs.length ? state.logs[state.logs.length - 1] : null;
    var w = logWhere();
    var log = {
      id: nextId(state.logs),
      time: new Date().toISOString(),
      actor: actor || state.me.name,
      dept: dept || state.me.dept,
      type: type,
      action: action,
      detail: detail,
      studentId: studentId || null,
      before: change.before != null ? String(change.before) : "",
      after: change.after != null ? String(change.after) : "",
      reason: change.reason ? String(change.reason) : "",
      where: w.where,
      device: w.device,
      prev: last && last.hash ? last.hash : ""
    };
    log.hash = fingerprint(logContent(log));
    state.logs.push(log);
  }

  // Checks the chain of fingerprints. Returns { checked, changed: [ids of records changed outside the system] }
  function verifyAuditTrail() {
    var changed = [], checked = 0, prevHash = null;
    state.logs.forEach(function (l) {
      if (!l.hash) { prevHash = null; return; }        // older records (before the Audit Trail) have no fingerprint
      checked++;
      var bad = fingerprint(logContent(l)) !== l.hash || (prevHash !== null && l.prev !== prevHash);
      if (bad) changed.push(l.id);
      prevHash = l.hash;
    });
    return { checked: checked, changed: changed };
  }

  // link (optional) tells the Administrator portal where to go when the message is clicked: "payments" or "receipts"
  function addNotification(text, link) {
    state.notifications.push({
      id: nextId(state.notifications),
      time: new Date().toISOString(),
      text: text,
      read: false,
      link: link || ""
    });
  }

  function addStudentNotification(studentId, text) {
    state.studentNotifications.push({
      id: nextId(state.studentNotifications),
      studentId: studentId,
      time: new Date().toISOString(),
      text: text,
      read: false
    });
  }

  /* ---------- Administrator actions ---------- */

  function decideItem(reqId, dept, status, remarks) {
    var req = null;
    state.requests.forEach(function (r) { if (r.id === reqId) req = r; });
    if (!req) return null;

    var item = null;
    req.items.forEach(function (it) { if (it.dept === dept) item = it; });
    if (!item) return null;

    var stu = student(req.studentId);
    item.status = status;
    item.remarks = remarks;
    item.by = state.me.name;
    item.date = new Date().toISOString();

    if (status === "approved") {
      addLog("approval", "Approved", dept + " item for " + stu.name, stu.id);
      addNotification(dept + " approved the clearance item of " + stu.name + ".");
      addStudentNotification(stu.id, dept + " approved your clearance item.");
    } else {
      addLog("rejection", "Rejected", dept + " item for " + stu.name + ". Reason: " + remarks, stu.id);
      addNotification(dept + " rejected the clearance item of " + stu.name + ".");
      addStudentNotification(stu.id, dept + " rejected your clearance item. Reason: " + remarks);
    }

    if (requestStatus(req) === "Cleared" && !req.certificate) {
      var ref = "CC-2026-" + ("0000" + state.nextCert).slice(-4);
      state.nextCert++;
      req.certificate = { ref: ref, issued: new Date().toISOString() };
      addLog("certificate", "Certificate issued", ref + " for " + stu.name, stu.id);
      addNotification("Certificate " + ref + " was issued to " + stu.name + ".");
      addStudentNotification(stu.id, "You are cleared. Certificate " + ref + " is ready to download.");
    }

    save();
    return req;
  }

  // by: who decided ({ name, dept }); the administrator when left out
  function decidePayment(id, status, note, by) {
    var pay = null;
    state.payments.forEach(function (p) { if (p.id === id) pay = p; });
    if (!pay) return null;

    var who = by || { name: state.me.name, dept: state.me.dept };
    var stu = student(pay.studentId);
    pay.status = status;
    pay.note = note || "";

    if (status === "verified") {
      addLog("payment", "Payment verified", "Payment " + pay.receiptNo + " for " + stu.name, stu.id, who.name, who.dept);
      addStudentNotification(stu.id, "The " + who.dept + " verified your payment " + pay.receiptNo + ".");
    } else {
      addLog("payment", "Payment returned", "Payment " + pay.receiptNo + " for " + stu.name + ".", stu.id, who.name, who.dept,
        { before: pay.treasurer ? "Confirmed by the Treasurer" : "Waiting for the Treasurer", after: "Returned", reason: note });
      addStudentNotification(stu.id, "The " + who.dept + " returned your payment " + pay.receiptNo + ". Reason: " + note);
      // A rejected payment gets no receipt, so its open receipt request is removed
      state.officialReceipts = state.officialReceipts.filter(function (r) { return r.paymentId !== pay.id || r.status === "issued"; });
    }

    save();
    return pay;
  }

  /* ---------- Official receipts ---------- */

  // Adds a receipt to confirm for one payment (made automatically when the student pays)
  function createReceiptRequest(pay) {
    if (receiptOfPayment(pay.id)) return null;
    state.officialReceipts.push({
      id: nextId(state.officialReceipts),
      paymentId: pay.id,
      studentId: pay.studentId,
      status: "to-prepare",
      created: new Date().toISOString(),
      issued: null,
      date: "",
      method: pay.method || "",
      name: "", number: "", yearBlock: "",
      items: [],
      remarks: ""
    });
    return receiptOfPayment(pay.id);
  }

  /* ---------- Clearance requests (signed and confirmed by the Dean of CCS) ---------- */

  // Payments (not rejected) made in a term
  function paysForTerm(p, term) { return p.term === term; }

  // Can this student request clearance for a term (left out = the current term)?
  // Only BSCS students, in their current term, with every settlement of that term paid and no
  // payment for it still waiting for confirmation.
  // Returns { ok, reasons, confirmed, waiting, settlements, term, sem }. The request date is checked apart (requestsOpen).
  function clearanceReadiness(studentId, term) {
    if (term == null) term = currentTerm(studentId);
    var stu = student(studentId);
    var mine = state.payments.filter(function (p) { return p.studentId === studentId && p.status !== "rejected" && paysForTerm(p, term); });
    var confirmed = mine.filter(function (p) { var r = receiptOfPayment(p.id); return r && r.status === "issued"; });
    var waiting = mine.filter(function (p) { var r = receiptOfPayment(p.id); return !(r && r.status === "issued"); });
    var reasons = [];
    if (!stu || stu.program !== "BSCS") reasons.push("Clearance requests are for BSCS students of the College of Computer Studies only.");
    if (stu && term !== stu.term) reasons.push("Clearance can be requested only for your current term, " + termLabel(stu.term) + ".");
    if (waiting.length) reasons.push(waiting.length + (waiting.length === 1 ? " payment is" : " payments are") + " still waiting for confirmation (the Treasurer first, then the administrator).");
    var sum = settlementSummary(studentId, term);
    if (!sum.allPaid) reasons.push("Pay all your " + termLabel(term) + " settlements first: " + sum.paidCount + " of " + sum.list.length + " are paid.");
    return { ok: reasons.length === 0, reasons: reasons, confirmed: confirmed, waiting: waiting, settlements: sum, term: term, sem: termSem(term) };
  }

  /* ---------- Settlements (what each student has to pay) ---------- */

  // The settlements of one student for one term (left out = the current term), with how much was
  // paid on each. Only payments made in that term count (not rejected); a payment may cover only
  // part of a settlement. 1st sem: Department fee and Intrams fee; 2nd sem: Expo fee (and
  // Graduation fee in 4th Year).
  /* ---------- Fee Management (the administrator sets the settlements) ----------
     Each fee (settlement) has: a fee type (Department, Intrams, Expo or Graduation fee), a name,
     a description, an amount, the semester (1st or 2nd sem), who pays it (every year level,
     some year levels, or chosen students only), an optional payment deadline, and whether it is active.
     A fee shows in My Clearance for every student it applies to, in that student's term.
     Finished terms never change: a fee added after a term's clearance was released does not
     count in that term, and a fee removed later still shows in the terms released before. */

  var FEE_TYPES = ["Department fee", "Intrams fee", "Expo fee", "Graduation fee"];
  // The usual semester and year levels of each fee type (the administrator can change them)
  var FEE_DEFAULTS = {
    "Department fee": { sem: 1, years: null },
    "Intrams fee": { sem: 1, years: null },
    "Expo fee": { sem: 2, years: null },
    "Graduation fee": { sem: 2, years: ["4th Year"] }
  };

  function feeById(id) {
    return (state.settlements || []).filter(function (f) { return f.id === id; })[0] || null;
  }

  // When the clearance of a term was released (null = not released yet)
  function releasedAt(studentId, term) {
    var req = requestOf(studentId, term);
    return req && req.status === "confirmed" ? req.decided || req.date || "" : null;
  }

  // Does this fee count for this student in this term?
  function feeAppliesTo(f, stu, term) {
    if (!stu) return false;
    if ((f.sem || 1) !== termSem(term)) return false;
    if (f.years && f.years.length && f.years.indexOf(termYearLabel(term)) === -1) return false;
    if (f.studentIds && f.studentIds.length && f.studentIds.indexOf(stu.id) === -1) return false;
    var rel = releasedAt(stu.id, term);
    if (rel !== null) {
      // A finished term keeps the fees it had when its clearance was released
      if (f.created && rel && f.created > rel) return false;
      if (f.removed && rel && f.removed <= rel) return false;
      if (f.removed && !rel) return false;
      return true;
    }
    return !f.removed;
  }

  // The students a fee applies to in their current term (active accounts only)
  function feeStudents(f) {
    return state.students.filter(function (s) { return s.status !== "archived" && feeAppliesTo(f, s, s.term); });
  }

  // Payments made for a fee (any version of it), not rejected
  function feePaidCount(f) {
    var ids = [f.id].concat(f.replaces || []), who = {};
    state.payments.forEach(function (p) {
      if (p.status === "rejected") return;
      (p.items || []).forEach(function (it) { if (ids.indexOf(it.settlementId) > -1) who[p.studentId] = true; });
    });
    return Object.keys(who).length;
  }

  function nextFeeId() {
    var max = 0;
    (state.settlements || []).forEach(function (f) { var n = parseInt(String(f.id).replace(/\D/g, ""), 10); if (n > max) max = n; });
    return "s" + (max + 1);
  }

  function cleanFee(data) {
    var years = (data.years || []).filter(function (y) { return YEARS.indexOf(y) > -1; });
    var ids = (data.studentIds || []).map(Number).filter(function (id) { return !!student(id); });
    var who = data.assign === "students" ? "students" : data.assign === "years" ? "years" : "all";
    return {
      feeType: FEE_TYPES.indexOf(data.feeType) > -1 ? data.feeType : FEE_TYPES[0],
      name: String(data.name || "").trim(),
      description: String(data.description || "").trim(),
      amount: Math.round(Number(data.amount) * 100) / 100,
      sem: data.sem === 2 ? 2 : 1,
      years: who === "years" && years.length ? years : null,
      studentIds: who === "students" && ids.length ? ids : null,
      deadline: data.deadline || ""
    };
  }

  // Tells each student the fee applies to (in their current term)
  function tellFeeStudents(f, text) {
    feeStudents(f).forEach(function (s) { addStudentNotification(s.id, text); });
  }

  function feeWho(f) {
    if (f.studentIds && f.studentIds.length) return f.studentIds.length + (f.studentIds.length === 1 ? " chosen student" : " chosen students");
    if (f.years && f.years.length) return f.years.join(", ");
    return "Every year level";
  }

  function addFee(data) {
    var c = cleanFee(data);
    if (!c.name || !(c.amount > 0)) return null;
    if (!state.settlements) state.settlements = [];
    var f = Object.assign({ id: nextFeeId(), created: new Date().toISOString(), removed: null, replaces: [] }, c);
    state.settlements.push(f);
    addLog("settings", "Fee added", f.feeType + ": " + f.name + " (\u20b1" + f.amount.toFixed(2) + ", " + SEM_LABEL[f.sem] + ", " + feeWho(f) + ").");
    tellFeeStudents(f, "A new settlement was added to your " + SEM_LABEL[f.sem] + ": " + f.name + " (" + f.feeType + ", \u20b1" + f.amount.toFixed(2) + ")" +
      (f.deadline ? ", to pay by " + dateText(f.deadline) : "") + ". See My Clearance.");
    save();
    return f;
  }

  // Changing only the name, description or deadline edits the fee in place. Changing the amount,
  // semester or who pays it makes a new version (the old one ends now), so finished terms keep
  // their old amounts. Payments made for the old version still count for the new one.
  function updateFee(id, data) {
    var f = feeById(id);
    if (!f || f.removed) return null;
    var c = cleanFee(Object.assign({ feeType: f.feeType }, data));
    if (!c.name || !(c.amount > 0)) return null;
    var same = function (a, b) { return JSON.stringify(a || null) === JSON.stringify(b || null); };
    var big = c.amount !== f.amount || c.sem !== (f.sem || 1) || !same(c.years, f.years) || !same(c.studentIds, f.studentIds) || c.feeType !== f.feeType;
    var now = new Date().toISOString();
    var result = f;
    var wasText = f.name + ", \u20b1" + Number(f.amount).toFixed(2) + ", " + SEM_LABEL[f.sem || 1] + ", " + feeWho(f) + (f.deadline ? ", pay by " + dateText(f.deadline) : "");
    if (big) {
      f.removed = now;
      result = Object.assign({ id: nextFeeId(), created: now, removed: null, replaces: [f.id].concat(f.replaces || []) }, c);
      state.settlements.push(result);
    } else {
      f.name = c.name; f.description = c.description; f.deadline = c.deadline;
    }
    addLog("settings", "Fee changed", result.feeType + ": " + result.name + " (\u20b1" + result.amount.toFixed(2) + ", " + SEM_LABEL[result.sem] + ", " + feeWho(result) + ").", null, null, null,
      { before: wasText, after: result.name + ", \u20b1" + result.amount.toFixed(2) + ", " + SEM_LABEL[result.sem] + ", " + feeWho(result) + (result.deadline ? ", pay by " + dateText(result.deadline) : "") });
    tellFeeStudents(result, "Your settlement " + result.name + " (" + result.feeType + ") was updated: \u20b1" + result.amount.toFixed(2) +
      (result.deadline ? ", to pay by " + dateText(result.deadline) : "") + ". See My Clearance.");
    save();
    return result;
  }

  // Removes a fee from now on (the records and payments stay; finished terms still show it)
  function removeFee(id) {
    var f = feeById(id);
    if (!f || f.removed) return null;
    var before = feeStudents(f);
    f.removed = new Date().toISOString();
    addLog("settings", "Fee removed", f.feeType + ": " + f.name + ".");
    before.forEach(function (s) { addStudentNotification(s.id, "The settlement " + f.name + " (" + f.feeType + ") was removed by the administrator. You no longer need to pay it."); });
    save();
    return f;
  }

  // Brings a removed fee back as a new version from today
  function restoreFee(id) {
    var f = feeById(id);
    if (!f || !f.removed) return null;
    var c = { feeType: f.feeType, name: f.name, description: f.description || "", amount: f.amount, sem: f.sem || 1,
      years: f.years || null, studentIds: f.studentIds || null, deadline: f.deadline || "" };
    var g = Object.assign({ id: nextFeeId(), created: new Date().toISOString(), removed: null, replaces: [f.id].concat(f.replaces || []) }, c);
    state.settlements.push(g);
    addLog("settings", "Fee restored", g.feeType + ": " + g.name + ".");
    tellFeeStudents(g, "The settlement " + g.name + " (" + g.feeType + ", \u20b1" + g.amount.toFixed(2) + ") was added back to your " + SEM_LABEL[g.sem] + ". See My Clearance.");
    save();
    return g;
  }

  function settlementsOf(studentId, term) {
    if (term == null) term = currentTerm(studentId);
    var stu = student(studentId), sem = termSem(term);
    var pays = state.payments.filter(function (p) { return p.studentId === studentId && p.status !== "rejected" && p.term === term; });
    return (state.settlements || []).filter(function (s) {
      return feeAppliesTo(s, stu, term);
    }).map(function (s) {
      var paid = 0, receiptDone = true, any = false, ids = [s.id].concat(s.replaces || []);
      pays.forEach(function (p) {
        (p.items || []).forEach(function (it) {
          if (ids.indexOf(it.settlementId) === -1) return;
          paid += it.amount;
          any = true;
          var rec = receiptOfPayment(p.id);
          if (!(rec && rec.status === "issued")) receiptDone = false;
        });
      });
      paid = Math.round(paid * 100) / 100;
      var balance = Math.max(0, Math.round((s.amount - paid) * 100) / 100);
      return {
        id: s.id, term: term, sem: sem, feeType: s.feeType, name: s.name, amount: s.amount, paid: paid, balance: balance,
        description: s.description || "", deadline: s.deadline || "",
        // "paid" only after the final confirmation; "waiting" while a payment that covers it is being confirmed
        status: balance === 0 ? (receiptDone ? "paid" : "waiting") : paid > 0 ? "partial" : "unpaid",
        receiptConfirmed: any && receiptDone
      };
    });
  }

  function settlementSummary(studentId, term) {
    var list = settlementsOf(studentId, term);
    function add(key) { return Math.round(list.reduce(function (t, s) { return t + s[key]; }, 0) * 100) / 100; }
    var paidCount = list.filter(function (s) { return s.status === "paid"; }).length;
    var coveredCount = list.filter(function (s) { return s.balance === 0; }).length;
    // allPaid: every settlement paid AND confirmed (final). allCovered: nothing left to pay (some may still be waiting)
    return { list: list, total: add("amount"), paid: add("paid"), balance: add("balance"), paidCount: paidCount,
      allPaid: list.length > 0 && paidCount === list.length, allCovered: list.length > 0 && coveredCount === list.length };
  }

  // The student sends (or sends again) their clearance request for their current term
  function requestClearance(studentId, purpose, term) {
    if (term == null) term = currentTerm(studentId);
    if (!clearanceReadiness(studentId, term).ok || !requestsOpen(termSem(term))) return null;
    var stu = student(studentId);
    var req = requestOf(studentId, term);
    if (req && req.status !== "returned") return null;
    if (!req) {
      req = { id: nextId(state.requests), studentId: studentId, term: term };
      state.requests.push(req);
    }
    req.purpose = purpose;
    req.date = new Date().toISOString();
    req.status = "pending";
    req.note = "";
    req.decidedBy = null;
    req.decided = null;
    req.certificate = null;
    req.items = DEPTS.map(function (dept) { return { dept: dept, status: "pending", remarks: "", by: "", date: null }; });
    addLog("request", "Clearance requested", stu.name + " requested " + termLabel(term) + " clearance for " + purpose + ".", stu.id, stu.name, "Student");
    addNotification(stu.name + " requested " + termLabel(term) + " clearance for " + purpose + ". Confirm it in Clearance Management.", "clearance");
    addStudentNotification(stu.id, "Your " + termLabel(term) + " clearance request was sent. You will be notified once it is confirmed.");
    save();
    return req;
  }

  // The Dean confirms the request: the signed clearance is issued
  /* ---------- Clearance certificate (edited and signed by the Dean) ---------- */

  // School year and semester for a date: Aug-Dec = 1st semester, Jan-May = 2nd semester, Jun-Jul = summer
  function schoolTerm(value) {
    var d = value ? new Date(value) : new Date();
    var y = d.getFullYear(), m = d.getMonth() + 1;
    if (m >= 8) return { schoolYear: y + "\u2013" + (y + 1), semester: "First Semester" };
    if (m <= 5) return { schoolYear: (y - 1) + "\u2013" + y, semester: "Second Semester" };
    return { schoolYear: (y - 1) + "\u2013" + y, semester: "Summer" };
  }

  function requestById(reqId) {
    for (var i = 0; i < state.requests.length; i++) {
      if (state.requests[i].id === reqId) return state.requests[i];
    }
    return null;
  }

  /* ---------- The wording of the clearance (the Dean can edit it) ----------
     The standard wording is used until the Dean changes it with "Edit the clearance text". The Dean can
     keep a new wording for the next clearances too. A signed clearance keeps the wording it was signed
     with, so a later change never alters a clearance that was already signed. */
  var CLEARANCE_TEXT = {
    lead: "This is to certify that",
    body1: "has completed all required financial obligations, payments, and other necessary settlements with the institution and its designated departments.",
    body2: "The student is hereby declared cleared of all outstanding obligations for the current academic year."
  };

  // The wording a new clearance starts with: the Dean's saved wording, or the standard one
  function clearanceTextDefault() {
    var saved = state.settings.clearanceText;
    return JSON.parse(JSON.stringify(saved && saved.body1 ? saved : CLEARANCE_TEXT));
  }

  // The Dean keeps a wording for the next clearances (null = go back to the standard wording)
  function saveClearanceText(text) {
    var dean = signatory("dean");
    state.settings.clearanceText = text ? { lead: text.lead, body1: text.body1, body2: text.body2 } : null;
    addLog("settings", text ? "Clearance wording changed" : "Clearance wording reset",
      text ? "The Dean saved a new wording for the next clearances." : "The next clearances use the standard wording again.",
      null, dean ? dean.name : "Dean", "Dean");
    save();
  }

  // The details the Dean edits: a saved draft, or new details from the request
  function clearanceDraft(reqId) {
    var req = requestById(reqId);
    if (req.draft) return JSON.parse(JSON.stringify(req.draft));
    var term = schoolTerm();
    var d = new Date();
    return {
      date: d.getFullYear() + "-" + ("0" + (d.getMonth() + 1)).slice(-2) + "-" + ("0" + d.getDate()).slice(-2),
      schoolYear: term.schoolYear,
      semester: SEM_NAME[termSem(req.term)],
      purpose: req.purpose,
      remarks: "",
      text: clearanceTextDefault(),   // the wording of the clearance (the Dean can edit it)
      signature: null,           // the Dean places it when signing: { src, dx, dy, size }
      dean: { name: signatory("dean") ? signatory("dean").name : "", title: "Dean, College of Computer Studies" }
    };
  }

  function saveClearanceDraft(reqId, doc) {
    var req = requestById(reqId);
    if (!req || req.status !== "pending") return null;
    req.draft = doc;
    save();
    return req;
  }

  /* ---------- Clearance: the Dean signs, then the administrator releases it ---------- */
  // status: "pending" (waiting for the Dean) -> "signed" (signed by the Dean, waiting for the
  // administrator) -> "confirmed" (released to the student, who can download it).

  // The Dean signs the clearance with their saved signature placed on it
  function deanSign(reqId, doc) {
    var req = requestById(reqId);
    var dean = signatory("dean");
    if (!req || req.status !== "pending" || !doc || !dean || !doc.signature || !doc.signature.src) return null;
    var stu = student(req.studentId);
    var now = new Date().toISOString();
    doc.dean = { name: dean.name, title: "Dean, College of Computer Studies" };
    req.doc = doc;
    req.purpose = doc.purpose;
    req.draft = null;
    req.status = "signed";
    req.signedBy = { name: dean.name, dept: "Dean" };
    req.signed = now;
    addLog("certificate", "Clearance signed", stu.name + " (" + termLabel(req.term) + ", " + req.purpose + ") was signed by the Dean.", stu.id, dean.name, "Dean",
      { before: "Waiting for the Dean", after: "Signed by the Dean" });
    addNotification("The Dean signed the " + termLabel(req.term) + " clearance of " + stu.name + ". Release it to the student in Clearance Management.", "clearance");
    addStudentNotification(stu.id, "Your " + termLabel(req.term) + " clearance was signed by the Dean. The administrator will release it to you soon.");
    save();
    return req;
  }

  // The administrator finalizes the signed clearance and releases it to the student
  function releaseClearance(reqId) {
    var req = requestById(reqId);
    if (!req || req.status !== "signed") return null;
    var stu = student(req.studentId);
    var now = new Date().toISOString();
    req.status = "confirmed";
    req.decidedBy = { name: state.me.name, dept: state.me.dept };
    req.decided = now;
    req.items.forEach(function (it) { it.status = "approved"; it.remarks = "Approved"; it.by = req.signedBy ? req.signedBy.name : state.me.name; it.date = now; });
    var ref = "CC-2026-" + ("0000" + state.nextCert).slice(-4);
    state.nextCert++;
    req.certificate = { ref: ref, issued: now };
    addLog("certificate", "Clearance released", termLabel(req.term) + " clearance of " + stu.name + " (" + req.purpose + ")", stu.id, null, null,
      { before: "Signed by the Dean", after: "Released to the student" });
    addNotification("The " + termLabel(req.term) + " clearance was released to " + stu.name + ".", "clearance");
    var finished = settlementSummary(stu.id, req.term).allPaid;
    addStudentNotification(stu.id, "Your " + termLabel(req.term) + " clearance, signed by the Dean, is ready. You can view and download it in My Clearance." +
      (finished && req.term < LAST_TERM ? " Your term is finished: enroll in " + termLabel(req.term + 1) + " once the administrator opens enrollment." : "") +
      (finished && req.term === LAST_TERM ? " You have finished all 4 years." : ""));
    save();
    return req;
  }

  // Sends the request back with a reason; the student can request again later.
  // by: who returned it ({ name, dept }); the administrator when left out.
  function returnClearance(reqId, reason, by) {
    var req = null;
    state.requests.forEach(function (r) { if (r.id === reqId) req = r; });
    if (!req || req.status !== "pending") return null;
    var who = by || { name: state.me.name, dept: state.me.dept };
    var stu = student(req.studentId);
    req.status = "returned";
    req.note = reason;
    req.decidedBy = who;
    req.decided = new Date().toISOString();
    addLog("rejection", "Clearance returned", "Clearance request of " + stu.name + " (" + termLabel(req.term) + ").", stu.id, who.name, who.dept,
      { before: "Waiting for the Dean", after: "Returned", reason: reason });
    addStudentNotification(stu.id, "Your clearance request was returned by the " + who.dept + ". Reason: " + reason);
    save();
    return req;
  }

  /* ---------- Signatories: the Treasurer and the Dean ---------- */
  // Each signatory has a private page: they register once (the first time), then sign in with
  // their ID number and password. The Treasurer signs in with a Student ID number; the Dean with
  // a Department ID number. The session lasts for one browser tab, like the administrator's.
  // Later phase: the Java back end keeps these accounts (with a password hash) and the pages are
  // reachable only from the campus network.

  var SIGNATORY_TITLE = { treasurer: "Treasurer", dean: "Dean" };

  function signatory(role) { return (state.signatories || {})[role] || null; }

  function sessionKey(role) { return "cc_" + role + "_session"; }

  function startSignatorySession(role) {
    try { sessionStorage.setItem(sessionKey(role), JSON.stringify({ role: role, signedIn: new Date().toISOString() })); } catch (e) { /* storage unavailable */ }
  }

  function signatorySignOut(role) {
    var had = false;
    try { had = !!sessionStorage.getItem(sessionKey(role)); sessionStorage.removeItem(sessionKey(role)); } catch (e) { /* storage unavailable */ }
    var a = state && state.signatories ? signatory(role) : null;
    if (had && a) {
      addLog("security", SIGNATORY_TITLE[role] + " signed out", a.name + " (" + a.idNumber + ")", null, a.name, SIGNATORY_TITLE[role]);
      save();
    }
  }

  function registerSignatory(role, data) {
    if (signatory(role)) return null;
    if (!state.signatories) state.signatories = { treasurer: null, dean: null };
    state.signatories[role] = {
      idNumber: data.idNumber, name: data.name, password: data.password,
      created: new Date().toISOString(), passwordChanged: localDate(0), signature: null
    };
    addLog("account", SIGNATORY_TITLE[role] + " account created", data.name + " (" + data.idNumber + ") registered as the " + SIGNATORY_TITLE[role] + ".", null, data.name, SIGNATORY_TITLE[role]);
    startSignatorySession(role);
    save();
    return state.signatories[role];
  }

  // Returns "ok", "wrong" (wrong ID number or password) or "none" (not registered yet)
  function signatorySignIn(role, idNumber, password) {
    var a = signatory(role);
    if (!a) return "none";
    if (String(idNumber).trim() !== a.idNumber || password !== a.password) {
      addLog("security", "Failed " + SIGNATORY_TITLE[role] + " sign-in", "Wrong ID number or password (ID number typed: " + String(idNumber).trim() + ").", null, "Unknown", SIGNATORY_TITLE[role]);
      save();
      return "wrong";
    }
    startSignatorySession(role);
    addLog("security", SIGNATORY_TITLE[role] + " signed in", a.name + " (" + a.idNumber + ")", null, a.name, SIGNATORY_TITLE[role]);
    save();
    return "ok";
  }

  // Removes the signatory's account (for example, when a new Treasurer or Dean takes over).
  // The records they made stay: confirmed payments, receipts and signed clearances.
  // Unsigned clearance drafts lose the removed Dean's signature. Returns false if the password is wrong.
  function removeSignatory(role, password) {
    var a = signatory(role);
    if (!a || password !== a.password) return false;
    if (role === "dean") {
      state.requests.forEach(function (r) { if (r.status === "pending" && r.draft) r.draft.signature = null; });
    }
    addLog("account", SIGNATORY_TITLE[role] + " account removed", a.name + " (" + a.idNumber + ") removed the " + SIGNATORY_TITLE[role] + " account. The records stay.", null, a.name, SIGNATORY_TITLE[role]);
    state.signatories[role] = null;
    signatorySignOut(role);
    save();
    return true;
  }

  function saveSignatoryProfile(role, name) {
    var a = signatory(role);
    if (!a) return null;
    a.name = name;
    save();
    return a;
  }

  function changeSignatoryPassword(role, current_, next) {
    var a = signatory(role);
    if (!a || current_ !== a.password) return false;
    a.password = next;
    a.passwordChanged = localDate(0);
    addLog("settings", "Password changed", a.name + " (" + SIGNATORY_TITLE[role] + ")", null, a.name, SIGNATORY_TITLE[role]);
    save();
    return true;
  }

  // The Dean's signature (a transparent picture), or null to remove it
  function saveSignatorySignature(role, dataUrl) {
    var a = signatory(role);
    if (!a) return null;
    a.signature = dataUrl;
    addLog("settings", dataUrl ? "Signature saved" : "Signature removed", a.name + " (" + SIGNATORY_TITLE[role] + ")", null, a.name, SIGNATORY_TITLE[role]);
    save();
    return a;
  }

  /* Two-step payment confirmation:
     1. The Treasurer confirms the payment (it matches the payment records).
     2. The administrator gives the final confirmation in Payments & Receipts: the official receipt is
        sent to the student, and only then the payment counts toward the student's settlements. */

  // Where a payment is: "treasurer" (waiting for the Treasurer), "admin" (confirmed by the Treasurer,
  // waiting for the administrator), "confirmed" (final: receipt issued) or "rejected"
  function paymentStage(pay) {
    if (!pay) return null;
    if (pay.status === "rejected") return "rejected";
    var rec = receiptOfPayment(pay.id);
    if (pay.status === "verified" || (rec && rec.status === "issued")) return "confirmed";
    return pay.treasurer ? "admin" : "treasurer";
  }

  // Step 1: the Treasurer confirms a payment. It now waits for the administrator's final confirmation.
  function treasurerConfirm(receiptId) {
    var a = signatory("treasurer");
    var rec = receiptById(receiptId);
    if (!a || !rec) return null;
    var pay = payment(rec.paymentId);
    if (!pay || paymentStage(pay) !== "treasurer") return null;
    var stu = student(pay.studentId);
    pay.treasurer = { name: a.name, dept: "Treasurer", at: new Date().toISOString() };
    pay.updatedAt = pay.treasurer.at;
    addLog("payment", "Payment confirmed by the Treasurer", "Payment " + pay.receiptNo + " for " + stu.name + " (" + pay.purpose + ", \u20b1" + Number(pay.amount).toFixed(2) + ")", stu.id, a.name, "Treasurer",
      { before: "Waiting for the Treasurer", after: "Waiting for the administrator" });
    addNotification("The Treasurer confirmed the payment of " + stu.name + " (" + pay.purpose + ", reference no. " + pay.receiptNo + "). Give the final confirmation in Payments & Receipts.", "receipts");
    addStudentNotification(stu.id, "The Treasurer confirmed your payment " + pay.receiptNo + ". It is waiting for the administrator's final confirmation.");
    save();
    return pay;
  }

  // The Treasurer returns a payment that does not match (for example, a wrong amount)
  function treasurerReturn(paymentId, reason) {
    var a = signatory("treasurer");
    if (!a) return null;
    return decidePayment(paymentId, "rejected", reason, { name: a.name, dept: "Treasurer" });
  }

  // Confirmed payments of a student (with an issued official receipt), oldest first.
  // With term: only the payments made in that term.
  function confirmedPaymentsOf(studentId, term) {
    return state.payments.filter(function (p) {
      var r = receiptOfPayment(p.id);
      return p.studentId === studentId && p.status !== "rejected" && r && r.status === "issued" && (term == null || p.term === term);
    }).sort(function (a, b) { return new Date(a.date) - new Date(b.date); });
  }

  // The receipt details to review: a new request is filled in from the payment and the student;
  // a saved draft keeps what was entered.
  function receiptDraft(id) {
    var rec = receiptById(id);
    var pay = payment(rec.paymentId);
    var stu = student(rec.studentId);
    var d = new Date();

    if (rec.status === "to-prepare") {
      return {
        date: d.getFullYear() + "-" + ("0" + (d.getMonth() + 1)).slice(-2) + "-" + ("0" + d.getDate()).slice(-2),
        method: pay.method,
        name: stu.name,
        number: stu.number,
        yearBlock: stu.year,
        items: pay.items && pay.items.length
          ? pay.items.map(function (it) { return { desc: it.name, amount: it.amount }; })
          : [{ desc: pay.purpose, amount: pay.amount }],
        remarks: ""
      };
    }
    return {
      date: rec.date, method: rec.method, name: rec.name, number: rec.number, yearBlock: rec.yearBlock,
      items: rec.items.slice(), remarks: rec.remarks
    };
  }

  function receiptOfPayment(paymentId) {
    for (var i = 0; i < state.officialReceipts.length; i++) {
      if (state.officialReceipts[i].paymentId === paymentId) return state.officialReceipts[i];
    }
    return null;
  }

  function receiptById(id) {
    for (var i = 0; i < state.officialReceipts.length; i++) {
      if (state.officialReceipts[i].id === id) return state.officialReceipts[i];
    }
    return null;
  }

  function payment(id) {
    for (var i = 0; i < state.payments.length; i++) {
      if (state.payments[i].id === id) return state.payments[i];
    }
    return null;
  }

  // Copies the edited fields into the receipt (used by Save draft and Send to student)
  function fillReceipt(rec, data) {
    rec.date = data.date;
    rec.method = data.method;
    rec.name = data.name;
    rec.number = data.number;
    rec.yearBlock = data.yearBlock;
    rec.items = data.items;
    rec.remarks = data.remarks;
  }

  function saveReceiptDraft(id, data) {
    var rec = receiptById(id);
    if (!rec || rec.status === "issued") return null;
    fillReceipt(rec, data);
    rec.status = "draft";
    save();
    return rec;
  }

  // Sends the receipt to the student. After this it is locked and cannot be edited.
  // by: who confirmed it ({ name, dept }); the administrator when left out.
  function issueReceipt(id, data, by) {
    var rec = receiptById(id);
    if (!rec || rec.status === "issued") return null;
    // The administrator's final confirmation comes after the Treasurer's
    if (paymentStage(payment(rec.paymentId)) !== "admin") return null;
    fillReceipt(rec, data);
    rec.status = "issued";
    rec.issued = new Date().toISOString();

    var stu = student(rec.studentId);
    var pay = payment(rec.paymentId);

    // Confirming the receipt also confirms that the payment was received
    var who = by || { name: state.me.name, dept: state.me.dept };
    rec.confirmedBy = who;
    if (pay.status === "pending") {
      pay.status = "verified";
      addLog("payment", "Payment confirmed (final)", "Payment " + pay.receiptNo + " for " + stu.name, stu.id, who.name, who.dept,
        { before: "Waiting for the administrator", after: "Confirmed (settlements updated)" });
    }
    addLog("receipt", "Receipt issued", "Official receipt for " + stu.name + " (reference receipt no. " + pay.receiptNo + ")", stu.id, who.name, who.dept);
    addStudentNotification(stu.id, "Your payment " + pay.receiptNo + " is confirmed. Your official receipt for " + pay.purpose + " (reference receipt no. " + pay.receiptNo + ") is ready. Open Receipts to view and download it.");
    // When every payment is confirmed, tell the student that clearance can now be requested
    var req = requestOf(stu.id);
    if (clearanceReadiness(stu.id).ok && (!req || req.status === "returned")) {
      addStudentNotification(stu.id, "All your " + termLabel(stu.term) + " payments are confirmed. You can request your clearance in My Clearance once the requests are open.");
    }
    save();
    return rec;
  }

  function setUserStatus(id, status) {
    var user = null;
    state.users.forEach(function (u) { if (u.id === id) user = u; });
    if (!user) return null;

    user.status = status;
    addLog("account", "Account " + status, user.name + " (" + user.dept + ")");
    save();
    return user;
  }

  function addUser(data) {
    var user = {
      id: nextId(state.users),
      name: data.name,
      email: data.email,
      dept: data.dept,
      status: "active"
    };
    state.users.push(user);
    addLog("account", "Account created", user.name + " (" + user.dept + ")");
    save();
    return user;
  }

  // A new staff member asks for an administrator account from the main page.
  // The account stays "pending" until the Registrar or IT/MIS activates it in User Management.
  function requestAdminAccount(data) {
    var user = {
      id: nextId(state.users),
      name: data.name,
      email: data.email,
      dept: data.dept,
      status: "pending"
    };
    state.users.push(user);
    addLog("account", "Account requested", user.name + " (" + user.dept + ", " + user.email + ") asked for an administrator account.", null, user.name, user.dept);
    addNotification(user.name + " (" + user.dept + ") requested an administrator account. Activate or remove it in User Management.", "users");
    save();
    return user;
  }

  /* ---------- Student accounts (made on the main page) ---------- */

  function studentByNumber(number) {
    for (var i = 0; i < state.students.length; i++) {
      if (state.students[i].number === String(number)) return state.students[i];
    }
    return null;
  }

  function studentByContact(contact) {
    for (var i = 0; i < state.students.length; i++) {
      if (state.students[i].contact === String(contact)) return state.students[i];
    }
    return null;
  }

  // The year level from the batch year in the student number (first 2 digits),
  // counted from the current school year: for 2026-2027, batch 26 = 1st Year, 23 = 4th Year
  function yearFromNumber(number) {
    var start = parseInt(schoolTerm().schoolYear.slice(0, 4), 10);
    var level = start - (2000 + parseInt(String(number).slice(0, 2), 10)) + 1;
    level = Math.max(1, Math.min(4, level));
    return ["1st Year", "2nd Year", "3rd Year", "4th Year"][level - 1];
  }

  /* ---------- Student ID number at registration (typed by the student) ----------
     The first 2 digits are the batch year: the last 2 digits of the calendar year now (2026 = 26,
     and from January 2027 it is 27). A new 1st Year student sees "26" already in the field and types
     the other 4 digits. While the administrator's 1st sem enrollment is open (from its start date to
     its end date), the system recommends the next free number (260001, 260002, ...), so new applicants
     do not pick a number that is already taken. Outside that period there is no recommendation.
     2nd, 3rd and 4th Year students type the whole 6-digit Student ID number the school gave them. */

  function batchNow() {
    return ("0" + (new Date().getFullYear() % 100)).slice(-2);
  }

  // { batch: "26", recommended: "260007" or "" (only while the 1st sem enrollment is open) }
  function studentIdHelp() {
    var e = enrollment();
    var open = e.sem === 1 && enrollPhase() === "open";
    return { batch: batchNow(), recommended: open ? nextStudentNumber(new Date().getFullYear()) : "" };
  }

  // Checks a Student ID number typed at registration. Returns "" when it is fine, or the message to show.
  function checkNewStudentNumber(number, year) {
    var text = String(number || "").trim();
    var batch = batchNow();
    if (year === "1st Year") {
      if (!/^\d{6}$/.test(text) || text.slice(0, 2) !== batch || text.slice(2) === "0000")
        return "Type the 4 digits after " + batch + ", for example " + batch + "0001.";
    } else if (!validStudentNumber(text)) {
      return "Enter your 6-digit Student ID number, for example " + ("0" + (parseInt(batch, 10) - 1)).slice(-2) + "0123.";
    }
    if (studentByNumber(text)) {
      var help = studentIdHelp();
      return "This Student ID number is already taken." + (year === "1st Year" && help.recommended ? " The next available one is " + help.recommended + "." : "");
    }
    return "";
  }

  // Creates a student account from the personal information and the Student ID number the student typed.
  // Returns null when the number is not valid or already taken (checkNewStudentNumber says why).
  function registerStudent(data) {
    if (checkNewStudentNumber(data.number, data.year)) return null;
    var level = ["1st Year", "2nd Year", "3rd Year", "4th Year"].indexOf(data.year) + 1;
    var stu = {
      id: nextId(state.students),
      number: String(data.number).trim(),
      name: data.name,
      program: "BSCS",
      year: data.year,
      contact: data.contact,
      password: data.password,
      term: level * 2 - 1,         // starts in the 1st sem of the chosen year level
      startTerm: level * 2 - 1,
      status: "active"
    };
    state.students.push(stu);
    addLog("account", "Student account created", stu.name + " (" + stu.number + ") registered a student account with this Student ID number.", stu.id, stu.name, "Student");
    save();
    return stu;
  }

  // Finds an administrator account by email (not counting the main administrator)
  function userByEmail(email) {
    var e = String(email || "").toLowerCase();
    for (var i = 0; i < state.users.length; i++) {
      if (state.users[i].email.toLowerCase() === e) return state.users[i];
    }
    return null;
  }

  function markRead(id) {
    state.notifications.forEach(function (n) { if (n.id === id) n.read = true; });
    save();
  }

  function markAllRead() {
    state.notifications.forEach(function (n) { n.read = true; });
    save();
  }

  function saveProfile(data) {
    var was = state.me.name + " (" + state.me.email + ")";
    state.me.name = data.name;
    state.me.email = data.email;
    state.me.contact = data.contact;
    state.me.recoveryEmail = data.recoveryEmail;
    addLog("settings", "Profile updated", data.name + " (" + data.email + ")", null, null, null, { before: was, after: data.name + " (" + data.email + ")" });
    save();
  }

  // The administrator's photo (a small data URL), or null to remove it
  function savePhoto(dataUrl) {
    state.me.photo = dataUrl;
    addLog("settings", dataUrl ? "Photo changed" : "Photo removed", state.me.name);
    save();
  }

  function savePreferences(prefs) {
    state.me.prefs = prefs;
    addLog("settings", "Preferences saved", state.me.name);
    save();
  }

  /* ---------- Private administrator sign-in (admin-login.html) ---------- */
  // Later phase: the Java back end checks the account and its role, and the admin pages are
  // reachable only from the campus network (see system-mechanics-notes.md).

  // The sign-in lasts only for one browser tab (sessionStorage): a new tab or a reopened browser
  // shows the sign-in form again. Later phase: the server keeps the session instead.
  var ADMIN_SESSION_KEY = "cc_admin_session";

  // Returns "ok", "wrong" (wrong email or password) or "student" (a student account: access denied)
  function adminSignIn(login, password) {
    var text = String(login || "").trim();
    var stu = /^\d{6}$/.test(text) ? studentByNumber(text) : null;
    if (stu) {
      addLog("security", "Admin access denied", "Student account " + stu.number + " (" + stu.name + ") tried to sign in to the admin panel.", stu.id, stu.name, "Student");
      save();
      return "student";
    }
    if (!adminRegistered()) return "wrong";
    if (text.toLowerCase() !== String(state.me.email).toLowerCase() || password !== state.me.password) {
      addLog("security", "Failed admin sign-in", "Wrong email or password (email typed: " + text + ").", null, "Unknown", "Administrator");
      save();
      return "wrong";
    }
    try {
      sessionStorage.setItem(ADMIN_SESSION_KEY, JSON.stringify({ email: state.me.email, role: "admin", signedIn: new Date().toISOString() }));
    } catch (e) { /* storage unavailable */ }
    addLog("security", "Admin signed in", state.me.name + " (" + state.me.email + ")");
    save();
    return "ok";
  }

  function adminSignOut() {
    var had = false;
    try { had = !!sessionStorage.getItem(ADMIN_SESSION_KEY); sessionStorage.removeItem(ADMIN_SESSION_KEY); } catch (e) { /* storage unavailable */ }
    if (had && state && adminRegistered()) {
      addLog("security", "Admin signed out", state.me.name + " (" + state.me.email + ")");
      save();
    }
  }

  // Settings > Security: the current password must be right before the new one is saved
  function changePassword(current_, next) {
    if (current_ !== state.me.password) return false;
    state.me.password = next;
    markPasswordChanged();
    return true;
  }

  function markPasswordChanged() {
    state.me.passwordChanged = localDate(0);
    addLog("settings", "Password changed", state.me.name);
    save();
  }

    // Removes an administrator account completely (for example, after retirement or transfer).
  // Their past actions stay in History because each history record keeps their name.
  function removeUser(id) {
    var user = null;
    state.users.forEach(function (u) { if (u.id === id) user = u; });
    if (!user) return null;

    state.users = state.users.filter(function (u) { return u.id !== id; });
    addLog("account", "Account removed", user.name + " (" + user.dept + ", " + user.email + ")");
    save();
    return user;
  }

  /* ---------- Student actions ---------- */

  // The signed-in student is kept in this browser only, so students on different computers
  // never switch each other's dashboards when the data is shared.
  var STUDENT_ME_KEY = "cc_student_me";

  // Only the student who signed in on this browser (no one = null, so the dashboard sends them to Sign in)
  function currentStudent() {
    var id = null;
    try { id = parseInt(localStorage.getItem(STUDENT_ME_KEY), 10); } catch (e) { id = null; }
    return id ? student(id) || null : null;
  }

  // Logout (and "Proceed to enrollment"): forgets the signed-in student on this browser
  function signOutStudent() {
    var stu = state ? currentStudent() : null;
    try { localStorage.removeItem(STUDENT_ME_KEY); } catch (e) { /* storage unavailable */ }
    if (stu) {
      addLog("security", "Student signed out", stu.name + " (" + stu.number + ")", stu.id, stu.name, "Student");
      save();
    }
  }

  // The Audit Trail records every student sign-in (ok = true) and every wrong password (ok = false)
  function recordStudentSignIn(stu, ok) {
    if (!stu) return;
    addLog("security", ok ? "Student signed in" : "Failed student sign-in",
      stu.name + " (" + stu.number + ")" + (ok ? "" : ": wrong password."), stu.id, ok ? stu.name : "Unknown", "Student");
    save();
  }

  function setStudentMe(id) {
    try { localStorage.setItem(STUDENT_ME_KEY, String(id)); } catch (e) { /* storage unavailable */ }
  }

  function studentPasswordOk(stu, password) {
    return !!stu && stu.password === password;
  }

  // My Account > Change password: the current password must be right. Returns "ok" or "wrong".
  function changeStudentPassword(studentId, current_, next) {
    var stu = student(studentId);
    if (!stu || stu.password !== current_) return "wrong";
    stu.password = next;
    addLog("account", "Student password changed", stu.name + " (" + stu.number + ") changed their password.", stu.id, stu.name, "Student");
    save();
    return "ok";
  }

  // A student sends one clearance request; it goes to all six offices at once
  function submitRequest(studentId, purpose) {
    var stu = student(studentId);
    var req = {
      id: nextId(state.requests),
      studentId: studentId,
      purpose: purpose,
      date: new Date().toISOString(),
      certificate: null,
      items: DEPTS.map(function (dept) {
        return { dept: dept, status: "pending", remarks: "", by: "", date: null };
      })
    };
    state.requests.push(req);
    addLog("request", "Request submitted", stu.name + " requested clearance for " + purpose + ".", stu.id, stu.name, "Student");
    addNotification(stu.name + " submitted a new clearance request.");
    addStudentNotification(stu.id, "Your clearance request was sent to all offices.");
    save();
    return req;
  }

  // After fixing a problem, a student sends a rejected item back to that office
  function resubmitItem(studentId, dept) {
    var req = requestOf(studentId);
    if (!req) return null;
    var stu = student(studentId);
    req.items.forEach(function (it) {
      if (it.dept === dept && it.status === "rejected") {
        it.status = "pending";
        it.remarks = "";
        it.by = "";
        it.date = null;
      }
    });
    addLog("request", "Item resubmitted", stu.name + " sent the " + dept + " item back for review.", stu.id, stu.name, "Student");
    addNotification(stu.name + " resubmitted the " + dept + " item.");
    save();
    return req;
  }

  // Makes a random reference no. in the style of the payment method, the way GCash, Maya
  // and Land Bank give one after you pay. It is checked so no two payments share the same number.
  // Later phase: the real number comes back from the payment provider through the Java back end.
  function makeReference(method) {
    function digits(n) { var t = ""; while (t.length < n) t += Math.floor(Math.random() * 10); return t; }
    function mixed(n) {
      var chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
      var t = "";
      while (t.length < n) t += chars.charAt(Math.floor(Math.random() * chars.length));
      return t;
    }
    var ref;
    do {
      if (method === "GCash") ref = "50" + digits(11);
      else if (method === "Maya") ref = mixed(12);
      else ref = "LB" + digits(12);
    } while (state.payments.some(function (p) { return p.receiptNo === ref; }));
    return ref;
  }

  // Saves a payment once the payment gateway says it is PAID (see gateway-mock.js).
  // The reference no. comes from the gateway. The administrator then confirms the official receipt.
  function addReceipt(studentId, data) {
    var stu = student(studentId);
    var id = nextId(state.payments);
    var time = new Date().toISOString();
    var pay = {
      id: id,
      studentId: studentId,
      term: stu.term,              // paid in the student's current term
      receiptNo: data.receiptNo || makeReference(data.method),
      method: data.method,
      purpose: data.purpose,
      amount: data.amount,
      date: data.paidAt || time,
      status: "pending",
      note: "",
      file: "",
      items: data.items || [],
      gatewayPaymentId: data.gatewayPaymentId || null,
      checkoutId: data.checkoutId || null,
      paidAt: data.paidAt || time,
      updatedAt: time
    };
    state.payments.push(pay);
    addLog("payment", "Payment submitted", "Payment " + pay.receiptNo + " (" + pay.purpose + ", " + pay.method + ") by " + stu.name, stu.id, stu.name, "Student");
    createReceiptRequest(pay);
    addNotification(stu.name + " paid " + pay.purpose + " through " + pay.method + ". Reference no. " + pay.receiptNo + ". The receipt is ready to confirm.", "receipts");
    save();
    return pay;
  }

  // The gateway reported a paid amount that does not match the school's records.
  // The payment is NOT counted as paid; the administrator checks it.
  function flagPaymentReview(studentId, info) {
    var stu = student(studentId);
    addLog("payment", "Payment amount mismatch",
      stu.name + " paid " + info.feeType + " through " + info.method + ". Expected \u20b1" + info.expected.toFixed(2) +
      ", received \u20b1" + Number(info.received).toFixed(2) + ". Checkout " + info.checkoutId, stu.id);
    addNotification("Please check a payment of " + stu.name + " (" + info.feeType + ", " + info.method + "): the amount received (\u20b1" +
      Number(info.received).toFixed(2) + ") does not match the amount due (\u20b1" + info.expected.toFixed(2) + "). Checkout " + info.checkoutId + ".", "receipts");
    addStudentNotification(stu.id, "Your " + info.feeType + " payment is being checked by the administrator because the amount received does not match. You do not need to pay again.");
    save();
  }

  function markStudentRead(id) {
    state.studentNotifications.forEach(function (n) { if (n.id === id) n.read = true; });
    save();
  }

  function markAllStudentRead(studentId) {
    state.studentNotifications.forEach(function (n) { if (n.studentId === studentId) n.read = true; });
    save();
  }

  // The student's own mobile number. The payment page only accepts this number.
  function saveStudentContact(studentId, contact) {
    var stu = student(studentId);
    var was = stu.contact;
    stu.contact = contact;
    addLog("settings", "Profile updated", stu.name + " changed the Contact No.", stu.id, stu.name, "Student", { before: was, after: contact });
    save();
    return stu;
  }

  /* ---------- Shared receipt layout (used by both portals) ---------- */

  var ONES = ["", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve",
    "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen"];
  var TENS = ["", "", "twenty", "thirty", "forty", "fifty", "sixty", "seventy", "eighty", "ninety"];

  function wordsBelow1000(n) {
    var parts = [];
    if (n >= 100) { parts.push(ONES[Math.floor(n / 100)] + " hundred"); n = n % 100; }
    if (n >= 20) { parts.push(TENS[Math.floor(n / 10)] + (n % 10 ? "-" + ONES[n % 10] : "")); }
    else if (n > 0) { parts.push(ONES[n]); }
    return parts.join(" ");
  }

  // 2500.5 -> "Two thousand five hundred pesos and 50/100 only"
  function amountInWords(amount) {
    var pesos = Math.floor(amount + 0.0001);
    var centavos = Math.round((amount - pesos) * 100);
    var text = "";
    if (pesos === 0) text = "zero";
    var millions = Math.floor(pesos / 1000000);
    var thousands = Math.floor((pesos % 1000000) / 1000);
    var rest = pesos % 1000;
    if (millions) text += wordsBelow1000(millions) + " million ";
    if (thousands) text += wordsBelow1000(thousands) + " thousand ";
    if (rest) text += wordsBelow1000(rest);
    text = text.trim() + (pesos === 1 ? " peso" : " pesos");
    if (centavos) text += " and " + ("0" + centavos).slice(-2) + "/100";
    text += " only";
    return text.charAt(0).toUpperCase() + text.slice(1);
  }

  function receiptTotal(rec) {
    return rec.items.reduce(function (sum, it) { return sum + (Number(it.amount) || 0); }, 0);
  }

  function escHtml(value) {
    return String(value == null ? "" : value).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }

  function pesoText(amount) {
    return "\u20B1" + Number(amount).toLocaleString("en-PH", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }

  function dateText(value) {
    if (!value) return "\u2014";
    var text = String(value).length === 10 ? value + "T00:00:00" : value;
    return new Date(text).toLocaleDateString("en-PH", { month: "long", day: "numeric", year: "numeric" });
  }

  function dateTimeText(value) {
    return new Date(value).toLocaleString("en-PH", { month: "long", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit" });
  }

  // Builds the official receipt in the same format for the preview and the student's copy
  function receiptHtml(rec) {
    var pay = payment(rec.paymentId);
    var total = receiptTotal(rec);
    var rows = rec.items.length ? rec.items.map(function (it) {
      return "<tr><td>" + escHtml(it.desc || "\u2014") + '</td><td class="or-amt">' + pesoText(Number(it.amount) || 0) + "</td></tr>";
    }).join("") : '<tr><td colspan="2" class="or-empty">No items yet.</td></tr>';

    return '<div class="or-doc">' +
      '<div class="or-head"><p class="or-school">MABINI COLLEGES, INC.</p><p class="or-address">Daet, Camarines Norte</p>' +
      '<h3 class="or-title">OFFICIAL RECEIPT</h3>' + (rec.status === "issued" ? "" : '<p class="or-draft">PREVIEW \u00b7 NOT YET ISSUED</p>') + "</div>" +
      '<dl class="or-meta">' +
        "<div><dt>Date</dt><dd>" + dateText(rec.date) + "</dd></div>" +
        "<div><dt>Reference receipt no.</dt><dd>" + escHtml(pay ? pay.receiptNo : "\u2014") + "</dd></div>" +
        "<div><dt>Payment method</dt><dd>" + escHtml(rec.method || "\u2014") + "</dd></div>" +
        "<div><dt>Paid on</dt><dd>" + (pay ? dateTimeText(pay.date) : "\u2014") + "</dd></div>" +
        "<div><dt>Purpose of payment</dt><dd>" + escHtml(pay ? pay.purpose : "\u2014") + "</dd></div>" +
        '<div class="or-wide"><dt>Received from</dt><dd>' + escHtml(rec.name || "\u2014") + (rec.number ? " (" + escHtml(rec.number) + ")" : "") +
          (rec.yearBlock ? " \u00b7 BSCS \u00b7 " + escHtml(rec.yearBlock) : "") + "</dd></div>" +
      "</dl>" +
      '<table class="or-table"><thead><tr><th>Description</th><th class="or-amt">Amount</th></tr></thead><tbody>' + rows + "</tbody>" +
      '<tfoot><tr><th>TOTAL</th><th class="or-amt">' + pesoText(total) + "</th></tr></tfoot></table>" +
      (rec.remarks ? '<p class="or-words"><strong>Remarks:</strong> ' + escHtml(rec.remarks) + "</p>" : "") +
      '<p class="or-foot">This is a system-generated receipt of CloudClearance MC.</p>' +
    "</div>";
  }

  // Builds the student clearance (one format for the Dean's preview, the Administrator's View and
  // the student's copy). It shows no certificate number and no payments: the student's payments are
  // in their official receipts. opts.editable: the Dean's editor (the signature can be dragged).
  var YEAR_WORDS = { 1: "First Year", 2: "Second Year", 3: "Third Year", 4: "Fourth Year" };

  function clearanceHtml(req, doc, opts) {
    opts = opts || {};
    doc = doc || req.doc || clearanceDraft(req.id);
    var stu = student(req.studentId);
    var released = req.status === "confirmed";
    var sig = doc.signature;
    var deanName = doc.dean && doc.dean.name ? doc.dean.name : "";
    // The wording: the one saved with this clearance (older clearances: the standard wording)
    var tx = doc.text && doc.text.body1 ? doc.text : CLEARANCE_TEXT;
    var para = function (s) { return escHtml(s).replace(/\n/g, "<br>"); };

    // The signature can be placed anywhere on the clearance: dx and dy are its distance in pixels
    // from the middle top of the signature area (older drafts used x and y in percent)
    var sigPos = sig && sig.dx != null
      ? "left:calc(50% + " + sig.dx + "px);top:" + sig.dy + "px;"
      : sig ? "left:" + sig.x + "%;top:" + sig.y + "%;" : "";
    var sigImg = sig && sig.src
      ? '<img class="cl-sig-img" data-sig-img src="' + sig.src + '" alt="Signature of the Dean" draggable="false" ' +
        'style="' + sigPos + "height:" + Math.round(64 * sig.size / 100) + 'px">'
      : (opts.editable ? '<span class="cl-sig-empty">Dean’s signature goes here</span>' : "");

    return '<div class="cl-doc">' +
      (released ? "" : '<p class="cl-preview-tag">' + (req.status === "signed" ? "SIGNED · NOT YET RELEASED" : "PREVIEW · NOT YET SIGNED") + "</p>") +
      '<div class="cl-head">' +
        '<p class="cl-school">MABINI COLLEGES, INC.</p>' +
        '<p class="cl-address">Daet, Camarines Norte</p>' +
        '<h3 class="cl-title">STUDENT CLEARANCE</h3>' +
        '<p class="cl-year">Academic Year ' + escHtml(doc.schoolYear || schoolTerm().schoolYear) + "</p>" +
      "</div>" +
      '<div class="cl-body">' +
        '<p class="cl-lead">' + para(tx.lead || "") + "</p>" +
        '<p class="cl-name">' + escHtml(stu.name).toUpperCase() + "</p>" +
        '<p class="cl-program">Bachelor of Science in Computer Science</p>' +
        '<p class="cl-level">' + YEAR_WORDS[termYear(req.term)] + "</p>" +
        // A blank line in the Dean's text starts a new paragraph
        [tx.body1, tx.body2].join("\n\n").split(/\n\s*\n/).filter(function (s) { return s.trim(); })
          .map(function (s) { return '<p class="cl-text">' + para(s.trim()) + "</p>"; }).join("") +
      "</div>" +
      '<div class="cl-sign">' +
        '<p class="cl-sign-caption">Approved by:</p>' +
        '<div class="cl-sig-area" data-sig-area>' + sigImg + "</div>" +
        '<span class="cl-sign-line"></span>' +
        '<span class="cl-sign-name">' + (deanName ? escHtml(deanName).toUpperCase() : "DEAN") + "</span>" +
        '<span class="cl-sign-role">College Dean</span>' +
      "</div>" +
    "</div>";
  }

  // Before any change is made, the page makes sure it has the newest data. Without this, a page
  // that was open for a while (for example the administrator's) could save its older copy and undo
  // what another portal just did (for example the Dean's signature). Live: it asks the server for the
  // data version and reloads only when someone else saved. Browser storage: it reads the saved copy again.
  function fresh() {
    if (serverReady()) {
      var x = serverCall("GET", API + "/version");
      var v = null;
      try { v = JSON.parse(x.responseText).version; } catch (e) { v = null; }
      if (v !== null && v !== remoteVersion) load();
      return;
    }
    load();
  }

  var api = {
    KEY: KEY,
    DEPTS: DEPTS,
    METHODS: METHODS,
    validStudentNumber: validStudentNumber,
    nextStudentNumber: nextStudentNumber,
    verifyAuditTrail: verifyAuditTrail,
    CLEARANCE_TEXT: CLEARANCE_TEXT,
    clearanceTextDefault: clearanceTextDefault,
    saveClearanceText: saveClearanceText,
    studentIdHelp: studentIdHelp,
    checkNewStudentNumber: checkNewStudentNumber,
    OFFICES: OFFICES,
    schoolTerm: schoolTerm,
    clearanceDraft: clearanceDraft,
    saveClearanceDraft: saveClearanceDraft,
    clearanceHtml: clearanceHtml,
    load: load,
    get: function () { return state; },
    reset: reset,
    startRealData: startRealData,
    hasSampleData: hasSampleData,
    adminRegistered: adminRegistered,
    registerAdmin: registerAdmin,
    changeStudentPassword: changeStudentPassword,
    student: student,
    requestOf: requestOf,
    requestStatus: requestStatus,
    waitingOn: waitingOn,
    SEMS: SEMS,
    SEM_LABEL: SEM_LABEL,
    SEM_NAME: SEM_NAME,
    YEARS: YEARS,
    LAST_TERM: LAST_TERM,
    termYear: termYear,
    termSem: termSem,
    termYearLabel: termYearLabel,
    termLabel: termLabel,
    currentTerm: currentTerm,
    termDone: termDone,
    termState: termState,
    enrollment: enrollment,
    setEnrollment: setEnrollment,
    enrollStatus: enrollStatus,
    enrollPhase: enrollPhase,
    dateText: dateText,
    enroll: enroll,
    setStudentTerm: setStudentTerm,
    archiveStudent: archiveStudent,
    restoreStudent: restoreStudent,
    requestOpenDate: requestOpenDate,
    schoolSem: schoolSem,
    unfinishedIn: unfinishedIn,
    canStartSem: canStartSem,
    requestsOpen: requestsOpen,
    saveRequestDate: saveRequestDate,
    decideItem: decideItem,
    decidePayment: decidePayment,
    setUserStatus: setUserStatus,
    addUser: addUser,
    markRead: markRead,
    markAllRead: markAllRead,
    saveProfile: saveProfile,
    savePhoto: savePhoto,
    savePreferences: savePreferences,
    markPasswordChanged: markPasswordChanged,
    changePassword: changePassword,
    ADMIN_SESSION_KEY: ADMIN_SESSION_KEY,
    adminSignIn: adminSignIn,
    SIGNATORY_TITLE: SIGNATORY_TITLE,
    signatory: signatory,
    signatorySessionKey: sessionKey,
    registerSignatory: registerSignatory,
    signatorySignIn: signatorySignIn,
    signatorySignOut: signatorySignOut,
    saveSignatoryProfile: saveSignatoryProfile,
    removeSignatory: removeSignatory,
    changeSignatoryPassword: changeSignatoryPassword,
    saveSignatorySignature: saveSignatorySignature,
    treasurerConfirm: treasurerConfirm,
    paymentStage: paymentStage,
    treasurerReturn: treasurerReturn,
    deanSign: deanSign,
    releaseClearance: releaseClearance,
    adminSignOut: adminSignOut,
    removeUser: removeUser,
    requestAdminAccount: requestAdminAccount,
    userByEmail: userByEmail,
    studentByNumber: studentByNumber,
    studentByContact: studentByContact,
    registerStudent: registerStudent,
    currentStudent: currentStudent,
    signOutStudent: signOutStudent,
    setStudentMe: setStudentMe,
    recordStudentSignIn: recordStudentSignIn,
    studentPasswordOk: studentPasswordOk,
    startLiveSync: startLiveSync,
    isLive: function () { return serverReady(); },
    submitRequest: submitRequest,
    resubmitItem: resubmitItem,
    addReceipt: addReceipt,
    flagPaymentReview: flagPaymentReview,
    markStudentRead: markStudentRead,
    markAllStudentRead: markAllStudentRead,
    saveStudentContact: saveStudentContact,
    payment: payment,
    receiptOfPayment: receiptOfPayment,
    receiptById: receiptById,
    receiptDraft: receiptDraft,
    clearanceReadiness: clearanceReadiness,
    requestClearance: requestClearance,
    returnClearance: returnClearance,
    confirmedPaymentsOf: confirmedPaymentsOf,
    settlementsOf: settlementsOf,
    FEE_TYPES: FEE_TYPES,
    FEE_DEFAULTS: FEE_DEFAULTS,
    feeById: feeById,
    feeStudents: feeStudents,
    feePaidCount: feePaidCount,
    feeWho: feeWho,
    addFee: addFee,
    updateFee: updateFee,
    removeFee: removeFee,
    restoreFee: restoreFee,
    settlementSummary: settlementSummary,
    saveReceiptDraft: saveReceiptDraft,
    issueReceipt: issueReceipt,
    receiptTotal: receiptTotal,
    amountInWords: amountInWords,
    receiptHtml: receiptHtml
  };

  // Every function that changes the data starts from the newest data first
  ["addReceipt", "addUser", "archiveStudent", "changePassword", "changeSignatoryPassword", "deanSign", "decideItem",
   "decidePayment", "enroll", "flagPaymentReview", "issueReceipt", "markAllRead", "markAllStudentRead", "markPasswordChanged",
   "markRead", "markStudentRead", "registerSignatory", "registerStudent", "saveClearanceText", "releaseClearance", "removeSignatory", "removeUser",
   "requestAdminAccount", "requestClearance", "restoreStudent", "resubmitItem", "returnClearance", "saveClearanceDraft",
   "savePhoto", "savePreferences", "saveProfile", "saveReceiptDraft", "saveRequestDate", "saveSignatoryProfile",
   "saveSignatorySignature", "saveStudentContact", "setEnrollment", "setStudentTerm", "setUserStatus", "submitRequest",
   "treasurerConfirm", "treasurerReturn", "addFee", "updateFee", "removeFee", "restoreFee", "startRealData", "registerAdmin", "changeStudentPassword",
   "adminSignIn", "adminSignOut", "signatorySignIn", "signatorySignOut", "signOutStudent", "recordStudentSignIn"].forEach(function (name) {
    var fn = api[name];
    if (typeof fn !== "function") return;
    api[name] = function () { fresh(); return fn.apply(null, arguments); };
  });

  return api;
})();

// Live updates between computers, and the "Live data" note on the dashboards
if (typeof window !== "undefined") window.addEventListener("load", function () {
  if (!CCData.isLive()) return;
  CCData.startLiveSync();
  var clear = document.querySelector('.banner[role="note"] [data-action="reset-data"]');
  // Only the administrator can clear the records (accounts and fees are kept)
  if (clear) {
    if (/admin-dashboard/.test(location.pathname)) { clear.textContent = "Clear all records"; clear.setAttribute("data-action", "start-real-data"); }
    else clear.remove();
  }
});
