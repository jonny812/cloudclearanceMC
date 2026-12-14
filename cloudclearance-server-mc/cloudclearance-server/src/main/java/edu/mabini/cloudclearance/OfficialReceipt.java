package edu.mabini.cloudclearance.model;

import java.time.LocalDate;
import java.time.OffsetDateTime;

/** One row of the "official_receipts" table: the receipt sent when the Treasurer or the administrator confirms a payment. */
public record OfficialReceipt(
    Integer id,
    Integer paymentId,
    Integer studentId,
    String status,          // to-prepare, draft or issued
    OffsetDateTime requestedAt,
    OffsetDateTime issuedAt,
    LocalDate receiptDate,
    String method,
    String receivedFrom,
    String confirmedBy,
    String confirmedByRole  // Treasurer or Administrator
) {}