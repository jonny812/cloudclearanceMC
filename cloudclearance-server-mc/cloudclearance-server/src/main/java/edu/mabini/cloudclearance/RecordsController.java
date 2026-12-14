package edu.mabini.cloudclearance;

import java.util.List;

import org.springframework.jdbc.core.DataClassRowMapper;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.bind.annotation.CrossOrigin;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import edu.mabini.cloudclearance.model.ActivityLog;
import edu.mabini.cloudclearance.model.ClearanceRequest;
import edu.mabini.cloudclearance.model.OfficialReceipt;
import edu.mabini.cloudclearance.model.Payment;
import edu.mabini.cloudclearance.model.PaymentItem;
import edu.mabini.cloudclearance.model.SchoolSettings;
import edu.mabini.cloudclearance.model.Settlement;
import edu.mabini.cloudclearance.model.SettlementStudent;
import edu.mabini.cloudclearance.model.Signatory;
import edu.mabini.cloudclearance.model.Student;
import edu.mabini.cloudclearance.model.StudentNotification;

/**
 * Reads the real database tables (students, payments, official_receipts, clearance_requests, ...)
 * and returns them as Java objects (the classes in the "model" folder), shown as JSON.
 * Read only: the system still saves through StateController, and the database copies the data into
 * these tables (see real-tables.sql).
 *
 * Open in the browser, for example:
 *   http://localhost:8080/api/records/students
 *   http://localhost:8080/api/records/students/240694/payments
 *   http://localhost:8080/api/records/settlements/active
 */
@RestController
@RequestMapping("/api/records")
@CrossOrigin(origins = "*")
public class RecordsController {

    private final JdbcTemplate db;

    public RecordsController(JdbcTemplate db) {
        this.db = db;
    }

    private <T> List<T> list(Class<T> type, String sql, Object... args) {
        return db.query(sql, new DataClassRowMapper<>(type), args);
    }

    @GetMapping("/students")
    public List<Student> students() {
        return list(Student.class, "select * from students order by current_term desc, full_name");
    }

    // Every fee set in Fee Management (active, removed and older versions)
    @GetMapping("/settlements")
    public List<Settlement> settlements() {
        return list(Settlement.class, "select * from settlements order by semester, fee_type, name");
    }

    // Only the fees students pay now
    @GetMapping("/settlements/active")
    public List<Settlement> activeSettlements() {
        return list(Settlement.class, "select * from settlements where status = 'active' order by semester, fee_type, name");
    }

    // The chosen students of the fees that are for specific students only
    @GetMapping("/settlement-students")
    public List<SettlementStudent> settlementStudents() {
        return list(SettlementStudent.class, "select * from settlement_students order by settlement_id, student_id");
    }

    @GetMapping("/payments")
    public List<Payment> payments() {
        return list(Payment.class, "select * from payments order by paid_at desc");
    }

    @GetMapping("/payment-items")
    public List<PaymentItem> paymentItems() {
        return list(PaymentItem.class, "select * from payment_items order by payment_id");
    }

    @GetMapping("/official-receipts")
    public List<OfficialReceipt> officialReceipts() {
        return list(OfficialReceipt.class, "select * from official_receipts order by requested_at desc");
    }

    @GetMapping("/clearance-requests")
    public List<ClearanceRequest> clearanceRequests() {
        return list(ClearanceRequest.class, "select * from clearance_requests order by requested_at desc");
    }

    @GetMapping("/signatories")
    public List<Signatory> signatories() {
        return list(Signatory.class, "select * from signatories order by role");
    }

    @GetMapping("/settings")
    public List<SchoolSettings> settings() {
        return list(SchoolSettings.class, "select * from school_settings");
    }

    @GetMapping("/activity-log")
    public List<ActivityLog> activityLog() {
        return list(ActivityLog.class, "select * from activity_log order by logged_at desc");
    }

    @GetMapping("/student-notifications")
    public List<StudentNotification> studentNotifications() {
        return list(StudentNotification.class, "select * from student_notifications order by sent_at desc");
    }

    // One student's payments, by Student ID number (for example 240694)
    @GetMapping("/students/{studentNumber}/payments")
    public List<Payment> paymentsOf(@PathVariable String studentNumber) {
        return list(Payment.class,
            "select p.* from payments p join students s on s.id = p.student_id where s.student_number = ? order by p.paid_at desc",
            studentNumber);
    }
}