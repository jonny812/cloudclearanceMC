package edu.mabini.cloudclearance;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.bind.annotation.CrossOrigin;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/**
 * Live, real data for each role, read from the database tables (see real-tables.sql).
 * Every save in the system updates these tables at once, so these pages always show the
 * newest records: no sample data.
 *
 * Open in the browser, for example:
 *   Student:       http://localhost:8080/api/student/240694
 *   Treasurer:     http://localhost:8080/api/treasurer/payments            (?status=pending)
 *   Dean:          http://localhost:8080/api/dean/clearance-requests      (?status=pending)
 *   Administrator: http://localhost:8080/api/admin/summary
 *                  http://localhost:8080/api/admin/students
 */
@RestController
@RequestMapping("/api")
@CrossOrigin(origins = "*")
public class RoleController {

    private final JdbcTemplate db;

    public RoleController(JdbcTemplate db) {
        this.db = db;
    }

    private List<Map<String, Object>> rows(String sql, Object... args) {
        return db.queryForList(sql, args);
    }

    private long count(String sql, Object... args) {
        Long n = db.queryForObject(sql, Long.class, args);
        return n == null ? 0 : n;
    }

    /* ---------------- Student ---------------- */

    // One student's own records: profile, payments (with what each paid for), official receipts,
    // clearance requests and notifications
    @GetMapping("/student/{studentNumber}")
    public ResponseEntity<Map<String, Object>> student(@PathVariable String studentNumber) {
        List<Map<String, Object>> found = rows(
            "select id, student_number, full_name, program, year_level, contact_no, current_term, start_term, status " +
            "from students where student_number = ?", studentNumber);
        if (found.isEmpty()) return ResponseEntity.notFound().build();
        Map<String, Object> stu = found.get(0);
        Object id = stu.get("id");

        Map<String, Object> out = new LinkedHashMap<>();
        out.put("student", stu);
        out.put("payments", rows(
            "select p.id, p.term, p.reference_no, p.method, p.purpose, p.amount, p.paid_at, p.status, p.note, " +
            "       r.status as receipt_status, r.issued_at as receipt_issued_at, r.confirmed_by " +
            "from payments p left join official_receipts r on r.payment_id = p.id " +
            "where p.student_id = ? order by p.paid_at desc", id));
        out.put("paymentItems", rows(
            "select i.payment_id, i.settlement_id, i.name, i.amount from payment_items i " +
            "join payments p on p.id = i.payment_id where p.student_id = ? order by i.payment_id", id));
        out.put("clearanceRequests", rows(
            "select id, term, purpose, requested_at, status, note, signed_by, signed_at, released_by, released_at " +
            "from clearance_requests where student_id = ? order by term", id));
        out.put("notifications", rows(
            "select id, sent_at, message, is_read from student_notifications where student_id = ? order by sent_at desc", id));
        return ResponseEntity.ok(out);
    }

    /* ---------------- Treasurer ---------------- */

    // Payments to confirm (status=pending), or all of them, with the student and the receipt status
    @GetMapping("/treasurer/payments")
    public List<Map<String, Object>> treasurerPayments(@RequestParam(required = false) String status) {
        String sql =
            "select p.id, s.student_number, s.full_name, s.year_level, p.term, p.reference_no, p.method, p.purpose, " +
            "       p.amount, p.paid_at, p.status, r.status as receipt_status, r.confirmed_by, r.issued_at " +
            "from payments p join students s on s.id = p.student_id " +
            "left join official_receipts r on r.payment_id = p.id ";
        return status == null || status.isBlank()
            ? rows(sql + "order by p.paid_at desc")
            : rows(sql + "where p.status = ? order by p.paid_at", status);
    }

    /* ---------------- Dean ---------------- */

    // Clearance requests to sign (status=pending), signed, released (confirmed) or returned
    @GetMapping("/dean/clearance-requests")
    public List<Map<String, Object>> deanRequests(@RequestParam(required = false) String status) {
        String sql =
            "select q.id, s.student_number, s.full_name, s.year_level, q.term, q.purpose, q.requested_at, q.status, " +
            "       q.signed_by, q.signed_at, q.released_by, q.released_at " +
            "from clearance_requests q join students s on s.id = q.student_id ";
        return status == null || status.isBlank()
            ? rows(sql + "order by q.requested_at desc")
            : rows(sql + "where q.status = ? order by q.requested_at", status);
    }

    /* ---------------- Administrator ---------------- */

    // The numbers on the administrator's dashboard, straight from the database
    @GetMapping("/admin/summary")
    public Map<String, Object> adminSummary() {
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("totalStudents", count("select count(*) from students where status <> 'archived'"));
        out.put("archivedStudents", count("select count(*) from students where status = 'archived'"));
        out.put("requestsWaitingForDean", count("select count(*) from clearance_requests where status = 'pending'"));
        out.put("requestsWaitingForRelease", count("select count(*) from clearance_requests where status = 'signed'"));
        out.put("clearancesReleased", count("select count(*) from clearance_requests where status = 'confirmed'"));
        out.put("requestsReturned", count("select count(*) from clearance_requests where status = 'returned'"));
        out.put("paymentsPending", count("select count(*) from payments where status = 'pending'"));
        out.put("paymentsVerified", count("select count(*) from payments where status = 'verified'"));
        out.put("totalCollected", db.queryForObject(
            "select coalesce(sum(amount), 0) from payments where status = 'verified'", java.math.BigDecimal.class));
        out.put("activeFees", count("select count(*) from settlements where status = 'active'"));
        out.put("settings", rows("select * from school_settings"));
        return out;
    }

    // Every student with their current term, and how many payments and clearances they have
    @GetMapping("/admin/students")
    public List<Map<String, Object>> adminStudents() {
        return rows(
            "select s.id, s.student_number, s.full_name, s.year_level, s.current_term, s.status, s.contact_no, " +
            "       (select count(*) from payments p where p.student_id = s.id) as payments, " +
            "       (select count(*) from clearance_requests q where q.student_id = s.id and q.status = 'confirmed') as clearances_released " +
            "from students s order by s.current_term desc, s.full_name");
    }
}