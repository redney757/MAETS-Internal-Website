//.................................IMPORTS..............................................//
import { sql, getDatabase } from "../../Core/Database/connection.js";
/**
 * @async @function getNextPayrollPeriod() retrieves the next active payroll period from the database.
 * @returns {Object|null} The next active payroll period object or null if none found
 * Pseudocode:
 * WAIT for database connection pool to be ready
 * EXECUTE the SQL query to retrieve the next active payroll period
 * RETURN the next active payroll period object or null if none found
 */
export async function getNextPayrollPeriod() {
  const pool = await getDatabase();

  const result = await pool.request().query(`
    SELECT TOP 1
      Id,
      CalendarYear,
      PeriodNumber,
      PeriodStart,
      PeriodEnd,
      PayDate,
      CreatedAt,
      CreatedBy,
      UpdatedAt,
      UpdatedBy
    FROM dbo.Payroll_Periods
    WHERE IsActive = 1
      AND PayDate >= CAST(GETDATE() AS DATE)
    ORDER BY PayDate ASC;
  `);

  return result.recordset[0] || null;
}
/**
 * @async @function getPayrollPeriodsByYear() retrieves payroll periods for a specific year from the database.
 * @param {number} year - The year for which to retrieve payroll periods
 * @returns {Array} An array of payroll period objects
 * Pseudocode:
 * WAIT for database connection pool to be ready
 * SPECIFY the input parameters for the SQL query
 * EXECUTE the SQL query to retrieve payroll periods for the specified year
 * RETURN the array of payroll period objects
 */
export async function getPayrollPeriodsByYear(year) {
  const pool = await getDatabase();

  const result = await pool.request()
    .input("year", sql.Int, Number(year))
    .query(`
      SELECT
        Id,
        CalendarYear,
        PeriodNumber,
        PeriodStart,
        PeriodEnd,
        PayDate,
        CreatedAt,
        CreatedBy,
        UpdatedAt,
        UpdatedBy
      FROM dbo.Payroll_Periods
      WHERE IsActive = 1
        AND CalendarYear = @year
      ORDER BY PeriodNumber ASC, PeriodStart ASC;
    `);

  return result.recordset || [];
}
/**
 * @async @function createPayrollPeriod() creates a new payroll period in the database.
 * @param {Object} params - The parameters for creating the payroll period
 * @param {number} params.calendarYear - The calendar year of the payroll period
 * @param {number} params.periodNumber - The period number of the payroll period
 * @param {Date|string} params.periodStart - The start date of the payroll period
 * @param {Date|string} params.periodEnd - The end date of the payroll period
 * @param {Date|string} params.payDate - The pay date of the payroll period
 * @param {string} [params.createdBy="SYSTEM"] - The user who created the payroll period
 * @returns {Object} The created payroll period object
 * Pseudocode:
 * WAIT for database connection pool to be ready
 * SPECIFY the input parameters for the SQL query
 * EXECUTE the SQL query to insert a new payroll period into the database
 * RETURN the created payroll period object
 */
export async function createPayrollPeriod({
  calendarYear,
  periodNumber,
  periodStart,
  periodEnd,
  payDate,
  createdBy
}) {
  const pool = await getDatabase();

  const result = await pool.request()
    .input("calendarYear", sql.Int, Number(calendarYear))
    .input("periodNumber", sql.Int, Number(periodNumber))
    .input("periodStart", sql.Date, periodStart)
    .input("periodEnd", sql.Date, periodEnd)
    .input("payDate", sql.Date, payDate)
    .input("createdBy", sql.NVarChar(255), createdBy || "SYSTEM")
    .query(`
      INSERT INTO dbo.Payroll_Periods
      (
        CalendarYear,
        PeriodNumber,
        PeriodStart,
        PeriodEnd,
        PayDate,
        CreatedBy
      )
      OUTPUT INSERTED.*
      VALUES
      (
        @calendarYear,
        @periodNumber,
        @periodStart,
        @periodEnd,
        @payDate,
        @createdBy
      );
    `);

  return result.recordset[0];
}

