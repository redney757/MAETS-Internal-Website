import {
    sql,
  pool,
  poolConnect
} from "../Client.js";

const EMPTY_DASHBOARD_SUMMARY = {
  TRACKED_ASSETS: 0,
  OPEN_TICKETS: 0,
  ACTIVE_SERVERS: 0,
  SERVERS_REQUIRING_ATTENTION: 0,
  CERTIFICATES_EXPIRING_10_DAYS: 0,
  EXPIRED_CERTIFICATES: 0,
  INCOMPLETE_COMPLIANCE_PRACTICES: 0,
  OPEN_POAM_ITEMS: 0,
  LICENSES_EXPIRING_60_DAYS: 0,
  PENDING_PURCHASE_REQUESTS: 0,
  LOW_STOCK_ITEMS: 0
};

export async function getITDashboardSummaryViewData() {
  await poolConnect;

  const result = await pool
    .request()
    .query(`
      SELECT
  TRACKED_ASSETS,
  OPEN_TICKETS,
  ACTIVE_SERVERS,
  SERVERS_REQUIRING_ATTENTION,
  CERTIFICATES_EXPIRING_10_DAYS,
  EXPIRED_CERTIFICATES,
  INCOMPLETE_COMPLIANCE_PRACTICES,
  OPEN_POAM_ITEMS,
  LICENSES_EXPIRING_60_DAYS,
  PENDING_PURCHASE_REQUESTS,
  LOW_STOCK_ITEMS
FROM dbo.vw_IT_Dashboard_Summary;
    `);

  return {
    ...EMPTY_DASHBOARD_SUMMARY,
    ...(result.recordset?.[0] || {})
  };
}

export async function getRecentITActivity(limit = 10) {
  await poolConnect;

  const normalizedLimit = Math.min(
    Math.max(Number(limit) || 10, 1),
    50
  );

  const result = await pool
    .request()
    .input(
      "limit",
      sql.Int,
      normalizedLimit
    )
    .query(`
      SELECT TOP (@limit)
        AUDIT_TYPE,
        TABLE_NAME,
        RECORD_ID,
        VALUE_OF_ASSOCIATED_RECORD_ID,
        FIELD_NAME,
        OLD_VALUE,
        NEW_VALUE,
        ACTION_TYPE,
        CHANGED_BY,
        CHANGED_AT
      FROM dbo.Application_Audit
      WHERE
        TABLE_NAME LIKE N'IT[_]%'
        OR AUDIT_TYPE LIKE N'IT[_]%'
      ORDER BY CHANGED_AT DESC;
    `);

  return result.recordset || [];
}

export async function getITDashboardData() {
  const [
    summary,
    recentActivity
  ] = await Promise.all([
    getITDashboardSummaryViewData(),
    getRecentITActivity(10)
  ]);

  return {
    summary,
    recentActivity
  };
}