package edu.mabini.cloudclearance.model;

import java.time.LocalDate;

/** The one row of the "school_settings" table: the semester now, clearance request dates and enrollment dates. */
public record SchoolSettings(
    Integer id,
    Integer semesterNow,
    LocalDate requestOpen1stSem,
    LocalDate requestOpen2ndSem,
    Boolean enrollmentOpen,
    Integer enrollmentSemester,
    LocalDate enrollmentStart,
    LocalDate enrollmentEnd
) {}