/**
 * @async @function updatePayrollPeriod() updates an existing payroll period in the database.
 * @param {Object} params - The parameters for updating the payroll period
 * @param {number} params.id - The ID of the payroll period to update
 * @param {number} [params.calendarYear] - The new calendar year of the payroll period
 * @param {number} [params.periodNumber] - The new period number of the payroll period
 * @param {Date|string} [params.periodStart] - The new start date of the payroll period
 * @param {Date|string} [params.periodEnd] - The new end date of the payroll period
 * @param {Date|string} [params.payDate] - The new pay date of the payroll period
 * @param {string} [params.updatedBy="SYSTEM"] - The user who made the update
 * @returns {Object} The updated payroll period object
 * Pseudocode:
 * WAIT for database connection pool to be ready
 * SPECIFY the input parameters for the SQL query
 * EXECUTE the SQL query to update the payroll period in the database
 * RETURN the updated payroll period object
 */
export async function updatePayrollPeriod({
  id,
  calendarYear,
  periodNumber,
  periodStart,
  periodEnd,
  payDate,
  updatedBy
}) {
  const pool = await getDatabase();

  const result = await pool.request()
    .input("id", sql.Int, Number(id))
    .input("calendarYear", sql.Int, Number(calendarYear))
    .input("periodNumber", sql.Int, Number(periodNumber))
    .input("periodStart", sql.Date, periodStart)
    .input("periodEnd", sql.Date, periodEnd)
    .input("payDate", sql.Date, payDate)
    .input("updatedBy", sql.NVarChar(255), updatedBy || "SYSTEM")
    .query(`
      UPDATE dbo.Payroll_Periods
      SET
        CalendarYear = @calendarYear,
        PeriodNumber = @periodNumber,
        PeriodStart = @periodStart,
        PeriodEnd = @periodEnd,
        PayDate = @payDate,
        UpdatedAt = SYSDATETIME(),
        UpdatedBy = @updatedBy
      OUTPUT INSERTED.*
      WHERE Id = @id
        AND IsActive = 1;
    `);

  return result.recordset[0] || null;
}
/**
 * @async @function deletePayrollPeriod() deletes an existing payroll period in the database.
 * @param {Object} params - The parameters for deleting the payroll period
 * @param {number} params.id - The ID of the payroll period to delete
 * @param {string} [params.updatedBy="SYSTEM"] - The user who made the deletion
 * @returns {Object} The deleted payroll period object
 * Pseudocode:
 * WAIT for database connection pool to be ready
 * SPECIFY the input parameters for the SQL query
 * EXECUTE the SQL query to delete the payroll period in the database
 * RETURN the deleted payroll period object
 */
export async function deletePayrollPeriod({ id, updatedBy }) {
  const pool = await getDatabase();

  const result = await pool.request()
    .input("id", sql.Int, Number(id))
    .input("updatedBy", sql.NVarChar(255), updatedBy || "SYSTEM")
    .query(`
      UPDATE dbo.Payroll_Periods
      SET
        IsActive = 0,
        UpdatedAt = SYSDATETIME(),
        UpdatedBy = @updatedBy
      OUTPUT INSERTED.*
      WHERE Id = @id
        AND IsActive = 1;
    `);

  return result.recordset[0] || null;
}
/**
 * @async @function generatePayrollPeriodsForYear() generates payroll periods for a specific year in the database.
 * @param {Object} params - The parameters for generating payroll periods
 * @param {number} params.calendarYear - The calendar year for which to generate payroll periods
 * @param {string} params.periodStart - The start date of the first payroll period
 * @param {string} params.periodEnd - The end date of the first payroll period
 * @param {string} params.payDate - The pay date of the first payroll period
 * @param {string} [params.createdBy="SYSTEM"] - The user who created the payroll periods
 * @returns {void}
 * Pseudocode:
 * WAIT for database connection pool to be ready
 * CHECK if payroll periods already exist for the specified year
 * IF payroll periods exist, THROW an error
 * DEFINE helper functions for date manipulation
 * INITIALIZE variables for the current start, end, and pay dates
 * LOOP through the dates, generating payroll periods for the target year
 * INSERT the generated payroll periods into the database
 */
