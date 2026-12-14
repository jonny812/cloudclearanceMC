package edu.mabini.cloudclearance.model;

/** One row of the "settlement_students" table: a chosen student of a fee that is for specific students only. */
public record SettlementStudent(
    String settlementId,
    Integer studentId
) {}