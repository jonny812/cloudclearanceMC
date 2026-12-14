package edu.mabini.cloudclearance.model;

import java.math.BigDecimal;

/** One row of the "payment_items" table: which settlement a payment covered, and how much. */
public record PaymentItem(
    Integer paymentId,
    String settlementId,
    String name,
    BigDecimal amount
) {}