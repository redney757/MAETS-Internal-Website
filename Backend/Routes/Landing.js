import express from "express";
import multer from "multer";

import {
  updateQuickAccessLink,
  getQuickAccessLinks,
  getQuickAccessImage,
  createQuickAccessLink,
  deleteQuickAccessLink
} from "../Database/Queries/LANDING_QUICK_ACCESS.js";

import {
  getAnnouncements,
  createAnnouncement,
  updateAnnouncement,
  deleteAnnouncement
} from "../Database/Queries/LandingAnnouncements.js";

import {
  getNextPayrollPeriod,
  getPayrollPeriodsByYear,
  createPayrollPeriod,
  updatePayrollPeriod,
  deletePayrollPeriod,
  getUpcomingHolidays,
  getHolidaysByYear,
  createHoliday,
  updateHoliday,
  deleteHoliday,
  getPayrollHolidayYears,
  generatePayrollPeriodsForYear,
  getCalendarMonth,
  getCalendarDay,
  createCalendarEvent,
  updateCalendarEvent,
  deleteCalendarEvent
} from "../Database/Queries/LandingPayrollHolidays.js";

const router = express.Router();

export default router;

function getChangedBy(req) {
  return req.session?.user?.username || req.body?.changedBy || "SYSTEM";
}

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 3 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    if (!file.mimetype.startsWith("image/")) {
      return cb(new Error("Only image uploads allowed"));
    }

    cb(null, true);
  }
});

//This file tests a different approach to defining routes. Using router.route(), with subsequent .get(), .post(), etc. calls, instead of router.get(), router.post(), etc. This is more compact and easier to read, especially for routes that share the same path. This approach is also more flexible, allowing for middleware to be applied to specific methods if needed. As a result, this approach will most likely be used for all future routes, unless a specific reason arises to use the other approach.
router.route("/quick-access")
  .get(async (req, res) => {
    try {
      const links = await getQuickAccessLinks();
      res.json(links);
    } catch (err) {
      console.error("Quick access load failed:", err);
      res.status(500).json({
        message: "Failed to load links",
        error: err.message
      });
    }
  })

  .post(upload.single("image"), async (req, res) => {
    try {
      const { title, subtitle, url, imageUrl, createdBy, changedBy } = req.body;

      if (!title || !subtitle || !url) {
        return res.status(400).json({
          message: "Title, subtitle, and URL are required"
        });
      }

      const auditUser = createdBy || changedBy || getChangedBy(req);

      await createQuickAccessLink({
        title: title.trim(),
        subtitle: subtitle.trim(),
        url: url.trim(),
        imageUrl: imageUrl?.trim() || null,
        file: req.file,
        createdBy: auditUser
      });

      res.status(201).json({ message: "Created" });
    } catch (err) {
      console.error("Quick access create failed:", err);
      res.status(500).json({
        message: "Create failed",
        error: err.message
      });
    }
  });

router.route("/quick-access/:id/image")
  .get(async (req, res) => {
    try {
      const image = await getQuickAccessImage(req.params.id);

      const imageData =
        image?.IMAGE_DATA ||
        image?.imageData ||
        image?.image_data;

      const mimeType =
        image?.IMAGE_MIME_TYPE ||
        image?.imageMimeType ||
        image?.image_mime_type ||
        "image/png";

      if (!imageData) {
        return res.status(404).send("No image");
      }

      res.setHeader("Content-Type", mimeType);
      res.setHeader("Cache-Control", "private, max-age=86400");
      res.end(imageData);
    } catch (err) {
      console.error("Quick access image load failed:", err);
      res.status(500).send("Failed to load image");
    }
  });

router.route("/quick-access/:id")
  .put(upload.single("image"), async (req, res) => {
    try {
      const { title, subtitle, url, imageUrl, changedBy } = req.body;

      if (!title || !subtitle || !url) {
        return res.status(400).json({
          message: "Title, subtitle, and URL are required"
        });
      }

      const result = await updateQuickAccessLink({
        id: Number(req.params.id),
        title: title.trim(),
        subtitle: subtitle.trim(),
        url: url.trim(),
        imageUrl: imageUrl?.trim() || null,
        file: req.file,
        changedBy: changedBy || getChangedBy(req)
      });

      res.json({
        message: result?.updated === false ? "No changes detected" : "Updated",
        result
      });
    } catch (err) {
      console.error("Quick access update failed:", err);
      res.status(500).json({
        message: "Update failed",
        error: err.message
      });
    }
  })

  .delete(async (req, res) => {
    try {
      const auditUser = req.body?.changedBy || getChangedBy(req);

      const rows = await deleteQuickAccessLink(
        Number(req.params.id),
        auditUser
      );

      if (!rows) {
        return res.status(404).json({ message: "Not found" });
      }

      res.json({ message: "Deleted" });
    } catch (err) {
      console.error("Quick access delete failed:", err);
      res.status(500).json({
        message: "Delete failed",
        error: err.message
      });
    }
  });