export async function generatePayrollPeriodsForYear({
  calendarYear,
  periodStart,
  periodEnd,
  payDate,
  createdBy
}) {
  const pool = await getDatabase();

  const targetYear = Number(calendarYear);

  const existingResult = await pool.request()
    .input("calendarYear", sql.Int, targetYear)
    .query(`
      SELECT COUNT(*) AS ExistingCount
      FROM dbo.Payroll_Periods
      WHERE CalendarYear = @calendarYear
        AND IsActive = 1;
    `);

  if (existingResult.recordset[0].ExistingCount > 0) {
    throw new Error("Payroll schedule already exists for this year.");
  }
/**
 * @function addDays() adds a specified number of days to a date string in the format "YYYY-MM-DD".
 * @param {string} dateText - The date string in the format "YYYY-MM-DD"
 * @param {number} days - The number of days to add
 * @returns {string} The new date string in the format "YYYY-MM-DD"
 */
  function addDays(dateText, days) {
    const [year, month, day] = dateText.split("-").map(Number);
    const date = new Date(Date.UTC(year, month - 1, day));
    date.setUTCDate(date.getUTCDate() + days);

    return [
      date.getUTCFullYear(),
      String(date.getUTCMonth() + 1).padStart(2, "0"),
      String(date.getUTCDate()).padStart(2, "0")
    ].join("-");
  }
  /**
   * @function getYear() extracts the year from a date string in the format "YYYY-MM-DD".
   * @param {string} dateText - The date string in the format "YYYY-MM-DD"
   * @returns {number} The year extracted from the date string
   */
  function getYear(dateText) {
    return Number(dateText.slice(0, 4));
  }

  let currentStart = periodStart;
  let currentEnd = periodEnd;
  let currentPay = payDate;

  let periodNumber = 1;
  const rows = [];
  
  while (getYear(currentPay) <= targetYear) {
    if (getYear(currentPay) === targetYear) {
      rows.push({
        calendarYear: targetYear,
        periodNumber,
        periodStart: currentStart,
        periodEnd: currentEnd,
        payDate: currentPay
      });

      periodNumber++;
    }

    currentStart = addDays(currentStart, 14);
    currentEnd = addDays(currentEnd, 14);
    currentPay = addDays(currentPay, 14);
  }

  for (const row of rows) {
    await pool.request()
      .input("calendarYear", sql.Int, row.calendarYear)
      .input("periodNumber", sql.Int, row.periodNumber)
      .input("periodStart", sql.Date, row.periodStart)
      .input("periodEnd", sql.Date, row.periodEnd)
      .input("payDate", sql.Date, row.payDate)
      .input("createdBy", sql.NVarChar(255), createdBy || "SYSTEM")
      .query(`
        INSERT INTO dbo.Payroll_Periods
        (
          CalendarYear,
          PeriodNumber,
          PeriodStart,
          PeriodEnd,
          PayDate,
          CreatedBy
        )
        VALUES
        (
          @calendarYear,
          @periodNumber,
          @periodStart,
          @periodEnd,
          @payDate,
          @createdBy
        );
      `);
  }

  return rows;
}
//.................................HOLIDAYS..............................................//

/**
 * @async @function getUpcomingHolidays() retrieves upcoming company holidays from the database.
 * @param {number} [limit=5] - The maximum number of upcoming holidays to retrieve
 * @returns {Array} An array of upcoming holiday objects
 * Pseudocode:
 * WAIT for database connection pool to be ready
 * SPECIFY the input parameters for the SQL query
 * EXECUTE the SQL query to retrieve upcoming holidays from the database
 * RETURN the array of upcoming holiday objects
 */
export async function getUpcomingHolidays(limit = 5) {
  const pool = await getDatabase();

  const result = await pool.request()
    .input("limit", sql.Int, Number(limit))
    .query(`
      SELECT TOP (@limit)
        Id,
        CalendarYear,
        HolidayName,
        ObservedDate,
        Notes,
        CreatedAt,
        CreatedBy,
        UpdatedAt,
        UpdatedBy
      FROM dbo.Company_Holidays
      WHERE IsActive = 1
        AND ObservedDate >= CAST(GETDATE() AS DATE)
      ORDER BY ObservedDate ASC;
    `);

  return result.recordset || [];
}
/**
 * @async @function getHolidaysByYear() retrieves company holidays for a specific year from the database.
 * @param {number} year - The calendar year for which to retrieve holidays
 * @returns {Array} An array of holiday objects for the specified year
 * Pseudocode:
 * WAIT for database connection pool to be ready
 * SPECIFY the input parameters for the SQL query
 * EXECUTE the SQL query to retrieve holidays for the specified year from the database
 * RETURN the array of holiday objects
 */
