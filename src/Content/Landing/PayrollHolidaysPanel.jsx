import { useEffect, useMemo, useState } from "react";
import api from "../../API/api.js";
import { useAuth } from "../../../Context/Context.jsx";

function PayrollHolidaysPanel() {
  const currentYear = new Date().getFullYear();
  const { user, hasPermission } = useAuth();

  const [year, setYear] = useState(currentYear);
  const [yearOptions, setYearOptions] = useState([currentYear]);

  const [nextPayroll, setNextPayroll] = useState(null);
  const [payrollRows, setPayrollRows] = useState([]);
  const [upcomingHolidays, setUpcomingHolidays] = useState([]);
  const [holidayRows, setHolidayRows] = useState([]);

  const [activeTab, setActiveTab] = useState("payroll");
  const [manageMode, setManageMode] = useState(false);
  const [loading, setLoading] = useState(true);

  const [selectedPayrollIds, setSelectedPayrollIds] = useState([]);
  const [selectedHolidayIds, setSelectedHolidayIds] = useState([]);
  const [selectedFederalHolidayIndexes, setSelectedFederalHolidayIndexes] = useState([]);
  const [federalHolidayOverrides, setFederalHolidayOverrides] = useState({});

  const [payrollFormOpen, setPayrollFormOpen] = useState(false);
  const [holidayFormOpen, setHolidayFormOpen] = useState(false);
  const [editingPayroll, setEditingPayroll] = useState(null);
  const [editingHoliday, setEditingHoliday] = useState(null);

  const [payrollForm, setPayrollForm] = useState({
    calendarYear: currentYear,
    periodNumber: "",
    periodStart: "",
    periodEnd: "",
    payDate: "",
    autoGenerateYear: false
  });

  const [holidayForm, setHolidayForm] = useState({
    calendarYear: currentYear,
    holidayName: "",
    observedDate: "",
    notes: "",
    useFederalPreset: true
  });
const yearHasPayroll =
  payrollRows.some(
    row => Number(row.CalendarYear) === Number(payrollForm.calendarYear)
  );
  const canAdmin = Boolean(user && hasPermission("int.dashboard.edit"));

  const federalHolidayPresets = useMemo(() => {
    const targetYear = Number(holidayForm.calendarYear || year || currentYear);

    return getFederalHolidayPresets(targetYear).map((holiday, index) => ({
      ...holiday,
      observedDate: federalHolidayOverrides[index] || holiday.observedDate
    }));
  }, [holidayForm.calendarYear, year, currentYear, federalHolidayOverrides]);

  const sortedHolidayRows = useMemo(() => {
    return [...holidayRows].sort((a, b) => {
      const aDate = getHolidaySortDate(a);
      const bDate = getHolidaySortDate(b);

      if (aDate !== bDate) return aDate.localeCompare(bDate);

      return String(a.HolidayName || "").localeCompare(String(b.HolidayName || ""));
    });
  }, [holidayRows]);

  const summaryHoliday = useMemo(() => {
    if (upcomingHolidays.length === 0) return null;

    const sorted = [...upcomingHolidays].sort((a, b) =>
      dateInputValue(a.ObservedDate).localeCompare(dateInputValue(b.ObservedDate))
    );

    return sorted[0] || null;
  }, [upcomingHolidays]);

  useEffect(() => {
    loadYearOptions();
  }, []);

  useEffect(() => {
    loadPayrollAndHolidays();
  }, [year]);

  function getDateOnly(value) {
    if (!value) return "";
    if (typeof value === "string") return value.slice(0, 10);

    const y = value.getFullYear();
    const m = String(value.getMonth() + 1).padStart(2, "0");
    const d = String(value.getDate()).padStart(2, "0");

    return `${y}-${m}-${d}`;
  }

  function formatDate(value) {
    const dateOnly = getDateOnly(value);
    if (!dateOnly) return "—";

    const [y, m, d] = dateOnly.split("-").map(Number);

    return new Date(y, m - 1, d).toLocaleDateString(undefined, {
      month: "short",
      day: "numeric",
      year: "numeric"
    });
  }

  function dateInputValue(value) {
    return getDateOnly(value);
  }

  function dateFromParts(y, m, d) {
    return `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
  }

  function addDays(dateText, days) {
    const [y, m, d] = dateText.split("-").map(Number);
    const date = new Date(y, m - 1, d);
    date.setDate(date.getDate() + days);
    return dateFromParts(date.getFullYear(), date.getMonth() + 1, date.getDate());
  }

  function observedDate(dateText) {
    const [y, m, d] = dateText.split("-").map(Number);
    const date = new Date(y, m - 1, d);
    const day = date.getDay();

    if (day === 6) date.setDate(date.getDate() - 1);
    if (day === 0) date.setDate(date.getDate() + 1);

    return dateFromParts(date.getFullYear(), date.getMonth() + 1, date.getDate());
  }

  function nthWeekday(y, m, weekday, nth) {
    const date = new Date(y, m - 1, 1);
    let count = 0;

    while (date.getMonth() === m - 1) {
      if (date.getDay() === weekday) {
        count += 1;
        if (count === nth) {
          return dateFromParts(date.getFullYear(), date.getMonth() + 1, date.getDate());
        }
      }

      date.setDate(date.getDate() + 1);
    }

    return "";
  }

  function lastWeekday(y, m, weekday) {
    const date = new Date(y, m, 0);

    while (date.getDay() !== weekday) {
      date.setDate(date.getDate() - 1);
    }

    return dateFromParts(date.getFullYear(), date.getMonth() + 1, date.getDate());
  }

  function getFederalHolidayPresets(y) {
    const thanksgivingDate = nthWeekday(y, 11, 4, 4);

    return [
      {
        holidayName: "New Year's Day",
        holidayDate: dateFromParts(y, 1, 1),
        observedDate: observedDate(dateFromParts(y, 1, 1)),
        notes: "Federal holiday"
      },
      {
        holidayName: "Martin Luther King Jr. Day",
        holidayDate: nthWeekday(y, 1, 1, 3),
        observedDate: nthWeekday(y, 1, 1, 3),
        notes: "Federal holiday"
      },
      {
        holidayName: "Presidents Day",
        holidayDate: nthWeekday(y, 2, 1, 3),
        observedDate: nthWeekday(y, 2, 1, 3),
        notes: "Federal holiday"
      },
      {
        holidayName: "Memorial Day",
        holidayDate: lastWeekday(y, 5, 1),
        observedDate: lastWeekday(y, 5, 1),
        notes: "Federal holiday"
      },
      {
        holidayName: "Juneteenth National Independence Day",
        holidayDate: dateFromParts(y, 6, 19),
        observedDate: observedDate(dateFromParts(y, 6, 19)),
        notes: "Federal holiday"
      },
      {
        holidayName: "Independence Day",
        holidayDate: dateFromParts(y, 7, 4),
        observedDate: observedDate(dateFromParts(y, 7, 4)),
        notes: "Federal holiday"
      },
      {
        holidayName: "Labor Day",
        holidayDate: nthWeekday(y, 9, 1, 1),
        observedDate: nthWeekday(y, 9, 1, 1),
        notes: "Federal holiday"
      },
      {
        holidayName: "Columbus Day",
        holidayDate: nthWeekday(y, 10, 1, 2),
        observedDate: addDays(thanksgivingDate, 1),
        notes: "Observed the day after Thanksgiving"
      },
      {
        holidayName: "Veterans Day",
        holidayDate: dateFromParts(y, 11, 11),
        observedDate: observedDate(dateFromParts(y, 11, 11)),
        notes: "Federal holiday"
      },
      {
        holidayName: "Thanksgiving Day",
        holidayDate: thanksgivingDate,
        observedDate: thanksgivingDate,
        notes: "Federal holiday"
      },
      {
        holidayName: "Christmas Day",
        holidayDate: dateFromParts(y, 12, 25),
        observedDate: observedDate(dateFromParts(y, 12, 25)),
        notes: "Federal holiday"
      }
    ];
  }

  function getExpectedHolidayDate(holidayName, calendarYear) {
    const presets = getFederalHolidayPresets(Number(calendarYear || year));
    const match = presets.find(
      item =>
        String(item.holidayName).toLowerCase() ===
        String(holidayName).toLowerCase()
    );

    return match?.holidayDate || "";
  }

  function getHolidaySortDate(holiday) {
    return getExpectedHolidayDate(holiday.HolidayName, holiday.CalendarYear)
      || dateInputValue(holiday.ObservedDate);
  }

  function getHolidayDisplayNote(holiday) {
    const expectedDate = getExpectedHolidayDate(holiday.HolidayName, holiday.CalendarYear);
    const observed = dateInputValue(holiday.ObservedDate);
    const notes = holiday.Notes || "";

    if (expectedDate && observed && expectedDate !== observed) {
      return `Holiday date: ${formatDate(expectedDate)}. Observed: ${formatDate(observed)}. ${notes}`;
    }

    return notes;
  }

  async function loadYearOptions() {
    try {
      const response = await api.get("/api/landing/years");

      const years =
        Array.isArray(response.data) && response.data.length > 0
          ? response.data
          : [currentYear];

      setYearOptions(years);

      if (!years.includes(year)) {
        setYear(years[0]);
      }
    } catch (err) {
      console.error("Failed to load year options:", err);
      setYearOptions([currentYear]);
    }
  }

  async function loadPayrollAndHolidays() {
    try {
      setLoading(true);

      const [nextPayrollRes, payrollRes, upcomingHolidayRes, holidayRes] =
        await Promise.all([
          api.get("/api/landing/payroll/next"),
          api.get("/api/landing/payroll", { params: { year } }),
          api.get("/api/landing/holidays/upcoming", { params: { limit: 4 } }),
          api.get("/api/landing/holidays", { params: { year } })
        ]);

      setNextPayroll(nextPayrollRes.data || null);
      setPayrollRows(Array.isArray(payrollRes.data) ? payrollRes.data : []);
      setUpcomingHolidays(Array.isArray(upcomingHolidayRes.data) ? upcomingHolidayRes.data : []);
      setHolidayRows(Array.isArray(holidayRes.data) ? holidayRes.data : []);

      setSelectedPayrollIds([]);
      setSelectedHolidayIds([]);
    } catch (err) {
      console.error("Failed to load payroll/holidays:", err);
    } finally {
      setLoading(false);
    }
  }

  function openAddPayroll() {
    setEditingPayroll(null);

    setPayrollForm({
      calendarYear: year,
      periodNumber: "",
      periodStart: "",
      periodEnd: "",
      payDate: "",
      autoGenerateYear: !yearHasPayroll
    });

    setPayrollFormOpen(true);
  }

  function openEditSelectedPayroll() {
    if (selectedPayrollIds.length !== 1) return;

    const row = payrollRows.find(item => item.Id === selectedPayrollIds[0]);
    if (!row) return;

    setEditingPayroll(row);

    setPayrollForm({
      calendarYear: row.CalendarYear,
      periodNumber: row.PeriodNumber,
      periodStart: dateInputValue(row.PeriodStart),
      periodEnd: dateInputValue(row.PeriodEnd),
      payDate: dateInputValue(row.PayDate),
      autoGenerateYear: false
    });

    setPayrollFormOpen(true);
  }

  async function deleteSelectedPayroll() {
    if (selectedPayrollIds.length === 0) return;

    if (!window.confirm(`Delete ${selectedPayrollIds.length} selected pay period(s)?`)) return;

    try {
      await Promise.all(
        selectedPayrollIds.map(id => api.delete(`/api/landing/payroll/${id}`))
      );

      await loadYearOptions();
      await loadPayrollAndHolidays();
    } catch (err) {
      console.error("Failed to delete payroll:", err.response?.data || err.message);
      alert(err.response?.data?.message || "Failed to delete selected pay periods.");
    }
  }

  function togglePayrollSelection(id) {
    setSelectedPayrollIds(previousIds =>
      previousIds.includes(id)
        ? previousIds.filter(itemId => itemId !== id)
        : [...previousIds, id]
    );
  }

  async function savePayroll(event) {
    event.preventDefault();

    try {
      if (!editingPayroll && !yearHasPayroll && payrollForm.autoGenerateYear) {
        await api.post("/api/landing/payroll/generate-year", {
          calendarYear: Number(payrollForm.calendarYear),
          periodStart: payrollForm.periodStart,
          periodEnd: payrollForm.periodEnd,
          payDate: payrollForm.payDate
        });
      } else {
        const payload = {
          calendarYear: Number(payrollForm.calendarYear),
          periodNumber: Number(payrollForm.periodNumber),
          periodStart: payrollForm.periodStart,
          periodEnd: payrollForm.periodEnd,
          payDate: payrollForm.payDate
        };

        if (editingPayroll) {
          await api.put(`/api/landing/payroll/${editingPayroll.Id}`, payload);
        } else {
          await api.post("/api/landing/payroll", payload);
        }
      }

      setPayrollFormOpen(false);
      setEditingPayroll(null);

      await loadYearOptions();
      await loadPayrollAndHolidays();
    } catch (err) {
      console.error("Failed to save payroll:", err.response?.data || err.message);
      alert(err.response?.data?.message || "Failed to save payroll.");
    }
  }

  function openAddHoliday() {
    setEditingHoliday(null);
    setSelectedFederalHolidayIndexes([]);
    setFederalHolidayOverrides({});

    setHolidayForm({
      calendarYear: currentYear,
      holidayName: "",
      observedDate: "",
      notes: "",
      useFederalPreset: true
    });

    setHolidayFormOpen(true);
  }

  function openEditSelectedHoliday() {
    if (selectedHolidayIds.length !== 1) return;

    const row = holidayRows.find(item => item.Id === selectedHolidayIds[0]);
    if (!row) return;

    setEditingHoliday(row);
    setSelectedFederalHolidayIndexes([]);
    setFederalHolidayOverrides({});

    setHolidayForm({
      calendarYear: row.CalendarYear,
      holidayName: row.HolidayName || "",
      observedDate: dateInputValue(row.ObservedDate),
      notes: row.Notes || "",
      useFederalPreset: false
    });

    setHolidayFormOpen(true);
  }

  async function deleteSelectedHolidays() {
    if (selectedHolidayIds.length === 0) return;

    if (!window.confirm(`Delete ${selectedHolidayIds.length} selected holiday(s)?`)) return;

    try {
      await Promise.all(
        selectedHolidayIds.map(id => api.delete(`/api/landing/holidays/${id}`))
      );

      await loadYearOptions();
      await loadPayrollAndHolidays();
    } catch (err) {
      console.error("Failed to delete holidays:", err.response?.data || err.message);
      alert(err.response?.data?.message || "Failed to delete selected holidays.");
    }
  }

  function toggleHolidaySelection(id) {
    setSelectedHolidayIds(previousIds =>
      previousIds.includes(id)
        ? previousIds.filter(itemId => itemId !== id)
        : [...previousIds, id]
    );
  }

  function toggleFederalHolidaySelection(index) {
    setSelectedFederalHolidayIndexes(previousIndexes =>
      previousIndexes.includes(index)
        ? previousIndexes.filter(itemIndex => itemIndex !== index)
        : [...previousIndexes, index]
    );
  }

  function selectAllFederalHolidays() {
    setSelectedFederalHolidayIndexes(federalHolidayPresets.map((_, index) => index));
  }

  function clearFederalHolidaySelections() {
    setSelectedFederalHolidayIndexes([]);
  }

  function updateFederalHolidayObservedDate(index, observedDateValue) {
    setFederalHolidayOverrides(previousValue => ({
      ...previousValue,
      [index]: observedDateValue
    }));
  }

  async function saveHoliday(event) {
    event.preventDefault();

    try {
      if (!editingHoliday && holidayForm.useFederalPreset) {
        if (selectedFederalHolidayIndexes.length === 0) {
          alert("Select at least one holiday.");
          return;
        }

        const existingHolidayResponse = await api.get("/api/landing/holidays", {
  params: {
    year: Number(holidayForm.calendarYear)
  }
});

const existingHolidays = Array.isArray(existingHolidayResponse.data)
  ? existingHolidayResponse.data
  : [];

const existingKeys = new Set(
  existingHolidays.map(holiday =>
    `${Number(holiday.CalendarYear)}|${String(holiday.HolidayName).toLowerCase()}|${dateInputValue(holiday.ObservedDate)}`
  )
);

        const holidaysToCreate = selectedFederalHolidayIndexes
          .map(index => federalHolidayPresets[index])
          .filter(Boolean)
          .filter(holiday => {
const key = `${Number(holidayForm.calendarYear)}|${holiday.holidayName.toLowerCase()}|${holiday.observedDate}`;
            return !existingKeys.has(key);
          });

        if (holidaysToCreate.length === 0) {
          alert("Those holidays are already added.");
          return;
        }

        await Promise.all(
          holidaysToCreate.map(holiday =>
            api.post("/api/landing/holidays", {
              calendarYear: Number(holidayForm.calendarYear),
              holidayName: holiday.holidayName,
              observedDate: holiday.observedDate,
             notes: holiday.notes
            })
          )
        );
      } else {
        const payload = {
          calendarYear: Number(holidayForm.calendarYear),
          holidayName: holidayForm.holidayName.trim(),
          observedDate: holidayForm.observedDate,
          notes: holidayForm.notes.trim()
        };

        if (!payload.holidayName || !payload.observedDate) {
          alert("Holiday name and observed date are required.");
          return;
        }

        if (editingHoliday) {
          await api.put(`/api/landing/holidays/${editingHoliday.Id}`, payload);
        } else {
          await api.post("/api/landing/holidays", payload);
        }
      }

      setHolidayFormOpen(false);
      setEditingHoliday(null);
      setSelectedFederalHolidayIndexes([]);
      setFederalHolidayOverrides({});

      await loadYearOptions();
      await loadPayrollAndHolidays();
    } catch (err) {
      console.error("Failed to save holiday:", err.response?.data || err.message);
      alert(err.response?.data?.message || "Failed to save holiday.");
    }
  }

  return (
    <section className="landing-panel hr-panel hr-panel-large">
      <div className="panel-heading payroll-heading">
        <div>
          <h2>Payroll & Holidays</h2>
          <p>Pay dates, pay periods, and company holidays.</p>
        </div>

        <div className="payroll-heading-actions">
          <select
            className="payroll-year-select"
            value={year}
            onChange={event => setYear(Number(event.target.value))}
          >
            {yearOptions.map(optionYear => (
              <option key={optionYear} value={optionYear}>
                {optionYear}
              </option>
            ))}
          </select>

          {canAdmin && (
            <button type="button" onClick={() => setManageMode(previous => !previous)}>
              {manageMode ? "Done" : "Manage"}
            </button>
          )}
        </div>
      </div>

      {loading ? (
        <div className="empty-state">Loading payroll and holidays...</div>
      ) : (
        <>
          <div className="payroll-summary-card">
            {activeTab === "payroll" ? (
              <div>
                <div className="payroll-summary-label">Next Pay Date</div>

                {nextPayroll ? (
                  <>
                    <div className="payroll-summary-date">
                      {formatDate(nextPayroll.PayDate)}
                    </div>

                    <div className="payroll-summary-period">
                      Period {nextPayroll.PeriodNumber}:{" "}
                      {formatDate(nextPayroll.PeriodStart)} -{" "}
                      {formatDate(nextPayroll.PeriodEnd)}
                    </div>
                  </>
                ) : (
                  <div className="payroll-summary-period">
                    No upcoming pay date found.
                  </div>
                )}
              </div>
            ) : (
              <div>
                <div className="payroll-summary-label">Next Holiday</div>

                {summaryHoliday ? (
                  <>
                    <div className="payroll-summary-date">
                      {formatDate(summaryHoliday.ObservedDate)}
                    </div>

                    <div className="payroll-summary-period">
                      {summaryHoliday.HolidayName}
                      {summaryHoliday.Notes ? ` — ${summaryHoliday.Notes}` : ""}
                    </div>
                  </>
                ) : (
                  <div className="payroll-summary-period">
                    No upcoming holiday found.
                  </div>
                )}
              </div>
            )}
          </div>

          {manageMode && canAdmin && (
            <div className="payroll-action-bar">
              <button type="button" onClick={openAddPayroll}>
                + Pay Period
              </button>

              <button type="button" onClick={openAddHoliday}>
                + Holiday
              </button>

              {selectedPayrollIds.length === 1 && activeTab === "payroll" && (
                <button type="button" onClick={openEditSelectedPayroll}>
                  Edit Pay Period
                </button>
              )}

              {selectedPayrollIds.length > 0 && activeTab === "payroll" && (
                <button type="button" className="danger-action" onClick={deleteSelectedPayroll}>
                  Delete {selectedPayrollIds.length} Pay Period
                  {selectedPayrollIds.length > 1 ? "s" : ""}
                </button>
              )}

              {selectedHolidayIds.length === 1 && activeTab === "holidays" && (
                <button type="button" onClick={openEditSelectedHoliday}>
                  Edit Holiday
                </button>
              )}

              {selectedHolidayIds.length > 0 && activeTab === "holidays" && (
                <button type="button" className="danger-action" onClick={deleteSelectedHolidays}>
                  Delete {selectedHolidayIds.length} Holiday
                  {selectedHolidayIds.length > 1 ? "s" : ""}
                </button>
              )}
            </div>
          )}

          <div className="payroll-tabs">
            <button
              type="button"
              className={activeTab === "payroll" ? "active" : ""}
              onClick={() => setActiveTab("payroll")}
            >
              Payroll Schedule
            </button>

            <button
              type="button"
              className={activeTab === "holidays" ? "active" : ""}
              onClick={() => setActiveTab("holidays")}
            >
              Holidays
            </button>
          </div>

          {activeTab === "payroll" && (
            <div className="payroll-scroll-area">
              {payrollRows.length > 0 ? (
                <table className="payroll-table">
                  <thead>
                    <tr>
                      {manageMode && canAdmin && <th />}
                      <th>#</th>
                      <th>Period Start</th>
                      <th>Period End</th>
                      <th>Pay Date</th>
                    </tr>
                  </thead>

                  <tbody>
                    {payrollRows.map(row => {
                      const selected = selectedPayrollIds.includes(row.Id);

                      return (
                        <tr
                          key={row.Id}
                          className={selected ? "selected-table-row" : ""}
                          onClick={() =>
                            manageMode && canAdmin ? togglePayrollSelection(row.Id) : null
                          }
                        >
                          {manageMode && canAdmin && (
                            <td>
                              <input
                                type="checkbox"
                                checked={selected}
                                onChange={() => togglePayrollSelection(row.Id)}
                                onClick={event => event.stopPropagation()}
                              />
                            </td>
                          )}

                          <td>{row.PeriodNumber}</td>
                          <td>{formatDate(row.PeriodStart)}</td>
                          <td>{formatDate(row.PeriodEnd)}</td>
                          <td>{formatDate(row.PayDate)}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              ) : (
                <div className="empty-state">No payroll schedule found for {year}.</div>
              )}
            </div>
          )}

          {activeTab === "holidays" && (
            <div className="payroll-scroll-area">
              {sortedHolidayRows.length > 0 ? (
                <div className="holiday-list-clean">
                  {sortedHolidayRows.map(holiday => {
                    const selected = selectedHolidayIds.includes(holiday.Id);
                    const expectedDate = getExpectedHolidayDate(
                      holiday.HolidayName,
                      holiday.CalendarYear
                    );
                    const observed = dateInputValue(holiday.ObservedDate);
                    const displayNote = getHolidayDisplayNote(holiday);

                    return (
                      <button
                        type="button"
                        key={holiday.Id}
                        className={[
                          "holiday-clean-card",
                          selected ? "selected-table-row" : ""
                        ].join(" ")}
                        onClick={() =>
                          manageMode && canAdmin ? toggleHolidaySelection(holiday.Id) : null
                        }
                      >
                        {manageMode && canAdmin && (
                          <input
                            type="checkbox"
                            checked={selected}
                            onChange={() => toggleHolidaySelection(holiday.Id)}
                            onClick={event => event.stopPropagation()}
                          />
                        )}

                        <span>
                          <strong>{holiday.HolidayName}</strong>

                          <small>
                            {expectedDate && expectedDate !== observed
                              ? `Holiday date: ${formatDate(expectedDate)} — Observed: ${formatDate(observed)}`
                              : formatDate(observed)}
                          </small>

                          {holiday.Notes && (
  <small>{holiday.Notes}</small>
)}
                        </span>
                      </button>
                    );
                  })}
                </div>
              ) : (
                <div className="empty-state">No holidays found for {year}.</div>
              )}
            </div>
          )}
        </>
      )}

      {payrollFormOpen && (
        <div className="resource-modal-backdrop">
          <form className="resource-modal" onSubmit={savePayroll}>
            <div className="resource-modal-header">
              <h2>
                {editingPayroll
                  ? "Edit Pay Period"
                  : payrollRows.length === 0
                    ? "Create Payroll Schedule"
                    : "Add Pay Period"}
              </h2>

              <button type="button" onClick={() => setPayrollFormOpen(false)}>
                ×
              </button>
            </div>

            <label>
              Calendar Year
              <input
                type="number"
                value={payrollForm.calendarYear}
                onChange={event =>
                  setPayrollForm(previous => ({
                    ...previous,
                    calendarYear: event.target.value
                  }))
                }
                required
              />
            </label>

            {!editingPayroll && !yearHasPayroll && (
              <label className="modal-check-row">
                <input
                  type="checkbox"
                  checked={payrollForm.autoGenerateYear}
                  onChange={event =>
                    setPayrollForm(previous => ({
                      ...previous,
                      autoGenerateYear: event.target.checked
                    }))
                  }
                />
                Automatically generate full year
              </label>
            )}

            {(editingPayroll || payrollRows.length > 0 || !payrollForm.autoGenerateYear) && (
              <label>
                Period Number
                <input
                  type="number"
                  value={payrollForm.periodNumber}
                  onChange={event =>
                    setPayrollForm(previous => ({
                      ...previous,
                      periodNumber: event.target.value
                    }))
                  }
                  required
                />
              </label>
            )}

            <label>
              Period Start
              <input
                type="date"
                value={payrollForm.periodStart}
                onChange={event =>
                  setPayrollForm(previous => ({
                    ...previous,
                    periodStart: event.target.value
                  }))
                }
                required
              />
            </label>

            <label>
              Period End
              <input
                type="date"
                value={payrollForm.periodEnd}
                onChange={event =>
                  setPayrollForm(previous => ({
                    ...previous,
                    periodEnd: event.target.value
                  }))
                }
                required
              />
            </label>

            <label>
              Pay Date
              <input
                type="date"
                value={payrollForm.payDate}
                onChange={event =>
                  setPayrollForm(previous => ({
                    ...previous,
                    payDate: event.target.value
                  }))
                }
                required
              />
            </label>

            <div className="resource-modal-actions">
              <button type="submit">
                {editingPayroll
                  ? "Save"
                  : payrollForm.autoGenerateYear
                    ? "Generate"
                    : "Create"}
              </button>

              <button type="button" onClick={() => setPayrollFormOpen(false)}>
                Cancel
              </button>
            </div>
          </form>
        </div>
      )}

      {holidayFormOpen && (
        <div className="resource-modal-backdrop">
          <form className="resource-modal" onSubmit={saveHoliday}>
            <div className="resource-modal-header">
              <h2>{editingHoliday ? "Edit Holiday" : "Add Holiday"}</h2>

              <button type="button" onClick={() => setHolidayFormOpen(false)}>
                ×
              </button>
            </div>

            {!editingHoliday && (
              <>
                <label>
                  Holiday Year
                  <input
                    type="number"
                    value={holidayForm.calendarYear}
                    onChange={event => {
                      setHolidayForm(previous => ({
                        ...previous,
                        calendarYear: event.target.value
                      }));

                      setFederalHolidayOverrides({});
                      setSelectedFederalHolidayIndexes([]);
                    }}
                    required
                  />
                </label>

                <label className="modal-check-row">
                  <input
                    type="checkbox"
                    checked={holidayForm.useFederalPreset}
                    onChange={event =>
                      setHolidayForm(previous => ({
                        ...previous,
                        useFederalPreset: event.target.checked,
                        holidayName: "",
                        observedDate: "",
                        notes: ""
                      }))
                    }
                  />
                  Choose from federal holidays
                </label>
              </>
            )}

            {!editingHoliday && holidayForm.useFederalPreset && (
              <div className="federal-holiday-picker">
                <div className="federal-holiday-picker-header">
                  <strong>Select holidays</strong>

                  <div>
                    <button type="button" onClick={selectAllFederalHolidays}>
                      Select All
                    </button>

                    <button type="button" onClick={clearFederalHolidaySelections}>
                      Clear
                    </button>
                  </div>
                </div>

                {federalHolidayPresets.map((holiday, index) => {
                  const selected = selectedFederalHolidayIndexes.includes(index);
                  const isObservedDifferent = holiday.observedDate !== holiday.holidayDate;

                  return (
                    <button
                      type="button"
                      key={holiday.holidayName}
                      className={[
                        "federal-holiday-option",
                        selected ? "selected-federal-holiday" : ""
                      ].join(" ")}
                      onClick={() => toggleFederalHolidaySelection(index)}
                    >
                      <input
                        type="checkbox"
                        checked={selected}
                        onChange={() => toggleFederalHolidaySelection(index)}
                        onClick={event => event.stopPropagation()}
                      />

                      <span>
                        <strong>{holiday.holidayName}</strong>

                        <small>Holiday date: {formatDate(holiday.holidayDate)}</small>

                        <label className="observed-date-inline">
                          Observed
                          <input
                            type="date"
                            value={holiday.observedDate}
                            onChange={event =>
                              updateFederalHolidayObservedDate(index, event.target.value)
                            }
                            onClick={event => event.stopPropagation()}
                          />
                        </label>

                        {isObservedDifferent && (
                          <small>Observed on {formatDate(holiday.observedDate)}</small>
                        )}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}

            {(!holidayForm.useFederalPreset || editingHoliday) && (
              <>
                <label>
                  Calendar Year
                  <input
                    type="number"
                    value={holidayForm.calendarYear}
                    onChange={event =>
                      setHolidayForm(previous => ({
                        ...previous,
                        calendarYear: event.target.value
                      }))
                    }
                    required
                  />
                </label>

                <label>
                  Holiday Name
                  <input
                    value={holidayForm.holidayName}
                    onChange={event =>
                      setHolidayForm(previous => ({
                        ...previous,
                        holidayName: event.target.value
                      }))
                    }
                    required
                  />
                </label>

                <label>
                  Observed Date
                  <input
                    type="date"
                    value={holidayForm.observedDate}
                    onChange={event =>
                      setHolidayForm(previous => ({
                        ...previous,
                        observedDate: event.target.value
                      }))
                    }
                    required
                  />
                </label>

                <label>
                  Notes
                  <input
                    value={holidayForm.notes}
                    onChange={event =>
                      setHolidayForm(previous => ({
                        ...previous,
                        notes: event.target.value
                      }))
                    }
                  />
                </label>
              </>
            )}

            {!editingHoliday && holidayForm.useFederalPreset && (
              <div className="empty-state">
                Selected holidays will be added for {holidayForm.calendarYear}.
                You can adjust each observed date before saving.
              </div>
            )}

            <div className="resource-modal-actions">
              <button type="submit">
                {editingHoliday
                  ? "Save"
                  : holidayForm.useFederalPreset
                    ? `Add ${selectedFederalHolidayIndexes.length || ""} Holiday${
                        selectedFederalHolidayIndexes.length === 1 ? "" : "s"
                      }`
                    : "Create"}
              </button>

              <button type="button" onClick={() => setHolidayFormOpen(false)}>
                Cancel
              </button>
            </div>
          </form>
        </div>
      )}
    </section>
  );
}

export default PayrollHolidaysPanel;