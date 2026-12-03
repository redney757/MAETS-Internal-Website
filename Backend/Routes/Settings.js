import express from "express";

const router = express.Router();
export default router;

// Legacy /api/settings endpoints used retired LDAP configuration, user
// synchronization, and inventory tables. This router intentionally does not
// query those tables. Provider configuration now lives under
// /api/admin/authentication and the INT_WEB_V2 AuthenticationProviders model.
router.use((_req, res) => {
  res.status(410).json({
    message: "Legacy settings API retired. Use /api/admin/authentication."
  });
});
