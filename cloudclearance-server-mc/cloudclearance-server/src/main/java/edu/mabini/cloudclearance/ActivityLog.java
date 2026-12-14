package edu.mabini.cloudclearance.model;

import java.time.OffsetDateTime;

/** One row of the "activity_log" table: an action done in the system. */
public record ActivityLog(
    Integer id,
    OffsetDateTime loggedAt,
    String actor,
    String role,
    String type,
    String action,
    String detail,
    Integer studentId
) {}