/* =========================
   ANNOUNCEMENTS
========================= */

router.route("/announcements")
  .get(async (req, res) => {
  try {
    const includeAll =
      req.query.includeAll === "true" ||
      req.query.manage === "true";

    const announcements = await getAnnouncements({
      includeInactiveWindow: includeAll
    });

    res.json(announcements);
  } catch (err) {
    console.error("Failed to load announcements:", err);
    res.status(500).json({
      message: "Failed to load announcements.",
      error: err.message
    });
  }
})

  .post(async (req, res) => {
    try {
      const {
        title,
        body,
        startsAt,
        endsAt,
        sortOrder,
        isPinned
      } = req.body;

      if (!title || !body) {
        return res.status(400).json({
          message: "Title and body are required."
        });
      }

      const announcement = await createAnnouncement({
        title: title.trim(),
        body: body.trim(),
        startsAt,
        endsAt,
        sortOrder,
        isPinned,
        createdBy: getChangedBy(req)
      });

      res.status(201).json(announcement);
    } catch (err) {
      console.error("Failed to create announcement:", err);
      res.status(500).json({
        message: "Failed to create announcement.",
        error: err.message
      });
    }
  });

router.route("/announcements/:id")
  .put(async (req, res) => {
    try {
      const {
        title,
        body,
        startsAt,
        endsAt,
        sortOrder,
        isPinned
      } = req.body;

      if (!title || !body) {
        return res.status(400).json({
          message: "Title and body are required."
        });
      }

      const announcement = await updateAnnouncement({
        id: req.params.id,
        title: title.trim(),
        body: body.trim(),
        startsAt,
        endsAt,
        sortOrder,
        isPinned,
        updatedBy: getChangedBy(req)
      });

      if (!announcement) {
        return res.status(404).json({
          message: "Announcement not found."
        });
      }

      res.json(announcement);
    } catch (err) {
      console.error("Failed to update announcement:", err);
      res.status(500).json({
        message: "Failed to update announcement.",
        error: err.message
      });
    }
  })

  .delete(async (req, res) => {
    try {
      const announcement = await deleteAnnouncement({
        id: req.params.id,
        updatedBy: getChangedBy(req)
      });

      if (!announcement) {
        return res.status(404).json({
          message: "Announcement not found."
        });
      }

      res.json({
        message: "Announcement deleted.",
        announcement
      });
    } catch (err) {
      console.error("Failed to delete announcement:", err);
      res.status(500).json({
        message: "Failed to delete announcement.",
        error: err.message
      });
    }
  });


router.route("/years")
  .get(async (req, res) => {
    try {
      const years = await getPayrollHolidayYears();
      res.json(years);
    } catch (err) {
      console.error("Failed to load years:", err);
      res.status(500).json({
        message: "Failed to load years.",
        error: err.message
      });
    }
  });


router.route("/calendar")
  .get(async (req, res) => {
    try {
      const year = Number(req.query.year || new Date().getFullYear());
      const month = Number(req.query.month || new Date().getMonth() + 1);

      const items = await getCalendarMonth({ year, month });
      res.json(items);
    } catch (err) {
      console.error("Failed to load calendar:", err);
      res.status(500).json({
        message: "Failed to load calendar.",
        error: err.message
      });
    }
  })

  .post(async (req, res) => {
    try {
      const {
        title,
        eventDate,
        startTime,
        endTime,
        eventType,
        notes
      } = req.body;

      if (!title || !eventDate) {
        return res.status(400).json({
          message: "Title and event date are required."
        });
      }

      const event = await createCalendarEvent({
        title: title.trim(),
        eventDate,
        startTime,
        endTime,
        eventType: eventType || "EVENT",
        notes,
        createdBy: getChangedBy(req)
      });

      res.status(201).json(event);
    } catch (err) {
      console.error("Failed to create calendar event:", err);
      res.status(500).json({
        message: "Failed to create calendar event.",
        error: err.message
      });
    }
  });

