package edu.mabini.cloudclearance.model;

import java.time.OffsetDateTime;

/** One row of the "clearance_requests" table: a student's request, signed by the Dean and released by the administrator. */
public record ClearanceRequest(
    Integer id,
    Integer studentId,
    Integer term,
    String purpose,
    OffsetDateTime requestedAt,
    String status,          // pending, signed, confirmed (released) or returned
    String note,
    String signedBy,
    OffsetDateTime signedAt,
    String releasedBy,
    OffsetDateTime releasedAt
) {}