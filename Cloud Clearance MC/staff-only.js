/* ==========================================================
   CloudClearance MC - staff pages open only on the private address

   The Administrator, Treasurer and Dean pages open only from the Java server
   (the private address, port 8080), for example http://localhost:8080/admin-login.html.
   Opened from the public address (VS Code "Go Live", port 5500) or as a
   double-clicked file, they show "Not available here" and nothing else.

   The student pages (frontindex.html and the rest) are not locked: they are public.
   Later phase: the server will also check the computer's IP address.
   ========================================================== */
(function () {
  var PRIVATE_PORT = "8080";
  if (location.port === PRIVATE_PORT) return;

  // Show the notice, then turn the rest of this page into hidden plain text, so none of its forms
  // or scripts load. (The page itself is not changed: on port 8080 it opens normally.)
  document.write(
    "<title>Not available here</title>" +
    "<style>body{margin:0;min-height:100vh;display:grid;place-items:center;font-family:system-ui,'Segoe UI',sans-serif;background:#0f2747;color:#fff}" +
    ".cc-box{max-width:440px;margin:16px;padding:32px;border-radius:16px;background:#fff;color:#13284a;text-align:center}" +
    ".cc-box h1{margin:0 0 10px;font-size:1.4rem}.cc-box p{margin:0 0 16px;line-height:1.55;color:#3a4b66}.cc-box a{color:#13284a;font-weight:700}</style>" +
    "</head><body><div class=\"cc-box\"><h1>Not available here</h1>" +
    "<p>This page is for the staff of the College of Computer Studies and opens only on the private office address.</p>" +
    "<p><a href=\"frontindex.html\">Go to the student sign-in</a></p></div>" +
    "<plaintext style=\"display:none\">"
  );
})();