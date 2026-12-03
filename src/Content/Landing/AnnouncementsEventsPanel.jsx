import { useEffect, useMemo, useState } from "react";
import api from "../../API/api.js";
import { useAuth } from "../../../Context/Context.jsx";

function AnnouncementsEventsPanel() {
  const today = useMemo(() => new Date(), []);
  const { user, hasPermission } = useAuth();

  const canAdmin = Boolean(user && hasPermission("int.dashboard.edit"));

  const [currentMonth, setCurrentMonth] = useState(today.getMonth());
  const [currentYear, setCurrentYear] = useState(today.getFullYear());
  const [selectedDate, setSelectedDate] = useState(
    new Date(today.getFullYear(), today.getMonth(), today.getDate())
  );

  const [announcements, setAnnouncements] = useState([]);
  const [calendarItems, setCalendarItems] = useState([]);
  const [selectedEvents, setSelectedEvents] = useState([]);
  const [manageMode, setManageMode] = useState(false);

  const [announcementModalOpen, setAnnouncementModalOpen] = useState(false);
  const [eventModalOpen, setEventModalOpen] = useState(false);
  const [editingAnnouncement, setEditingAnnouncement] = useState(null);
  const [editingEvent, setEditingEvent] = useState(null);

  const [announcementForm, setAnnouncementForm] = useState({
    title: "",
    body: "",
    startsAtDate: "",
    startsAtTime: "08:00",
    endsAtDate: "",
    endsAtTime: "17:00",
    allDay: true,
    isPinned: false
  });

  const [eventForm, setEventForm] = useState({
    title: "",
    eventDate: "",
    startTime: "",
    endTime: "",
    eventType: "EVENT",
    notes: ""
  });

  const months = [
    "January", "February", "March", "April", "May", "June",
    "July", "August", "September", "October", "November", "December"
  ];

  const timeOptions = useMemo(() => {
    const options = [];

    for (let hour = 0; hour < 24; hour++) {
      for (let minute = 0; minute < 60; minute += 15) {
        const value = `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`;
        const displayHour = hour % 12 === 0 ? 12 : hour % 12;
        const ampm = hour < 12 ? "AM" : "PM";
        const label = `${displayHour}:${String(minute).padStart(2, "0")} ${ampm}`;

        options.push({ value, label });
      }
    }

    return options;
  }, []);

  useEffect(() => {
    loadAnnouncements();
  }, [manageMode]);

  useEffect(() => {
    loadCalendarMonth();
  }, [currentMonth, currentYear]);

  useEffect(() => {
    setSelectedEvents(getEventsForDate(selectedDate));
  }, [calendarItems, selectedDate]);

  async function loadAnnouncements() {
    const response = await api.get("/api/landing/announcements", {
      params: {
        includeAll: manageMode
      }
    });

    setAnnouncements(Array.isArray(response.data) ? response.data : []);
  }

  async function loadCalendarMonth() {
    const response = await api.get("/api/landing/calendar", {
      params: {
        year: currentYear,
        month: currentMonth + 1
      }
    });

    setCalendarItems(Array.isArray(response.data) ? response.data : []);
  }

  function formatDateKey(dateObj) {
    return [
      dateObj.getFullYear(),
      String(dateObj.getMonth() + 1).padStart(2, "0"),
      String(dateObj.getDate()).padStart(2, "0")
    ].join("-");
  }

  function getItemDateKey(value) {
    if (!value) return "";
    return String(value).slice(0, 10);
  }

  function getEventsForDate(dateObj) {
    const key = formatDateKey(dateObj);

    return calendarItems.filter(item => {
      return getItemDateKey(item.EventDate || item.eventDate) === key;
    });
  }

  function hasEventType(dateObj, type) {
    return getEventsForDate(dateObj).some(item =>
      String(item.EventType || item.eventType).toUpperCase() === type
    );
  }

  const calendarDays = useMemo(() => {
    const firstDay = new Date(currentYear, currentMonth, 1).getDay();
    const daysInMonth = new Date(currentYear, currentMonth + 1, 0).getDate();
    const daysInPrevMonth = new Date(currentYear, currentMonth, 0).getDate();

    const days = [];

    for (let i = firstDay - 1; i >= 0; i--) {
      const dayNumber = daysInPrevMonth - i;
      days.push({
        day: dayNumber,
        otherMonth: true,
        dateObj: new Date(currentYear, currentMonth - 1, dayNumber)
      });
    }

    for (let dayNum = 1; dayNum <= daysInMonth; dayNum++) {
      const dateObj = new Date(currentYear, currentMonth, dayNum);

      days.push({
        day: dayNum,
        otherMonth: false,
        dateObj,
        isToday:
          dayNum === today.getDate() &&
          currentMonth === today.getMonth() &&
          currentYear === today.getFullYear()
      });
    }

    let nextMonthDay = 1;

    while (days.length < 42) {
      days.push({
        day: nextMonthDay,
        otherMonth: true,
        dateObj: new Date(currentYear, currentMonth + 1, nextMonthDay)
      });

      nextMonthDay++;
    }

    return days;
  }, [currentMonth, currentYear, today]);

  function handlePrevMonth() {
    if (currentMonth === 0) {
      setCurrentMonth(11);
      setCurrentYear(prev => prev - 1);
    } else {
      setCurrentMonth(prev => prev - 1);
    }
  }

  function handleNextMonth() {
    if (currentMonth === 11) {
      setCurrentMonth(0);
      setCurrentYear(prev => prev + 1);
    } else {
      setCurrentMonth(prev => prev + 1);
    }
  }

  function handleDayClick(dateObj) {
    setSelectedDate(dateObj);

    if (
      dateObj.getMonth() !== currentMonth ||
      dateObj.getFullYear() !== currentYear
    ) {
      setCurrentMonth(dateObj.getMonth());
      setCurrentYear(dateObj.getFullYear());
    }
  }

  function isSelected(dateObj) {
    return (
      selectedDate.getDate() === dateObj.getDate() &&
      selectedDate.getMonth() === dateObj.getMonth() &&
      selectedDate.getFullYear() === dateObj.getFullYear()
    );
  }

  function openAddAnnouncement() {
    setEditingAnnouncement(null);
    setAnnouncementForm({
      title: "",
      body: "",
      startsAtDate: formatDateKey(selectedDate),
      startsAtTime: "08:00",
      endsAtDate: "",
      endsAtTime: "17:00",
      allDay: true,
      isPinned: false
    });
    setAnnouncementModalOpen(true);
  }

  function splitDateTime(value) {
    if (!value) return { date: "", time: "" };

    const clean = String(value);
    const date = clean.slice(0, 10);
    const time = clean.includes("T") ? clean.slice(11, 16) : "";

    return { date, time };
  }

  function isAllDayAnnouncement(startsAt, endsAt) {
    const starts = splitDateTime(startsAt);
    const ends = splitDateTime(endsAt);

    return (
      (!starts.time || starts.time === "00:00") &&
      (!ends.time || ends.time === "23:59")
    );
  }

  function openEditAnnouncement(announcement) {
    const starts = splitDateTime(announcement.StartsAt);
    const ends = splitDateTime(announcement.EndsAt);
    const allDay = isAllDayAnnouncement(announcement.StartsAt, announcement.EndsAt);

    setEditingAnnouncement(announcement);
    setAnnouncementForm({
      title: announcement.Title || "",
      body: announcement.Body || "",
      startsAtDate: starts.date,
      startsAtTime: starts.time && starts.time !== "00:00" ? starts.time : "08:00",
      endsAtDate: ends.date,
      endsAtTime: ends.time && ends.time !== "23:59" ? ends.time : "17:00",
      allDay,
      isPinned: Boolean(announcement.IsPinned)
    });
    setAnnouncementModalOpen(true);
  }

  function buildAnnouncementDateTime(date, time, allDay, endOfDay = false) {
    if (!date) return null;

    if (allDay) {
      return endOfDay ? `${date}T23:59:59` : `${date}T00:00:00`;
    }

    return `${date}T${time || "00:00"}:00`;
  }

  async function saveAnnouncement(event) {
    event.preventDefault();

    const payload = {
      title: announcementForm.title.trim(),
      body: announcementForm.body.trim(),
      startsAt: buildAnnouncementDateTime(
        announcementForm.startsAtDate,
        announcementForm.startsAtTime,
        announcementForm.allDay,
        false
      ),
      endsAt: buildAnnouncementDateTime(
        announcementForm.endsAtDate,
        announcementForm.endsAtTime,
        announcementForm.allDay,
        true
      ),
      sortOrder: 0,
      isPinned: announcementForm.isPinned
    };

    if (editingAnnouncement) {
      await api.put(`/api/landing/announcements/${editingAnnouncement.Id}`, payload);
    } else {
      await api.post("/api/landing/announcements", payload);
    }

    setAnnouncementModalOpen(false);
    setEditingAnnouncement(null);
    await loadAnnouncements();
  }

  async function deleteAnnouncement(announcement) {
    if (!window.confirm(`Delete announcement "${announcement.Title}"?`)) return;

    await api.delete(`/api/landing/announcements/${announcement.Id}`);
    await loadAnnouncements();
  }

  function openAddEvent() {
    setEditingEvent(null);
    setEventForm({
      title: "",
      eventDate: formatDateKey(selectedDate),
      startTime: "",
      endTime: "",
      eventType: "EVENT",
      notes: ""
    });
    setEventModalOpen(true);
  }

  function openEditEvent(eventItem) {
    setEditingEvent(eventItem);
    setEventForm({
      title: eventItem.Title || "",
      eventDate: eventItem.EventDate ? eventItem.EventDate.slice(0, 10) : "",
      startTime: eventItem.StartTime ? eventItem.StartTime.slice(0, 5) : "",
      endTime: eventItem.EndTime ? eventItem.EndTime.slice(0, 5) : "",
      eventType: eventItem.EventType || "EVENT",
      notes: eventItem.Notes || ""
    });
    setEventModalOpen(true);
  }

  async function saveEvent(event) {
    event.preventDefault();

    const payload = {
      title: eventForm.title.trim(),
      eventDate: eventForm.eventDate,
      startTime: eventForm.startTime || null,
      endTime: eventForm.endTime || null,
      eventType: eventForm.eventType,
      notes: eventForm.notes.trim()
    };

    if (editingEvent) {
      await api.put(`/api/landing/calendar/${editingEvent.Id}`, payload);
    } else {
      await api.post("/api/landing/calendar", payload);
    }

    setEventModalOpen(false);
    setEditingEvent(null);
    await loadCalendarMonth();
  }

  async function deleteEvent(eventItem) {
    if (!window.confirm(`Delete event "${eventItem.Title}"?`)) return;

    await api.delete(`/api/landing/calendar/${eventItem.Id}`);
    await loadCalendarMonth();
  }

  function formatEventTime(item) {
    const start = item.StartTime ? item.StartTime.slice(0, 5) : "";
    const end = item.EndTime ? item.EndTime.slice(0, 5) : "";

    if (start && end) return `${start} - ${end}`;
    if (start) return start;
    return item.EventType || "Event";
  }

  function formatAnnouncementWindow(item) {
    const starts = splitDateTime(item.StartsAt);
    const ends = splitDateTime(item.EndsAt);

    if (!starts.date && !ends.date) return "Presented indefinitely";

    if (isAllDayAnnouncement(item.StartsAt, item.EndsAt)) {
      if (starts.date && ends.date) {
        return `Presented all day from ${starts.date} through ${ends.date}`;
      }

      if (starts.date) {
        return `Presented all day starting ${starts.date}`;
      }

      return `Presented until ${ends.date}`;
    }

    if (starts.date && ends.date) {
      return `Presented from ${starts.date} ${starts.time || ""} through ${ends.date} ${ends.time || ""}`;
    }

    if (starts.date) {
      return `Presented starting ${starts.date} ${starts.time || ""}`;
    }

    return `Presented until ${ends.date} ${ends.time || ""}`;
  }

  return (
    <section className="landing-panel announcements-events-panel">
      <div className="panel-heading quick-access-heading">
        <div>
          <h2>Calendar & Announcements</h2>
          <p>Company calendar events and internal updates.</p>
        </div>

        {canAdmin && (
          <div className="resource-actions">
            <button type="button" onClick={() => setManageMode(prev => !prev)}>
              {manageMode ? "Done" : "Manage"}
            </button>
          </div>
        )}
      </div>

      {manageMode && canAdmin && (
        <div className="payroll-admin-toolbar">
          <button type="button" onClick={openAddAnnouncement}>
            + Add Announcement
          </button>

          <button type="button" onClick={openAddEvent}>
            + Add Event
          </button>
        </div>
      )}

      <div className="announcements-events-layout">
        <div className="announcements-events-calendar-side">
          <div className="announcements-events-calendar">
            <div className="calendar-header">
              <button type="button" onClick={handlePrevMonth}>‹</button>

              <div className="month-year">
                {months[currentMonth]} {currentYear}
              </div>

              <button type="button" onClick={handleNextMonth}>›</button>
            </div>

            <div className="days">
              <div>Sun</div>
              <div>Mon</div>
              <div>Tue</div>
              <div>Wed</div>
              <div>Thu</div>
              <div>Fri</div>
              <div>Sat</div>
            </div>

            <div className="dates">
              {calendarDays.map((item, index) => {
                const dayEvents = getEventsForDate(item.dateObj);

                return (
                  <button
                    type="button"
                    key={index}
                    className={[
                      "calendar-day",
                      item.otherMonth ? "other-month" : "",
                      item.isToday ? "today" : "",
                      isSelected(item.dateObj) ? "selected-day" : "",
                      dayEvents.length > 0 ? "has-calendar-items" : ""
                    ].join(" ").trim()}
                    onClick={() => handleDayClick(item.dateObj)}
                  >
                    <span>{item.day}</span>

                    {dayEvents.length > 0 && (
                      <div className="calendar-dots">
                        {hasEventType(item.dateObj, "HOLIDAY") && <span className="holiday-dot" />}
                        {hasEventType(item.dateObj, "PAYDAY") && <span className="payday-dot" />}
                        {hasEventType(item.dateObj, "EVENT") && <span className="event-dot" />}
                      </div>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="calendar-selected-events">
            <div className="mini-section-title">
              {months[selectedDate.getMonth()]} {selectedDate.getDate()}, {selectedDate.getFullYear()}
            </div>

            {selectedEvents.length > 0 ? (
              <div className="event-list">
                {selectedEvents.map((eventItem, index) => (
                  <div className="event-card" key={`${eventItem.EventType}-${eventItem.Id}-${index}`}>
                    <div className="event-title">{eventItem.Title}</div>

                    <div className="event-time">
                      {formatEventTime(eventItem)}
                    </div>

                    {eventItem.Notes && (
                      <div className="event-time">
                        {eventItem.Notes}
                      </div>
                    )}

                    {manageMode && canAdmin && eventItem.EventType === "EVENT" && (
                      <div className="payroll-row-actions event-admin-actions">
                        <button type="button" onClick={() => openEditEvent(eventItem)}>
                          Edit
                        </button>

                        <button type="button" onClick={() => deleteEvent(eventItem)}>
                          Delete
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            ) : (
              <div className="empty-state">No events for this day.</div>
            )}
          </div>
        </div>

        <div className="announcements-events-divider" />

        <div className="announcements-events-announcements-side">
          <div className="mini-section-title">Announcements</div>

          {announcements.length > 0 ? (
            <div className="announcement-list">
              {announcements.map(announcement => (
                <div className="announcement-card" key={announcement.Id}>
                  <div className="announcement-title">
                    {announcement.IsPinned ? "Pinned: " : ""}
                    {announcement.Title}
                  </div>

                  <div className="announcement-body">{announcement.Body}</div>

                  {manageMode && (
                    <div className="event-time">
                      {formatAnnouncementWindow(announcement)}
                    </div>
                  )}

                  {manageMode && canAdmin && (
                    <div className="payroll-row-actions event-admin-actions">
                      <button type="button" onClick={() => openEditAnnouncement(announcement)}>
                        Edit
                      </button>

                      <button type="button" onClick={() => deleteAnnouncement(announcement)}>
                        Delete
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          ) : (
            <div className="empty-state">No announcements right now.</div>
          )}
        </div>
      </div>

      {announcementModalOpen && (
        <div className="resource-modal-backdrop">
          <form className="resource-modal" onSubmit={saveAnnouncement}>
            <div className="resource-modal-header">
              <h2>{editingAnnouncement ? "Edit Announcement" : "Add Announcement"}</h2>
              <button type="button" onClick={() => setAnnouncementModalOpen(false)}>×</button>
            </div>

            <label>
              Announcement Title
              <input
                value={announcementForm.title}
                onChange={e => setAnnouncementForm(prev => ({ ...prev, title: e.target.value }))}
                required
              />
            </label>

            <label>
              Announcement Description
              <textarea
                value={announcementForm.body}
                onChange={e => setAnnouncementForm(prev => ({ ...prev, body: e.target.value }))}
                required
              />
            </label>

            <div className="resource-modal-note">
              This announcement will be presented to users only during the window below.
              Use all day for normal announcements, or choose a specific start and end time.
            </div>

            <label>
              Present Starting On
              <input
                type="date"
                value={announcementForm.startsAtDate}
                onChange={e =>
                  setAnnouncementForm(prev => ({ ...prev, startsAtDate: e.target.value }))
                }
                required
              />
            </label>

            <label>
              Stop Presenting On
              <input
                type="date"
                value={announcementForm.endsAtDate}
                onChange={e =>
                  setAnnouncementForm(prev => ({ ...prev, endsAtDate: e.target.value }))
                }
              />
            </label>

            <label className="modal-check-row">
              <input
                type="checkbox"
                checked={announcementForm.allDay}
                onChange={e =>
                  setAnnouncementForm(prev => ({ ...prev, allDay: e.target.checked }))
                }
              />
              Present announcement all day
            </label>

            {!announcementForm.allDay && (
              <div className="announcement-time-grid">
                <label>
                  Start Presenting At
                  <select
                    value={announcementForm.startsAtTime}
                    onChange={e =>
                      setAnnouncementForm(prev => ({ ...prev, startsAtTime: e.target.value }))
                    }
                  >
                    {timeOptions.map(option => (
                      <option key={`announcement-start-${option.value}`} value={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                </label>

                <label>
                  Stop Presenting At
                  <select
                    value={announcementForm.endsAtTime}
                    onChange={e =>
                      setAnnouncementForm(prev => ({ ...prev, endsAtTime: e.target.value }))
                    }
                  >
                    {timeOptions.map(option => (
                      <option key={`announcement-end-${option.value}`} value={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
            )}

            <label className="modal-check-row">
              <input
                type="checkbox"
                checked={announcementForm.isPinned}
                onChange={e =>
                  setAnnouncementForm(prev => ({ ...prev, isPinned: e.target.checked }))
                }
              />
              Pin announcement to the top while it is being presented
            </label>

            <div className="resource-modal-actions">
              <button type="submit">{editingAnnouncement ? "Save" : "Create"}</button>
              <button type="button" onClick={() => setAnnouncementModalOpen(false)}>Cancel</button>
            </div>
          </form>
        </div>
      )}

      {eventModalOpen && (
        <div className="resource-modal-backdrop">
          <form className="resource-modal" onSubmit={saveEvent}>
            <div className="resource-modal-header">
              <h2>{editingEvent ? "Edit Event" : "Add Event"}</h2>
              <button type="button" onClick={() => setEventModalOpen(false)}>×</button>
            </div>

            <label>
              Event Title
              <input
                value={eventForm.title}
                onChange={e => setEventForm(prev => ({ ...prev, title: e.target.value }))}
                required
              />
            </label>

            <label>
              Event Date
              <input
                type="date"
                value={eventForm.eventDate}
                onChange={e => setEventForm(prev => ({ ...prev, eventDate: e.target.value }))}
                required
              />
            </label>

            <label>
              Start Time
              <select
                value={eventForm.startTime}
                onChange={e => setEventForm(prev => ({ ...prev, startTime: e.target.value }))}
              >
                <option value="">No start time</option>
                {timeOptions.map(option => (
                  <option key={`event-start-${option.value}`} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </label>

            <label>
              End Time
              <select
                value={eventForm.endTime}
                onChange={e => setEventForm(prev => ({ ...prev, endTime: e.target.value }))}
              >
                <option value="">No end time</option>
                {timeOptions.map(option => (
                  <option key={`event-end-${option.value}`} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </label>

            <label>
              Event Type
              <select
                value={eventForm.eventType}
                onChange={e => setEventForm(prev => ({ ...prev, eventType: e.target.value }))}
              >
                <option value="EVENT">Event</option>
                <option value="MEETING">Meeting</option>
                <option value="TRAINING">Training</option>
                <option value="NOTICE">Notice</option>
              </select>
            </label>

            <label>
              Notes
              <textarea
                value={eventForm.notes}
                onChange={e => setEventForm(prev => ({ ...prev, notes: e.target.value }))}
              />
            </label>

            <div className="resource-modal-actions">
              <button type="submit">{editingEvent ? "Save" : "Create"}</button>
              <button type="button" onClick={() => setEventModalOpen(false)}>Cancel</button>
            </div>
          </form>
        </div>
      )}
    </section>
  );
}

export default AnnouncementsEventsPanel;