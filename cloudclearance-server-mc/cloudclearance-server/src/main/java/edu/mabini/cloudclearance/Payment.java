package edu.mabini.cloudclearance.model;

import java.math.BigDecimal;
import java.time.OffsetDateTime;

/** One row of the "payments" table: a payment a student made (GCash, Maya or Land Bank). */
public record Payment(
    Integer id,
    Integer studentId,
    Integer term,
    String referenceNo,
    String method,
    String purpose,
    BigDecimal amount,
    OffsetDateTime paidAt,
    String status,          // pending, verified or rejected
    String note
) {}