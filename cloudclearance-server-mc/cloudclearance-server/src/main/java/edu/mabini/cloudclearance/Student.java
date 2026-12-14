package edu.mabini.cloudclearance.model;

/** One row of the "students" table: a BSCS student of the College of Computer Studies. */
public record Student(
    Integer id,
    String studentNumber,   // for example 240694
    String fullName,
    String program,         // BSCS
    String yearLevel,       // 1st Year to 4th Year
    String contactNo,
    Integer currentTerm,    // 1 = 1st Year 1st sem ... 8 = 4th Year 2nd sem
    Integer startTerm,
    String status           // active or archived
) {}