router.route("/calendar/day")
  .get(async (req, res) => {
    try {
      const { date } = req.query;

      if (!date) {
        return res.status(400).json({
          message: "Date is required."
        });
      }

      const items = await getCalendarDay(date);
      res.json(items);
    } catch (err) {
      console.error("Failed to load calendar day:", err);
      res.status(500).json({
        message: "Failed to load calendar day.",
        error: err.message
      });
    }
  });

router.route("/calendar/:id")
  .put(async (req, res) => {
    try {
      const {
        title,
        eventDate,
        startTime,
        endTime,
        eventType,
        notes
      } = req.body;

      if (!title || !eventDate) {
        return res.status(400).json({
          message: "Title and event date are required."
        });
      }

      const event = await updateCalendarEvent({
        id: req.params.id,
        title: title.trim(),
        eventDate,
        startTime,
        endTime,
        eventType: eventType || "EVENT",
        notes,
        updatedBy: getChangedBy(req)
      });

      if (!event) {
        return res.status(404).json({
          message: "Calendar event not found."
        });
      }

      res.json(event);
    } catch (err) {
      console.error("Failed to update calendar event:", err);
      res.status(500).json({
        message: "Failed to update calendar event.",
        error: err.message
      });
    }
  })

  .delete(async (req, res) => {
    try {
      const event = await deleteCalendarEvent({
        id: req.params.id,
        updatedBy: getChangedBy(req)
      });

      if (!event) {
        return res.status(404).json({
          message: "Calendar event not found."
        });
      }

      res.json({
        message: "Calendar event deleted.",
        event
      });
    } catch (err) {
      console.error("Failed to delete calendar event:", err);
      res.status(500).json({
        message: "Failed to delete calendar event.",
        error: err.message
      });
    }
  });

/* =========================
   PAYROLL
========================= */

router.route("/payroll/next")
  .get(async (req, res) => {
    try {
      const payroll = await getNextPayrollPeriod();
      res.json(payroll);
    } catch (err) {
      console.error("Failed to load next payroll:", err);
      res.status(500).json({
        message: "Failed to load next payroll.",
        error: err.message
      });
    }
  });

router.route("/payroll")
  .get(async (req, res) => {
    try {
      const year = req.query.year || new Date().getFullYear();

      const payroll = await getPayrollPeriodsByYear(year);
      res.json(payroll);
    } catch (err) {
      console.error("Failed to load payroll:", err);
      res.status(500).json({
        message: "Failed to load payroll.",
        error: err.message
      });
    }
  })

  .post(async (req, res) => {
    try {
      const {
        calendarYear,
        periodNumber,
        periodStart,
        periodEnd,
        payDate
      } = req.body;

      if (!calendarYear || !periodNumber || !periodStart || !periodEnd || !payDate) {
        return res.status(400).json({
          message: "Calendar year, period number, period start, period end, and pay date are required."
        });
      }

      const payroll = await createPayrollPeriod({
        calendarYear,
        periodNumber,
        periodStart,
        periodEnd,
        payDate,
        createdBy: getChangedBy(req)
      });

      res.status(201).json(payroll);
    } catch (err) {
      console.error("Failed to create payroll period:", err);
      res.status(500).json({
        message: "Failed to create payroll period.",
        error: err.message
      });
    }
  });

router.route("/payroll/generate-year")
  .post(async (req, res) => {
    try {
      const {
        calendarYear,
        periodStart,
        periodEnd,
        payDate
      } = req.body;

      if (!calendarYear || !periodStart || !periodEnd || !payDate) {
        return res.status(400).json({
          message: "Calendar year, period start, period end, and pay date are required."
        });
      }

      const rows = await generatePayrollPeriodsForYear({
        calendarYear,
        periodStart,
        periodEnd,
        payDate,
        createdBy: getChangedBy(req)
      });

      res.status(201).json({
        message: "Payroll schedule generated.",
        rows
      });
    } catch (err) {
      console.error("Failed to generate payroll schedule:", err);
      res.status(500).json({
        message: err.message || "Failed to generate payroll schedule.",
        error: err.message
      });
    }
  });

