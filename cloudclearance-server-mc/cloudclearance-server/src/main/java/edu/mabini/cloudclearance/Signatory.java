package edu.mabini.cloudclearance.model;

import java.time.OffsetDateTime;

/** One row of the "signatories" table: the Treasurer or the Dean (the password is not kept here). */
public record Signatory(
    String role,            // treasurer or dean
    String idNumber,
    String fullName,
    OffsetDateTime registeredAt,
    Boolean hasSignature
) {}