package edu.mabini.cloudclearance.model;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.OffsetDateTime;

/**
 * One row of the "settlements" table: a fee set by the administrator in Fee Management
 * (Department, Intrams, Expo or Graduation fee).
 */
public record Settlement(
    String id,
    String feeType,             // Department fee, Intrams fee, Expo fee, Graduation fee
    String name,
    String description,
    BigDecimal amount,
    Integer semester,           // 1 or 2
    String assignTo,            // all, years, students
    String yearLevels,          // for assignTo = years, for example "4th Year"
    LocalDate paymentDeadline,  // may be empty
    String status,              // active, removed, replaced
    OffsetDateTime createdAt,
    OffsetDateTime removedAt,
    String replaces             // the older version this fee took over (after an edit)
) {}