export async function getHolidaysByYear(year) {
  const pool = await getDatabase();

  const result = await pool.request()
    .input("year", sql.Int, Number(year))
    .query(`
      SELECT
        Id,
        CalendarYear,
        HolidayName,
        ObservedDate,
        Notes,
        CreatedAt,
        CreatedBy,
        UpdatedAt,
        UpdatedBy
      FROM dbo.Company_Holidays
      WHERE IsActive = 1
        AND CalendarYear = @year
      ORDER BY ObservedDate ASC;
    `);

  return result.recordset || [];
}
/**
 * @async @function createHoliday() creates a new company holiday in the database.
 * @param {Object} params - The parameters for creating a holiday
 * @param {number} params.calendarYear - The calendar year for the holiday
 * @param {string} params.holidayName - The name of the holiday
 * @param {string} params.observedDate - The date the holiday is observed
 * @param {string} [params.notes] - Additional notes about the holiday
 * @param {string} [params.createdBy="SYSTEM"] - The user who created the holiday
 * @returns {Object} The created holiday object
 * Pseudocode:
 * WAIT for database connection pool to be ready
 * SPECIFY the input parameters for the SQL query
 * EXECUTE the SQL query to insert the new holiday into the database
 * RETURN the created holiday object
 */
export async function createHoliday({
  calendarYear,
  holidayName,
  observedDate,
  notes,
  createdBy
}) {
  const pool = await getDatabase();

  const result = await pool.request()
    .input("calendarYear", sql.Int, Number(calendarYear))
    .input("holidayName", sql.NVarChar(255), holidayName)
    .input("observedDate", sql.Date, observedDate)
    .input("notes", sql.NVarChar(500), notes || null)
    .input("createdBy", sql.NVarChar(255), createdBy || "SYSTEM")
    .query(`
      INSERT INTO dbo.Company_Holidays
      (
        CalendarYear,
        HolidayName,
        ObservedDate,
        Notes,
        CreatedBy
      )
      OUTPUT INSERTED.*
      VALUES
      (
        @calendarYear,
        @holidayName,
        @observedDate,
        @notes,
        @createdBy
      );
    `);

  return result.recordset[0];
}

/**
 * @async @function updateHoliday() updates an existing company holiday in the database.
 * @param {Object} params - The parameters for updating a holiday
 * @param {number} params.id - The ID of the holiday to update
 * @param {number} params.calendarYear - The calendar year for the holiday
 * @param {string} params.holidayName - The name of the holiday
 * @param {string} params.observedDate - The date the holiday is observed
 * @param {string} [params.notes] - Additional notes about the holiday
 * @param {string} [params.updatedBy="SYSTEM"] - The user who updated the holiday
 * @returns {Object|null} The updated holiday object or null if not found
 * Pseudocode:
 * WAIT for database connection pool to be ready
 * SPECIFY the input parameters for the SQL query
 * EXECUTE the SQL query to update the holiday in the database
 * RETURN the updated holiday object or null if not found
 */
export async function updateHoliday({
  id,
  calendarYear,
  holidayName,
  observedDate,
  notes,
  updatedBy
}) {
  const pool = await getDatabase();

  const result = await pool.request()
    .input("id", sql.Int, Number(id))
    .input("calendarYear", sql.Int, Number(calendarYear))
    .input("holidayName", sql.NVarChar(255), holidayName)
    .input("observedDate", sql.Date, observedDate)
    .input("notes", sql.NVarChar(500), notes || null)
    .input("updatedBy", sql.NVarChar(255), updatedBy || "SYSTEM")
    .query(`
      UPDATE dbo.Company_Holidays
      SET
        CalendarYear = @calendarYear,
        HolidayName = @holidayName,
        ObservedDate = @observedDate,
        Notes = @notes,
        UpdatedAt = SYSDATETIME(),
        UpdatedBy = @updatedBy
      OUTPUT INSERTED.*
      WHERE Id = @id
        AND IsActive = 1;
    `);

  return result.recordset[0] || null;
}

/**
 * @async @function deleteHoliday() deletes a company holiday from the database.
 * @param {Object} params - The parameters for deleting a holiday
 * @param {number} params.id - The ID of the holiday to delete
 * @returns {Object|null} The deleted holiday object or null if not found
 * Pseudocode:
 * WAIT for database connection pool to be ready
 * SPECIFY the input parameters for the SQL query
 * EXECUTE the SQL query to delete the holiday from the database
 * RETURN the deleted holiday object or null if not found
 */
