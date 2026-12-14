package edu.mabini.cloudclearance.model;

import java.time.OffsetDateTime;

/** One row of the "student_notifications" table: a message sent to a student. */
public record StudentNotification(
    Integer id,
    Integer studentId,
    OffsetDateTime sentAt,
    String message,
    Boolean isRead
) {}