router.route("/payroll/:id")
  .put(async (req, res) => {
    try {
      const {
        calendarYear,
        periodNumber,
        periodStart,
        periodEnd,
        payDate
      } = req.body;

      if (!calendarYear || !periodNumber || !periodStart || !periodEnd || !payDate) {
        return res.status(400).json({
          message: "Calendar year, period number, period start, period end, and pay date are required."
        });
      }

      const payroll = await updatePayrollPeriod({
        id: req.params.id,
        calendarYear,
        periodNumber,
        periodStart,
        periodEnd,
        payDate,
        updatedBy: getChangedBy(req)
      });

      if (!payroll) {
        return res.status(404).json({
          message: "Payroll period not found."
        });
      }

      res.json(payroll);
    } catch (err) {
      console.error("Failed to update payroll period:", err);
      res.status(500).json({
        message: "Failed to update payroll period.",
        error: err.message
      });
    }
  })

  .delete(async (req, res) => {
    try {
      const payroll = await deletePayrollPeriod({
        id: req.params.id,
        updatedBy: getChangedBy(req)
      });

      if (!payroll) {
        return res.status(404).json({
          message: "Payroll period not found."
        });
      }

      res.json({
        message: "Payroll period deleted.",
        payroll
      });
    } catch (err) {
      console.error("Failed to delete payroll period:", err);
      res.status(500).json({
        message: "Failed to delete payroll period.",
        error: err.message
      });
    }
  });

/* =========================
   HOLIDAYS
========================= */

router.route("/holidays/upcoming")
  .get(async (req, res) => {
    try {
      const limit = req.query.limit || 5;

      const holidays = await getUpcomingHolidays(limit);
      res.json(holidays);
    } catch (err) {
      console.error("Failed to load upcoming holidays:", err);
      res.status(500).json({
        message: "Failed to load upcoming holidays.",
        error: err.message
      });
    }
  });

router.route("/holidays")
  .get(async (req, res) => {
    try {
      const year = req.query.year || new Date().getFullYear();

      const holidays = await getHolidaysByYear(year);
      res.json(holidays);
    } catch (err) {
      console.error("Failed to load holidays:", err);
      res.status(500).json({
        message: "Failed to load holidays.",
        error: err.message
      });
    }
  })

  .post(async (req, res) => {
    try {
      const {
        calendarYear,
        holidayName,
        observedDate,
        notes
      } = req.body;

      if (!calendarYear || !holidayName || !observedDate) {
        return res.status(400).json({
          message: "Calendar year, holiday name, and observed date are required."
        });
      }

      const holiday = await createHoliday({
        calendarYear,
        holidayName: holidayName.trim(),
        observedDate,
        notes,
        createdBy: getChangedBy(req)
      });

      res.status(201).json(holiday);
    } catch (err) {
      console.error("Failed to create holiday:", err);
      res.status(500).json({
        message: "Failed to create holiday.",
        error: err.message
      });
    }
  });

router.route("/holidays/:id")
  .put(async (req, res) => {
    try {
      const {
        calendarYear,
        holidayName,
        observedDate,
        notes
      } = req.body;

      if (!calendarYear || !holidayName || !observedDate) {
        return res.status(400).json({
          message: "Calendar year, holiday name, and observed date are required."
        });
      }

      const holiday = await updateHoliday({
        id: req.params.id,
        calendarYear,
        holidayName: holidayName.trim(),
        observedDate,
        notes,
        updatedBy: getChangedBy(req)
      });

      if (!holiday) {
        return res.status(404).json({
          message: "Holiday not found."
        });
      }

      res.json(holiday);
    } catch (err) {
      console.error("Failed to update holiday:", err);
      res.status(500).json({
        message: "Failed to update holiday.",
        error: err.message
      });
    }
  })

  .delete(async (req, res) => {
    try {
      const holiday = await deleteHoliday({
        id: req.params.id,
        updatedBy: getChangedBy(req)
      });

      if (!holiday) {
        return res.status(404).json({
          message: "Holiday not found."
        });
      }

      res.json({
        message: "Holiday deleted.",
        holiday
      });
    } catch (err) {
      console.error("Failed to delete holiday:", err);
      res.status(500).json({
        message: "Failed to delete holiday.",
        error: err.message
      });
    }
  });