export async function deleteHoliday({ id }) {
  const pool = await getDatabase();

  const result = await pool.request()
    .input("id", sql.Int, Number(id))
    .query(`
      DELETE FROM dbo.Company_Holidays
      OUTPUT DELETED.*
      WHERE Id = @id;
    `);

  return result.recordset[0] || null;
}

/* =========================
   YEARS
========================= */

/**
 * @async @function getPayrollHolidayYears() retrieves distinct calendar years for payroll periods and company holidays.
 * @returns {Array} An array of distinct calendar years
 * Pseudocode:
 * WAIT for database connection pool to be ready
 * EXECUTE the SQL query to retrieve distinct calendar years
 * RETURN the array of distinct calendar years
 */
export async function getPayrollHolidayYears() {
  const pool = await getDatabase();

  const result = await pool.request().query(`
    SELECT DISTINCT CalendarYear
    FROM (
      SELECT CalendarYear
      FROM dbo.Payroll_Periods
      WHERE IsActive = 1

      UNION

      SELECT CalendarYear
      FROM dbo.Company_Holidays
      WHERE IsActive = 1
    ) AS Years
    ORDER BY CalendarYear DESC;
  `);

  const years = result.recordset.map(row => row.CalendarYear);

  if (years.length === 0) {
    years.push(new Date().getFullYear());
  }

  return years;
}

/* =========================
   CALENDAR
========================= */

/**
 * @async @function getCalendarMonth() retrieves calendar events for a specific month and year.
 * @param {Object} params - The parameters for retrieving calendar events
 * @param {number} params.year - The year for the calendar events
 * @param {number} params.month - The month for the calendar events
 * @returns {Array} An array of calendar events
 * Pseudocode:
 * WAIT for database connection pool to be ready
 * SPECIFY the input parameters for the SQL query
 * EXECUTE the SQL query to retrieve calendar events for the specified month and year
 * RETURN the array of calendar events
 */
export async function getCalendarMonth({ year, month }) {
  const pool = await getDatabase();

  const result = await pool.request()
    .input("year", sql.Int, Number(year))
    .input("month", sql.Int, Number(month))
    .query(`
      SELECT
        Id,
        Title,
        EventDate,
        StartTime,
        EndTime,
        EventType,
        Notes
      FROM dbo.vw_Landing_Calendar_Items
      WHERE YEAR(EventDate) = @year
        AND MONTH(EventDate) = @month
      ORDER BY EventDate ASC, EventType ASC, StartTime ASC;
    `);

  return result.recordset || [];
}
/**
 * @async @function getCalendarDay() retrieves calendar events for a specific day.
 * @param {string} date - The date for the calendar events
 * @returns {Array} An array of calendar events
 * Pseudocode:
 * WAIT for database connection pool to be ready
 * SPECIFY the input parameters for the SQL query
 * EXECUTE the SQL query to retrieve calendar events for the specified day
 * RETURN the array of calendar events
 */
export async function getCalendarDay(date) {
  const pool = await getDatabase();

  const result = await pool.request()
    .input("date", sql.Date, date)
    .query(`
      SELECT
        Id,
        Title,
        EventDate,
        StartTime,
        EndTime,
        EventType,
        Notes
      FROM dbo.vw_Landing_Calendar_Items
      WHERE EventDate = @date
      ORDER BY EventType ASC, StartTime ASC;
    `);

  return result.recordset || [];
}

/**
 * @async @function createCalendarEvent() creates a new calendar event in the database.
 * @param {Object} params - The parameters for creating a calendar event
 * @param {string} params.title - The title of the calendar event
 * @param {string} params.eventDate - The date of the calendar event
 * @param {string} [params.startTime] - The start time of the calendar event
 * @param {string} [params.endTime] - The end time of the calendar event
 * @param {string} [params.eventType="EVENT"] - The type of the calendar event
 * @param {string} [params.notes] - Additional notes about the calendar event
 * @param {string} [params.createdBy="SYSTEM"] - The user who created the calendar event
 * @returns {Object} The created calendar event object
 * Pseudocode:
 * WAIT for database connection pool to be ready
 * SPECIFY the input parameters for the SQL query
 * EXECUTE the SQL query to create the calendar event in the database
 * RETURN the created calendar event object
 */
export async function createCalendarEvent({
  title,
  eventDate,
  startTime,
  endTime,
  eventType,
  notes,
  createdBy
}) {
  const pool = await getDatabase();

  const result = await pool.request()
    .input("title", sql.NVarChar(200), title)
    .input("eventDate", sql.Date, eventDate)
    .input("startTime", sql.Time, startTime || null)
    .input("endTime", sql.Time, endTime || null)
    .input("eventType", sql.NVarChar(50), eventType || "EVENT")
    .input("notes", sql.NVarChar(sql.MAX), notes || null)
    .input("createdBy", sql.NVarChar(255), createdBy || "SYSTEM")
    .query(`
      INSERT INTO dbo.Landing_Calendar_Events
      (
        Title,
        EventDate,
        StartTime,
        EndTime,
        EventType,
        Notes,
        CreatedBy
      )
      OUTPUT INSERTED.*
      VALUES
      (
        @title,
        @eventDate,
        @startTime,
        @endTime,
        @eventType,
        @notes,
        @createdBy
      );
    `);

  return result.recordset[0];
}
/**
 * @async @function updateCalendarEvent() updates an existing calendar event in the database.
 * @param {Object} params - The parameters for updating a calendar event
 * @param {number} params.id - The ID of the calendar event to update
 * @param {string} params.title - The title of the calendar event
 * @param {string} params.eventDate - The date of the calendar event
 * @param {string} [params.startTime] - The start time of the calendar event
 * @param {string} [params.endTime] - The end time of the calendar event
 * @param {string} [params.eventType="EVENT"] - The type of the calendar event
 * @param {string} [params.notes] - Additional notes about the calendar event
 * @param {string} [params.updatedBy="SYSTEM"] - The user who updated the calendar event
 * @returns {Object} The updated calendar event object
 * Pseudocode:
 * WAIT for database connection pool to be ready
 * SPECIFY the input parameters for the SQL query
 * EXECUTE the SQL query to update the calendar event in the database
 * RETURN the updated calendar event object
 */
export async function updateCalendarEvent({
  id,
  title,
  eventDate,
  startTime,
  endTime,
  eventType,
  notes,
  updatedBy
}) {
  const pool = await getDatabase();

  const result = await pool.request()
    .input("id", sql.Int, Number(id))
    .input("title", sql.NVarChar(200), title)
    .input("eventDate", sql.Date, eventDate)
    .input("startTime", sql.Time, startTime || null)
    .input("endTime", sql.Time, endTime || null)
    .input("eventType", sql.NVarChar(50), eventType || "EVENT")
    .input("notes", sql.NVarChar(sql.MAX), notes || null)
    .input("updatedBy", sql.NVarChar(255), updatedBy || "SYSTEM")
    .query(`
      UPDATE dbo.Landing_Calendar_Events
      SET
        Title = @title,
        EventDate = @eventDate,
        StartTime = @startTime,
        EndTime = @endTime,
        EventType = @eventType,
        Notes = @notes,
        UpdatedAt = SYSDATETIME(),
        UpdatedBy = @updatedBy
      OUTPUT INSERTED.*
      WHERE Id = @id
        AND IsActive = 1;
    `);

  return result.recordset[0] || null;
}
/**
 * @async @function deleteCalendarEvent() deletes a calendar event from the database.
 * @param {Object} params - The parameters for deleting a calendar event
 * @param {number} params.id - The ID of the calendar event to delete
 * @param {string} [params.updatedBy="SYSTEM"] - The user who deleted the calendar event
 * @returns {Object} The deleted calendar event object
 * Pseudocode:
 * WAIT for database connection pool to be ready
 * SPECIFY the input parameters for the SQL query
 * EXECUTE the SQL query to delete the calendar event in the database
 * RETURN the deleted calendar event object
 */
export async function deleteCalendarEvent({ id, updatedBy }) {
  const pool = await getDatabase();

  const result = await pool.request()
    .input("id", sql.Int, Number(id))
    .input("updatedBy", sql.NVarChar(255), updatedBy || "SYSTEM")
    .query(`
      UPDATE dbo.Landing_Calendar_Events
      SET
        IsActive = 0,
        UpdatedAt = SYSDATETIME(),
        UpdatedBy = @updatedBy
      OUTPUT INSERTED.*
      WHERE Id = @id
        AND IsActive = 1;
    `);

  return result.recordset[0] || null;
}