import dns from "node:dns/promises";
import net from "node:net";
import {
  sql,
  pool,
  poolConnect
} from "../Client.js";

function normalizeText(value) {
  const normalized = String(value ?? "").trim();
  return normalized || null;
}

function normalizeInteger(value) {
  if (value === null || value === undefined || value === "") {
    return null;
  }

  const parsed = Number(value);
  return Number.isInteger(parsed) ? parsed : null;
}

function normalizeDecimal(value) {
  if (value === null || value === undefined || value === "") {
    return null;
  }

  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function normalizeDate(value) {
  if (!value) {
    return null;
  }

  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function normalizeIpAssignmentType(value) {
  const normalized = String(
    value || "NOT_APPLICABLE"
  ).toUpperCase();

  return [
    "NOT_APPLICABLE",
    "DYNAMIC",
    "STATIC"
  ].includes(normalized)
    ? normalized
    : null;
}

async function writeApplicationAudit(
  transaction,
  {
    recordId,
    recordValue,
    fieldName = null,
    oldValue = null,
    newValue = null,
    actionType,
    changedBy
  }
) {
  await new sql.Request(transaction)
    .input(
      "recordId",
      sql.NVarChar(255),
      String(recordId)
    )
    .input(
      "recordValue",
      sql.NVarChar(1000),
      recordValue
    )
    .input(
      "fieldName",
      sql.NVarChar(255),
      fieldName
    )
    .input(
      "oldValue",
      sql.NVarChar(sql.MAX),
      oldValue
    )
    .input(
      "newValue",
      sql.NVarChar(sql.MAX),
      newValue
    )
    .input(
      "actionType",
      sql.NVarChar(100),
      actionType
    )
    .input(
      "changedBy",
      sql.NVarChar(255),
      changedBy || "SYSTEM"
    )
    .query(`
      INSERT INTO dbo.Application_Audit
      (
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
      )
      VALUES
      (
        N'IT_ASSET',
        N'IT_Assets',
        @recordId,
        @recordValue,
        @fieldName,
        @oldValue,
        @newValue,
        @actionType,
        @changedBy,
        SYSDATETIME()
      );
    `);
}

async function getStatusCode(
  transaction,
  statusId
) {
  const result = await new sql.Request(transaction)
    .input(
      "statusId",
      sql.Int,
      statusId
    )
    .query(`
      SELECT STATUS_CODE
      FROM dbo.IT_Asset_Statuses
      WHERE
        Id = @statusId
        AND IS_ACTIVE = 1;
    `);

  return result.recordset?.[0]?.STATUS_CODE || null;
}

async function validateAsset(
  transaction,
  asset
) {
  const requiredTextFields = [
  ["assetName", "Asset name"],
  [
    "serialOrServiceTag",
    "Serial number / service tag"
  ]
];

  for (const [field, label] of requiredTextFields) {
    if (!normalizeText(asset[field])) {
      const error = new Error(`${label} is required.`);
      error.statusCode = 400;
      throw error;
    }
  }

  const requiredIntegerFields = [
    ["categoryId", "Category"],
    ["statusId", "Status"],
    ["manufacturerId", "Manufacturer"],
    ["modelId", "Model"]
  ];

  for (const [field, label] of requiredIntegerFields) {
    if (!normalizeInteger(asset[field])) {
      const error = new Error(`${label} is required.`);
      error.statusCode = 400;
      throw error;
    }
  }

  const statusId =
    normalizeInteger(asset.statusId);

  const assignedUserId =
    normalizeInteger(asset.assignedUserId);

  const statusCode =
    await getStatusCode(
      transaction,
      statusId
    );

  if (!statusCode) {
    const error =
      new Error("The selected status is invalid.");
    error.statusCode = 400;
    throw error;
  }

  if (
    statusCode === "ASSIGNED" &&
    !assignedUserId
  ) {
    const error = new Error(
      "An assigned user is required when the status is Assigned."
    );

    error.statusCode = 400;
    throw error;
  }

  if (
    assignedUserId &&
    statusCode !== "ASSIGNED"
  ) {
    const error = new Error(
      "The status must be Assigned when an assigned user is selected."
    );

    error.statusCode = 400;
    throw error;
  }

  const relationshipResult =
    await new sql.Request(transaction)
      .input(
        "manufacturerId",
        sql.Int,
        normalizeInteger(asset.manufacturerId)
      )
      .input(
        "modelId",
        sql.Int,
        normalizeInteger(asset.modelId)
      )
      .input(
        "operatingSystemId",
        sql.Int,
        normalizeInteger(
          asset.operatingSystemId
        )
      )
      .input(
        "operatingSystemVersionId",
        sql.Int,
        normalizeInteger(
          asset.operatingSystemVersionId
        )
      )
      .query(`
        SELECT
          CASE
            WHEN EXISTS
            (
              SELECT 1
              FROM dbo.IT_Models
              WHERE
                Id = @modelId
                AND MANUFACTURER_ID =
                    @manufacturerId
                AND IS_ACTIVE = 1
            )
            THEN 1
            ELSE 0
          END AS MODEL_IS_VALID,

          CASE
            WHEN @operatingSystemVersionId
                 IS NULL
            THEN 1

            WHEN @operatingSystemId IS NULL
            THEN 0

            WHEN EXISTS
            (
              SELECT 1
              FROM dbo.IT_Operating_System_Versions
              WHERE
                Id =
                  @operatingSystemVersionId
                AND OPERATING_SYSTEM_ID =
                  @operatingSystemId
                AND IS_ACTIVE = 1
            )
            THEN 1
            ELSE 0
          END AS OS_VERSION_IS_VALID;
      `);

  const relationshipValidation =
    relationshipResult.recordset?.[0];

  if (!relationshipValidation?.MODEL_IS_VALID) {
    const error = new Error(
      "The selected model does not belong to the selected manufacturer."
    );

    error.statusCode = 400;
    throw error;
  }

  if (
    !relationshipValidation
      ?.OS_VERSION_IS_VALID
  ) {
    const error = new Error(
      "The selected operating system version does not belong to the selected operating system."
    );

    error.statusCode = 400;
    throw error;
  }

  const ipAssignmentType =
    normalizeIpAssignmentType(
      asset.ipAssignmentType
    );

  if (!ipAssignmentType) {
    const error = new Error(
      "The selected IP assignment type is invalid."
    );

    error.statusCode = 400;
    throw error;
  }

  if (
    ipAssignmentType === "STATIC" &&
    net.isIP(
      normalizeText(asset.ipAddress) || ""
    ) === 0
  ) {
    const error = new Error(
      "A valid static IP address is required."
    );

    error.statusCode = 400;
    throw error;
  }

  return {
    statusCode,
    ipAssignmentType
  };
}

function bindAssetInputs(
  request,
  asset,
  changedByUserId
) {
  const ipAssignmentType =
    normalizeIpAssignmentType(
      asset.ipAssignmentType
    ) || "NOT_APPLICABLE";

  return request
    .input(
      "assetName",
      sql.NVarChar(200),
      normalizeText(asset.assetName)
    )
    .input(
      "categoryId",
      sql.Int,
      normalizeInteger(asset.categoryId)
    )
    .input(
      "statusId",
      sql.Int,
      normalizeInteger(asset.statusId)
    )
    .input(
      "manufacturerId",
      sql.Int,
      normalizeInteger(asset.manufacturerId)
    )
    .input(
      "modelId",
      sql.Int,
      normalizeInteger(asset.modelId)
    )
    .input(
      "serialOrServiceTag",
      sql.NVarChar(200),
      normalizeText(
        asset.serialOrServiceTag
      )
    )
    .input(
      "description",
      sql.NVarChar(sql.MAX),
      normalizeText(asset.description)
    )
    .input(
      "assignedUserId",
      sql.Int,
      normalizeInteger(asset.assignedUserId)
    )
    .input(
      "departmentId",
      sql.Int,
      normalizeInteger(asset.departmentId)
    )
    .input(
      "locationId",
      sql.Int,
      normalizeInteger(asset.locationId)
    )
    .input(
      "vendorId",
      sql.Int,
      normalizeInteger(asset.vendorId)
    )
    .input(
      "purchaseDate",
      sql.Date,
      normalizeDate(asset.purchaseDate)
    )
    .input(
      "purchaseCost",
      sql.Decimal(18, 2),
      normalizeDecimal(asset.purchaseCost)
    )
    .input(
      "purchaseOrderNumber",
      sql.NVarChar(100),
      normalizeText(
        asset.purchaseOrderNumber
      )
    )
    .input(
      "warrantyStartDate",
      sql.Date,
      normalizeDate(
        asset.warrantyStartDate
      )
    )
    .input(
      "warrantyEndDate",
      sql.Date,
      normalizeDate(
        asset.warrantyEndDate
      )
    )
    .input(
      "expectedReplacementDate",
      sql.Date,
      normalizeDate(
        asset.expectedReplacementDate
      )
    )
    .input(
      "retiredDate",
      sql.Date,
      normalizeDate(asset.retiredDate)
    )
    .input(
      "ipAssignmentType",
      sql.NVarChar(20),
      ipAssignmentType
    )
    .input(
      "ipAddress",
      sql.NVarChar(64),
      ipAssignmentType === "STATIC"
        ? normalizeText(asset.ipAddress)
        : null
    )
    .input(
      "macAddress",
      sql.NVarChar(64),
      normalizeText(asset.macAddress)
    )
    .input(
      "operatingSystemId",
      sql.Int,
      normalizeInteger(
        asset.operatingSystemId
      )
    )
    .input(
      "operatingSystemVersionId",
      sql.Int,
      normalizeInteger(
        asset.operatingSystemVersionId
      )
    )
    .input(
      "notes",
      sql.NVarChar(sql.MAX),
      normalizeText(asset.notes)
    )
    .input(
      "changedByUserId",
      sql.Int,
      normalizeInteger(changedByUserId)
    );
}

export async function getITAssetLookups() {
  await poolConnect;

  const [
    categoriesResult,
    statusesResult,
    usersResult,
    departmentsResult,
    locationsResult,
    vendorsResult,
    manufacturersResult,
    modelsResult,
    operatingSystemsResult,
    operatingSystemVersionsResult
  ] = await Promise.all([
    pool.request().query(`
      SELECT
        Id,
        CATEGORY_CODE,
        CATEGORY_NAME,
        REQUIRES_SERIAL
      FROM dbo.IT_Asset_Categories
      WHERE IS_ACTIVE = 1
      ORDER BY CATEGORY_NAME;
    `),

    pool.request().query(`
      SELECT
        Id,
        STATUS_CODE,
        STATUS_NAME,
        IS_ASSIGNABLE
      FROM dbo.IT_Asset_Statuses
      WHERE IS_ACTIVE = 1
      ORDER BY DISPLAY_ORDER, STATUS_NAME;
    `),

    pool.request().query(`
      SELECT
        Id,
        AD_USERNAME,
        DISPLAY_NAME,
        EMAIL,
        DEPARTMENT,
        TITLE
      FROM dbo.Users_From_LDAP
      WHERE IS_ENABLED = 1
      ORDER BY DISPLAY_NAME, AD_USERNAME;
    `),

    pool.request().query(`
      SELECT
        Id,
        DEPARTMENT_CODE,
        DEPARTMENT_NAME
      FROM dbo.Company_Departments
      WHERE IS_ACTIVE = 1
      ORDER BY DEPARTMENT_NAME;
    `),

    pool.request().query(`
      SELECT
        Id,
        LOCATION_CODE,
        LOCATION_NAME,
        BUILDING,
        ROOM
      FROM dbo.IT_Locations
      WHERE IS_ACTIVE = 1
      ORDER BY LOCATION_NAME;
    `),

    pool.request().query(`
      SELECT
        Id,
        VENDOR_NAME
      FROM dbo.IT_Vendors
      WHERE IS_ACTIVE = 1
      ORDER BY VENDOR_NAME;
    `),

    pool.request().query(`
      SELECT
        Id,
        MANUFACTURER_NAME
      FROM dbo.IT_Manufacturers
      WHERE IS_ACTIVE = 1
      ORDER BY MANUFACTURER_NAME;
    `),

    pool.request().query(`
      SELECT
        Id,
        MANUFACTURER_ID,
        MODEL_NAME
      FROM dbo.IT_Models
      WHERE IS_ACTIVE = 1
      ORDER BY MODEL_NAME;
    `),

    pool.request().query(`
      SELECT
        Id,
        OS_NAME,
        PLATFORM
      FROM dbo.IT_Operating_Systems
      WHERE IS_ACTIVE = 1
      ORDER BY OS_NAME;
    `),

    pool.request().query(`
      SELECT
        Id,
        OPERATING_SYSTEM_ID,
        VERSION_NAME,
        BUILD_NUMBER
      FROM dbo.IT_Operating_System_Versions
      WHERE IS_ACTIVE = 1
      ORDER BY VERSION_NAME;
    `)
  ]);

  return {
    categories:
      categoriesResult.recordset || [],

    statuses:
      statusesResult.recordset || [],

    users:
      usersResult.recordset || [],

    departments:
      departmentsResult.recordset || [],

    locations:
      locationsResult.recordset || [],

    vendors:
      vendorsResult.recordset || [],

    manufacturers:
      manufacturersResult.recordset || [],

    models:
      modelsResult.recordset || [],

    operatingSystems:
      operatingSystemsResult.recordset || [],

    operatingSystemVersions:
      operatingSystemVersionsResult.recordset || []
  };
}

export async function getITAssets({
  search = "",
  categoryId = null,
  statusId = null
} = {}) {
  await poolConnect;

  const result = await pool
    .request()
    .input(
      "search",
      sql.NVarChar(300),
      normalizeText(search)
    )
    .input(
      "categoryId",
      sql.Int,
      normalizeInteger(categoryId)
    )
    .input(
      "statusId",
      sql.Int,
      normalizeInteger(statusId)
    )
    .query(`
      SELECT
        a.Id,
        a.ASSET_NAME,

        a.CATEGORY_ID,
        category.CATEGORY_CODE,
        category.CATEGORY_NAME,

        a.STATUS_ID,
        assetStatus.STATUS_CODE,
        assetStatus.STATUS_NAME,

        a.MANUFACTURER_ID,
        manufacturer.MANUFACTURER_NAME,

        a.MODEL_ID,
        model.MODEL_NAME,

        a.SERIAL_OR_SERVICE_TAG,
        a.DESCRIPTION,

        a.ASSIGNED_USER_ID,
        assignedUser.AD_USERNAME
          AS ASSIGNED_USERNAME,
        assignedUser.DISPLAY_NAME
          AS ASSIGNED_DISPLAY_NAME,
        assignedUser.EMAIL
          AS ASSIGNED_EMAIL,

        a.DEPARTMENT_ID,
        department.DEPARTMENT_NAME,

        a.LOCATION_ID,
        location.LOCATION_NAME,
        location.BUILDING,
        location.ROOM,

        a.VENDOR_ID,
        vendor.VENDOR_NAME,

        a.PURCHASE_DATE,
        a.PURCHASE_COST,
        a.PURCHASE_ORDER_NUMBER,
        a.WARRANTY_START_DATE,
        a.WARRANTY_END_DATE,
        a.EXPECTED_REPLACEMENT_DATE,
        a.RETIRED_DATE,

        a.IP_ASSIGNMENT_TYPE,
        a.IP_ADDRESS,
        a.MAC_ADDRESS,

        a.OPERATING_SYSTEM_ID,
        operatingSystem.OS_NAME,
        operatingSystem.PLATFORM,

        a.OPERATING_SYSTEM_VERSION_ID,
        operatingSystemVersion.VERSION_NAME
          AS OS_VERSION_NAME,
        operatingSystemVersion.BUILD_NUMBER
          AS OS_BUILD_NUMBER,

        a.NOTES,
        a.CREATED_AT,
        a.UPDATED_AT
      FROM dbo.IT_Assets AS a

      INNER JOIN dbo.IT_Asset_Categories
        AS category
        ON category.Id = a.CATEGORY_ID

      INNER JOIN dbo.IT_Asset_Statuses
        AS assetStatus
        ON assetStatus.Id = a.STATUS_ID

      INNER JOIN dbo.IT_Manufacturers
        AS manufacturer
        ON manufacturer.Id =
          a.MANUFACTURER_ID

      INNER JOIN dbo.IT_Models AS model
        ON model.Id = a.MODEL_ID

      LEFT JOIN dbo.Users_From_LDAP
        AS assignedUser
        ON assignedUser.Id =
          a.ASSIGNED_USER_ID

      LEFT JOIN dbo.Company_Departments
        AS department
        ON department.Id = a.DEPARTMENT_ID

      LEFT JOIN dbo.IT_Locations AS location
        ON location.Id = a.LOCATION_ID

      LEFT JOIN dbo.IT_Vendors AS vendor
        ON vendor.Id = a.VENDOR_ID

      LEFT JOIN dbo.IT_Operating_Systems
        AS operatingSystem
        ON operatingSystem.Id =
          a.OPERATING_SYSTEM_ID

      LEFT JOIN
        dbo.IT_Operating_System_Versions
        AS operatingSystemVersion
        ON operatingSystemVersion.Id =
          a.OPERATING_SYSTEM_VERSION_ID

      WHERE
        a.IS_DELETED = 0

        AND
        (
          @search IS NULL
          OR a.ASSET_NAME LIKE
             N'%' + @search + N'%'
          OR a.SERIAL_OR_SERVICE_TAG LIKE
             N'%' + @search + N'%'
          OR manufacturer.MANUFACTURER_NAME
             LIKE N'%' + @search + N'%'
          OR model.MODEL_NAME LIKE
             N'%' + @search + N'%'
          OR assignedUser.DISPLAY_NAME LIKE
             N'%' + @search + N'%'
          OR assignedUser.AD_USERNAME LIKE
             N'%' + @search + N'%'
        )

        AND
        (
          @categoryId IS NULL
          OR a.CATEGORY_ID = @categoryId
        )

        AND
        (
          @statusId IS NULL
          OR a.STATUS_ID = @statusId
        )

      ORDER BY a.ASSET_NAME;
    `);

  return result.recordset || [];
}

export async function getITAssetById(
  assetId
) {
  await poolConnect;

  const result = await pool
    .request()
    .input(
      "assetId",
      sql.Int,
      Number(assetId)
    )
    .query(`
      SELECT
        a.Id,
        a.ASSET_NAME,

        a.CATEGORY_ID,
        category.CATEGORY_CODE,
        category.CATEGORY_NAME,

        a.STATUS_ID,
        assetStatus.STATUS_CODE,
        assetStatus.STATUS_NAME,

        a.MANUFACTURER_ID,
        manufacturer.MANUFACTURER_NAME,

        a.MODEL_ID,
        model.MODEL_NAME,

        a.SERIAL_OR_SERVICE_TAG,
        a.DESCRIPTION,

        a.ASSIGNED_USER_ID,
        assignedUser.AD_USERNAME
          AS ASSIGNED_USERNAME,
        assignedUser.DISPLAY_NAME
          AS ASSIGNED_DISPLAY_NAME,

        a.DEPARTMENT_ID,
        department.DEPARTMENT_NAME,

        a.LOCATION_ID,
        location.LOCATION_NAME,

        a.VENDOR_ID,
        vendor.VENDOR_NAME,

        a.PURCHASE_DATE,
        a.PURCHASE_COST,
        a.PURCHASE_ORDER_NUMBER,
        a.WARRANTY_START_DATE,
        a.WARRANTY_END_DATE,
        a.EXPECTED_REPLACEMENT_DATE,
        a.RETIRED_DATE,

        a.IP_ASSIGNMENT_TYPE,
        a.IP_ADDRESS,
        a.MAC_ADDRESS,

        a.OPERATING_SYSTEM_ID,
        operatingSystem.OS_NAME,

        a.OPERATING_SYSTEM_VERSION_ID,
        operatingSystemVersion.VERSION_NAME
          AS OS_VERSION_NAME,

        a.NOTES,
        a.CREATED_AT,
        a.UPDATED_AT
      FROM dbo.IT_Assets AS a

      INNER JOIN dbo.IT_Asset_Categories
        AS category
        ON category.Id = a.CATEGORY_ID

      INNER JOIN dbo.IT_Asset_Statuses
        AS assetStatus
        ON assetStatus.Id = a.STATUS_ID

      INNER JOIN dbo.IT_Manufacturers
        AS manufacturer
        ON manufacturer.Id =
          a.MANUFACTURER_ID

      INNER JOIN dbo.IT_Models AS model
        ON model.Id = a.MODEL_ID

      LEFT JOIN dbo.Users_From_LDAP
        AS assignedUser
        ON assignedUser.Id =
          a.ASSIGNED_USER_ID

      LEFT JOIN dbo.Company_Departments
        AS department
        ON department.Id = a.DEPARTMENT_ID

      LEFT JOIN dbo.IT_Locations AS location
        ON location.Id = a.LOCATION_ID

      LEFT JOIN dbo.IT_Vendors AS vendor
        ON vendor.Id = a.VENDOR_ID

      LEFT JOIN dbo.IT_Operating_Systems
        AS operatingSystem
        ON operatingSystem.Id =
          a.OPERATING_SYSTEM_ID

      LEFT JOIN
        dbo.IT_Operating_System_Versions
        AS operatingSystemVersion
        ON operatingSystemVersion.Id =
          a.OPERATING_SYSTEM_VERSION_ID

      WHERE
        a.Id = @assetId
        AND a.IS_DELETED = 0;
    `);

  return result.recordset?.[0] || null;
}
export async function getUserIssuedAssetByUsername(
  username
) {
  await poolConnect;

  const normalizedUsername =
    String(username || "").trim();

  if (!normalizedUsername) {
    throw new Error(
      "A username is required."
    );
  }

  const result = await pool
    .request()
    .input(
      "username",
      sql.NVarChar(256),
      normalizedUsername
    )
    .query(`
      SELECT
        u.Id AS USER_ID,
        u.AD_USERNAME AS USERNAME,
        u.DISPLAY_NAME,
        a.*
      FROM dbo.IT_Assets AS a
      INNER JOIN dbo.Users_From_LDAP AS u
        ON u.Id = a.ASSIGNED_USER_ID
      WHERE
        a.IS_DELETED = 0
        AND LOWER(LTRIM(RTRIM(u.AD_USERNAME))) =
            LOWER(LTRIM(RTRIM(@username)))
      ORDER BY
        a.ASSET_NAME ASC;
    `);

  return result.recordset || [];
}
export async function resolveDynamicAssetIp(
  assetId
) {
  const asset =
    await getITAssetById(assetId);

  if (!asset) {
    const error =
      new Error("Asset not found.");
    error.statusCode = 404;
    throw error;
  }

  if (
    asset.IP_ASSIGNMENT_TYPE !== "DYNAMIC"
  ) {
    const error = new Error(
      "Only dynamically addressed assets are resolved through DNS."
    );

    error.statusCode = 400;
    throw error;
  }

  try {
    const addresses = await dns.lookup(
      asset.ASSET_NAME,
      {
        all: true,
        verbatim: true
      }
    );

    return {
      hostname: asset.ASSET_NAME,
      addresses: [
        ...new Set(
          addresses.map(
            address => address.address
          )
        )
      ]
    };
  } catch (error) {
    if (error.code === "ENOTFOUND") {
      const notFoundError = new Error(
        "The asset name did not resolve in DNS."
      );

      notFoundError.statusCode = 404;
      throw notFoundError;
    }

    throw error;
  }
}

export async function createITAsset({
  asset,
  changedBy,
  changedByUserId
}) {
  await poolConnect;

  const transaction =
    new sql.Transaction(pool);

  await transaction.begin();

  try {
    await validateAsset(
      transaction,
      asset
    );

    const result = await bindAssetInputs(
      new sql.Request(transaction),
      asset,
      changedByUserId
    ).query(`
      INSERT INTO dbo.IT_Assets
      (
        ASSET_NAME,
        CATEGORY_ID,
        STATUS_ID,
        MANUFACTURER_ID,
        MODEL_ID,
        SERIAL_OR_SERVICE_TAG,
        DESCRIPTION,
        ASSIGNED_USER_ID,
        DEPARTMENT_ID,
        LOCATION_ID,
        VENDOR_ID,
        PURCHASE_DATE,
        PURCHASE_COST,
        PURCHASE_ORDER_NUMBER,
        WARRANTY_START_DATE,
        WARRANTY_END_DATE,
        EXPECTED_REPLACEMENT_DATE,
        RETIRED_DATE,
        IP_ASSIGNMENT_TYPE,
        IP_ADDRESS,
        MAC_ADDRESS,
        OPERATING_SYSTEM_ID,
        OPERATING_SYSTEM_VERSION_ID,
        NOTES,
        CREATED_BY_USER_ID,
        UPDATED_BY_USER_ID
      )
      OUTPUT INSERTED.Id
      VALUES
      (
        @assetName,
        @categoryId,
        @statusId,
        @manufacturerId,
        @modelId,
        @serialOrServiceTag,
        @description,
        @assignedUserId,
        @departmentId,
        @locationId,
        @vendorId,
        @purchaseDate,
        @purchaseCost,
        @purchaseOrderNumber,
        @warrantyStartDate,
        @warrantyEndDate,
        @expectedReplacementDate,
        @retiredDate,
        @ipAssignmentType,
        @ipAddress,
        @macAddress,
        @operatingSystemId,
        @operatingSystemVersionId,
        @notes,
        @changedByUserId,
        @changedByUserId
      );
    `);

    const assetId =
      result.recordset[0].Id;

    const assignedUserId =
      normalizeInteger(
        asset.assignedUserId
      );

    if (assignedUserId) {
      await new sql.Request(transaction)
        .input(
          "assetId",
          sql.Int,
          assetId
        )
        .input(
          "assignedUserId",
          sql.Int,
          assignedUserId
        )
        .input(
          "assignedByUserId",
          sql.Int,
          normalizeInteger(
            changedByUserId
          )
        )
        .query(`
          INSERT INTO
            dbo.IT_Asset_Assignments
          (
            ASSET_ID,
            ASSIGNED_USER_ID,
            ASSIGNED_BY_USER_ID
          )
          VALUES
          (
            @assetId,
            @assignedUserId,
            @assignedByUserId
          );
        `);
    }

    await writeApplicationAudit(
      transaction,
      {
        recordId: assetId,
        recordValue:
          normalizeText(asset.assetName),
        actionType: "CREATE",
        changedBy
      }
    );

    await transaction.commit();

    return getITAssetById(assetId);
  } catch (error) {
    await transaction.rollback();
    throw error;
  }
}

export async function updateITAsset({
  assetId,
  asset,
  changedBy,
  changedByUserId
}) {
  await poolConnect;

  const transaction =
    new sql.Transaction(pool);

  await transaction.begin();

  try {
    const currentResult =
      await new sql.Request(transaction)
        .input(
          "assetId",
          sql.Int,
          Number(assetId)
        )
        .query(`
          SELECT *
          FROM dbo.IT_Assets
          WHERE
            Id = @assetId
            AND IS_DELETED = 0;
        `);

    const current =
      currentResult.recordset?.[0];

    if (!current) {
      const error =
        new Error("Asset not found.");
      error.statusCode = 404;
      throw error;
    }

    await validateAsset(
      transaction,
      asset
    );

    await bindAssetInputs(
      new sql.Request(transaction)
        .input(
          "assetId",
          sql.Int,
          Number(assetId)
        ),
      asset,
      changedByUserId
    ).query(`
      UPDATE dbo.IT_Assets
      SET
        ASSET_NAME = @assetName,
        CATEGORY_ID = @categoryId,
        STATUS_ID = @statusId,
        MANUFACTURER_ID =
          @manufacturerId,
        MODEL_ID = @modelId,
        SERIAL_OR_SERVICE_TAG =
          @serialOrServiceTag,
        DESCRIPTION = @description,
        ASSIGNED_USER_ID =
          @assignedUserId,
        DEPARTMENT_ID = @departmentId,
        LOCATION_ID = @locationId,
        VENDOR_ID = @vendorId,
        PURCHASE_DATE = @purchaseDate,
        PURCHASE_COST = @purchaseCost,
        PURCHASE_ORDER_NUMBER =
          @purchaseOrderNumber,
        WARRANTY_START_DATE =
          @warrantyStartDate,
        WARRANTY_END_DATE =
          @warrantyEndDate,
        EXPECTED_REPLACEMENT_DATE =
          @expectedReplacementDate,
        RETIRED_DATE = @retiredDate,
        IP_ASSIGNMENT_TYPE =
          @ipAssignmentType,
        IP_ADDRESS = @ipAddress,
        MAC_ADDRESS = @macAddress,
        OPERATING_SYSTEM_ID =
          @operatingSystemId,
        OPERATING_SYSTEM_VERSION_ID =
          @operatingSystemVersionId,
        NOTES = @notes,
        UPDATED_BY_USER_ID =
          @changedByUserId,
        UPDATED_AT = SYSDATETIME()
      WHERE Id = @assetId;
    `);

    const previousAssignedUserId =
      current.ASSIGNED_USER_ID ?? null;

    const newAssignedUserId =
      normalizeInteger(
        asset.assignedUserId
      );

    if (
      previousAssignedUserId !==
      newAssignedUserId
    ) {
      await new sql.Request(transaction)
        .input(
          "assetId",
          sql.Int,
          Number(assetId)
        )
        .input(
          "changedByUserId",
          sql.Int,
          normalizeInteger(
            changedByUserId
          )
        )
        .query(`
          UPDATE dbo.IT_Asset_Assignments
          SET
            RETURNED_AT = SYSDATETIME(),
            RETURNED_BY_USER_ID =
              @changedByUserId
          WHERE
            ASSET_ID = @assetId
            AND RETURNED_AT IS NULL;
        `);

      if (newAssignedUserId) {
        await new sql.Request(transaction)
          .input(
            "assetId",
            sql.Int,
            Number(assetId)
          )
          .input(
            "assignedUserId",
            sql.Int,
            newAssignedUserId
          )
          .input(
            "assignedByUserId",
            sql.Int,
            normalizeInteger(
              changedByUserId
            )
          )
          .query(`
            INSERT INTO
              dbo.IT_Asset_Assignments
            (
              ASSET_ID,
              ASSIGNED_USER_ID,
              ASSIGNED_BY_USER_ID
            )
            VALUES
            (
              @assetId,
              @assignedUserId,
              @assignedByUserId
            );
          `);
      }

      await writeApplicationAudit(
        transaction,
        {
          recordId: assetId,
          recordValue:
            normalizeText(
              asset.assetName
            ),
          fieldName:
            "ASSIGNED_USER_ID",
          oldValue:
            previousAssignedUserId === null
              ? null
              : String(
                  previousAssignedUserId
                ),
          newValue:
            newAssignedUserId === null
              ? null
              : String(
                  newAssignedUserId
                ),
          actionType:
            "ASSIGNMENT_CHANGE",
          changedBy
        }
      );
    }

    await writeApplicationAudit(
      transaction,
      {
        recordId: assetId,
        recordValue:
          normalizeText(asset.assetName),
        actionType: "UPDATE",
        changedBy
      }
    );

    await transaction.commit();

    return getITAssetById(assetId);
  } catch (error) {
    await transaction.rollback();
    throw error;
  }
}

export async function deleteITAsset({
  assetId,
  changedBy,
  changedByUserId
}) {
  await poolConnect;

  const transaction =
    new sql.Transaction(pool);

  await transaction.begin();

  try {
    const currentResult =
      await new sql.Request(transaction)
        .input(
          "assetId",
          sql.Int,
          Number(assetId)
        )
        .query(`
          SELECT
            Id,
            ASSET_NAME
          FROM dbo.IT_Assets
          WHERE Id = @assetId;
        `);

    const current =
      currentResult.recordset?.[0];

    if (!current) {
      throw lookupNotFound(
        "Asset not found."
      );
    }

    /*
      Write the audit record before permanently
      deleting the asset.
    */
    await writeApplicationAudit(
      transaction,
      {
        recordId: assetId,
        recordValue:
          current.ASSET_NAME,
        actionType: "DELETE",
        changedBy
      }
    );

    /*
      Remove assignment records first because
      they reference the asset.
    */
    await new sql.Request(transaction)
      .input(
        "assetId",
        sql.Int,
        Number(assetId)
      )
      .query(`
        DELETE FROM dbo.IT_Asset_Assignments
        WHERE ASSET_ID = @assetId;
      `);

    /*
      Permanently remove the asset.
      This also removes its manufacturer,
      model, OS, and user references.
    */
    const deleteResult =
      await new sql.Request(transaction)
        .input(
          "assetId",
          sql.Int,
          Number(assetId)
        )
        .query(`
          DELETE FROM dbo.IT_Assets
          OUTPUT DELETED.Id
          WHERE Id = @assetId;
        `);

    if (!deleteResult.recordset?.[0]) {
      throw lookupNotFound(
        "Asset not found."
      );
    }

    await transaction.commit();

    return {
      success: true
    };
  } catch (error) {
    if (
      transaction._aborted !== true
    ) {
      await transaction.rollback();
    }

    throw error;
  }
}

async function createLookupValue({
  tableName,
  columns,
  changedByUserId
}) {
  await poolConnect;

  const request =
    pool.request();

  const columnNames = [];
  const parameterNames = [];

  columns.forEach(
    (column, index) => {
      const parameterName =
        `value${index}`;

      columnNames.push(column.name);
      parameterNames.push(
        `@${parameterName}`
      );

      request.input(
        parameterName,
        column.type,
        column.value
      );
    }
  );

  request.input(
    "changedByUserId",
    sql.Int,
    normalizeInteger(changedByUserId)
  );

  const result = await request.query(`
    INSERT INTO ${tableName}
    (
      ${columnNames.join(", ")},
      CREATED_BY_USER_ID,
      UPDATED_BY_USER_ID
    )
    OUTPUT INSERTED.*
    VALUES
    (
      ${parameterNames.join(", ")},
      @changedByUserId,
      @changedByUserId
    );
  `);

  return result.recordset[0];
}

export function createManufacturer({
  name,
  changedByUserId
}) {
  return createLookupValue({
    tableName:
      "dbo.IT_Manufacturers",

    columns: [
      {
        name: "MANUFACTURER_NAME",
        type: sql.NVarChar(150),
        value: normalizeText(name)
      }
    ],

    changedByUserId
  });
}

export function createModel({
  manufacturerId,
  name,
  changedByUserId
}) {
  return createLookupValue({
    tableName:
      "dbo.IT_Models",

    columns: [
      {
        name: "MANUFACTURER_ID",
        type: sql.Int,
        value:
          normalizeInteger(
            manufacturerId
          )
      },
      {
        name: "MODEL_NAME",
        type: sql.NVarChar(200),
        value: normalizeText(name)
      }
    ],

    changedByUserId
  });
}

export function createOperatingSystem({
  name,
  platform,
  changedByUserId
}) {
  return createLookupValue({
    tableName:
      "dbo.IT_Operating_Systems",

    columns: [
      {
        name: "OS_NAME",
        type: sql.NVarChar(150),
        value: normalizeText(name)
      },
      {
        name: "PLATFORM",
        type: sql.NVarChar(50),
        value: normalizeText(platform)
      }
    ],

    changedByUserId
  });
}

export function createOperatingSystemVersion({
  operatingSystemId,
  versionName,
  buildNumber,
  changedByUserId
}) {
  return createLookupValue({
    tableName:
      "dbo.IT_Operating_System_Versions",

    columns: [
      {
        name: "OPERATING_SYSTEM_ID",
        type: sql.Int,
        value:
          normalizeInteger(
            operatingSystemId
          )
      },
      {
        name: "VERSION_NAME",
        type: sql.NVarChar(150),
        value:
          normalizeText(versionName)
      },
      {
        name: "BUILD_NUMBER",
        type: sql.NVarChar(100),
        value:
          normalizeText(buildNumber)
      }
    ],

    changedByUserId
  });
}

/* ============================================================
   INLINE LOOKUP UPDATE / DELETE
   ============================================================ */

function lookupBadRequest(message) {
  const error = new Error(message);
  error.statusCode = 400;
  return error;
}

function lookupNotFound(message) {
  const error = new Error(message);
  error.statusCode = 404;
  return error;
}

function lookupConflict(message, usageCount) {
  const error = new Error(message);
  error.statusCode = 409;
  error.usageCount = usageCount;
  return error;
}

export async function updateManufacturer({
  manufacturerId,
  name,
  changedByUserId
}) {
  await poolConnect;

  const normalizedName = normalizeText(name);

  if (!normalizedName) {
    throw lookupBadRequest("Manufacturer name is required.");
  }

  const result = await pool.request()
    .input("manufacturerId", sql.Int, Number(manufacturerId))
    .input("name", sql.NVarChar(150), normalizedName)
    .input("changedByUserId", sql.Int, normalizeInteger(changedByUserId))
    .query(`
      UPDATE dbo.IT_Manufacturers
      SET
        MANUFACTURER_NAME = @name,
        UPDATED_BY_USER_ID = @changedByUserId,
        UPDATED_AT = SYSDATETIME()
      OUTPUT INSERTED.Id, INSERTED.MANUFACTURER_NAME
      WHERE Id = @manufacturerId;
    `);

  if (!result.recordset?.[0]) {
    throw lookupNotFound("Manufacturer not found.");
  }

  return result.recordset[0];
}

export async function deleteManufacturer(
  manufacturerId
) {
  await poolConnect;

  const transaction =
    new sql.Transaction(pool);

  await transaction.begin();

  try {
    const manufacturerResult =
      await new sql.Request(transaction)
        .input(
          "manufacturerId",
          sql.Int,
          Number(manufacturerId)
        )
        .query(`
          SELECT
            Id,
            MANUFACTURER_NAME
          FROM dbo.IT_Manufacturers
          WHERE Id = @manufacturerId;
        `);

    const manufacturer =
      manufacturerResult.recordset?.[0];

    if (!manufacturer) {
      throw lookupNotFound(
        "Manufacturer not found."
      );
    }

    const assetUsageResult =
      await new sql.Request(transaction)
        .input(
          "manufacturerId",
          sql.Int,
          Number(manufacturerId)
        )
        .query(`
          SELECT COUNT(*) AS ASSET_COUNT
FROM dbo.IT_Assets
WHERE
  MANUFACTURER_ID = @manufacturerId
  AND IS_DELETED = 0;
        `);

    const assetCount =
      Number(
        assetUsageResult.recordset?.[0]
          ?.ASSET_COUNT || 0
      );

    if (assetCount > 0) {
      throw lookupConflict(
        `"${manufacturer.MANUFACTURER_NAME}" cannot be deleted because it is used by ${assetCount} asset${assetCount === 1 ? "" : "s"}.`,
        assetCount
      );
    }

    /*
      Automatically remove models belonging to
      this manufacturer when no assets use them.
    */
    await new sql.Request(transaction)
      .input(
        "manufacturerId",
        sql.Int,
        Number(manufacturerId)
      )
      .query(`
        DELETE model
        FROM dbo.IT_Models AS model
        WHERE
          model.MANUFACTURER_ID =
            @manufacturerId

          AND NOT EXISTS
          (
            SELECT 1
            FROM dbo.IT_Assets AS asset
            WHERE asset.MODEL_ID =
              model.Id
          );
      `);

    const remainingModelsResult =
      await new sql.Request(transaction)
        .input(
          "manufacturerId",
          sql.Int,
          Number(manufacturerId)
        )
        .query(`
          SELECT COUNT(*) AS MODEL_COUNT
          FROM dbo.IT_Models
          WHERE MANUFACTURER_ID =
            @manufacturerId;
        `);

    const remainingModelCount =
      Number(
        remainingModelsResult
          .recordset?.[0]
          ?.MODEL_COUNT || 0
      );

    if (remainingModelCount > 0) {
      throw lookupConflict(
        `"${manufacturer.MANUFACTURER_NAME}" cannot be deleted because ${remainingModelCount} model${remainingModelCount === 1 ? "" : "s"} are still referenced by assets.`,
        remainingModelCount
      );
    }

    await new sql.Request(transaction)
      .input(
        "manufacturerId",
        sql.Int,
        Number(manufacturerId)
      )
      .query(`
        DELETE FROM dbo.IT_Manufacturers
        WHERE Id = @manufacturerId;
      `);

    await transaction.commit();

    return {
      success: true
    };
  } catch (error) {
    if (
      transaction._aborted !== true
    ) {
      await transaction.rollback();
    }

    throw error;
  }
}

export async function updateModel({
  modelId,
  manufacturerId,
  name,
  changedByUserId
}) {
  await poolConnect;

  const normalizedManufacturerId = normalizeInteger(manufacturerId);
  const normalizedName = normalizeText(name);

  if (!normalizedManufacturerId || !normalizedName) {
    throw lookupBadRequest("Manufacturer and model name are required.");
  }

  const result = await pool.request()
    .input("modelId", sql.Int, Number(modelId))
    .input("manufacturerId", sql.Int, normalizedManufacturerId)
    .input("name", sql.NVarChar(200), normalizedName)
    .input("changedByUserId", sql.Int, normalizeInteger(changedByUserId))
    .query(`
      UPDATE dbo.IT_Models
      SET
        MANUFACTURER_ID = @manufacturerId,
        MODEL_NAME = @name,
        UPDATED_BY_USER_ID = @changedByUserId,
        UPDATED_AT = SYSDATETIME()
      OUTPUT INSERTED.Id, INSERTED.MANUFACTURER_ID, INSERTED.MODEL_NAME
      WHERE Id = @modelId;
    `);

  if (!result.recordset?.[0]) {
    throw lookupNotFound("Model not found.");
  }

  return result.recordset[0];
}

export async function deleteModel(modelId) {
  await poolConnect;

  const usage = await pool.request()
    .input("modelId", sql.Int, Number(modelId))
    .query(`
      SELECT COUNT(*) AS USAGE_COUNT
      FROM dbo.IT_Assets
      WHERE MODEL_ID = @modelId AND IS_DELETED = 0;
    `);

  const usageCount = Number(usage.recordset?.[0]?.USAGE_COUNT || 0);

  if (usageCount > 0) {
    throw lookupConflict(
      `This model cannot be deleted because it is used by ${usageCount} asset${usageCount === 1 ? "" : "s"}.`,
      usageCount
    );
  }

  const result = await pool.request()
    .input("modelId", sql.Int, Number(modelId))
    .query(`
      DELETE FROM dbo.IT_Models
      OUTPUT DELETED.Id
      WHERE Id = @modelId;
    `);

  if (!result.recordset?.[0]) {
    throw lookupNotFound("Model not found.");
  }

  return { success: true };
}

export async function updateOperatingSystem({
  operatingSystemId,
  name,
  platform,
  changedByUserId
}) {
  await poolConnect;

  const normalizedName = normalizeText(name);

  if (!normalizedName) {
    throw lookupBadRequest("Operating system name is required.");
  }

  const result = await pool.request()
    .input("operatingSystemId", sql.Int, Number(operatingSystemId))
    .input("name", sql.NVarChar(150), normalizedName)
    .input("platform", sql.NVarChar(50), normalizeText(platform))
    .input("changedByUserId", sql.Int, normalizeInteger(changedByUserId))
    .query(`
      UPDATE dbo.IT_Operating_Systems
      SET
        OS_NAME = @name,
        PLATFORM = @platform,
        UPDATED_BY_USER_ID = @changedByUserId,
        UPDATED_AT = SYSDATETIME()
      OUTPUT INSERTED.Id, INSERTED.OS_NAME, INSERTED.PLATFORM
      WHERE Id = @operatingSystemId;
    `);

  if (!result.recordset?.[0]) {
    throw lookupNotFound("Operating system not found.");
  }

  return result.recordset[0];
}

export async function deleteOperatingSystem(operatingSystemId) {
  await poolConnect;

  const usage = await pool.request()
    .input("operatingSystemId", sql.Int, Number(operatingSystemId))
    .query(`
      SELECT
        (SELECT COUNT(*) FROM dbo.IT_Assets
         WHERE OPERATING_SYSTEM_ID = @operatingSystemId AND IS_DELETED = 0)
        +
        (SELECT COUNT(*) FROM dbo.IT_Operating_System_Versions
         WHERE OPERATING_SYSTEM_ID = @operatingSystemId)
        AS USAGE_COUNT;
    `);

  const usageCount = Number(usage.recordset?.[0]?.USAGE_COUNT || 0);

  if (usageCount > 0) {
    throw lookupConflict(
      `This operating system cannot be deleted because it is used by ${usageCount} asset or version record${usageCount === 1 ? "" : "s"}.`,
      usageCount
    );
  }

  const result = await pool.request()
    .input("operatingSystemId", sql.Int, Number(operatingSystemId))
    .query(`
      DELETE FROM dbo.IT_Operating_Systems
      OUTPUT DELETED.Id
      WHERE Id = @operatingSystemId;
    `);

  if (!result.recordset?.[0]) {
    throw lookupNotFound("Operating system not found.");
  }

  return { success: true };
}

export async function updateOperatingSystemVersion({
  versionId,
  operatingSystemId,
  versionName,
  buildNumber,
  changedByUserId
}) {
  await poolConnect;

  const normalizedOperatingSystemId = normalizeInteger(operatingSystemId);
  const normalizedVersionName = normalizeText(versionName);

  if (!normalizedOperatingSystemId || !normalizedVersionName) {
    throw lookupBadRequest("Operating system and version name are required.");
  }

  const result = await pool.request()
    .input("versionId", sql.Int, Number(versionId))
    .input("operatingSystemId", sql.Int, normalizedOperatingSystemId)
    .input("versionName", sql.NVarChar(150), normalizedVersionName)
    .input("buildNumber", sql.NVarChar(100), normalizeText(buildNumber))
    .input("changedByUserId", sql.Int, normalizeInteger(changedByUserId))
    .query(`
      UPDATE dbo.IT_Operating_System_Versions
      SET
        OPERATING_SYSTEM_ID = @operatingSystemId,
        VERSION_NAME = @versionName,
        BUILD_NUMBER = @buildNumber,
        UPDATED_BY_USER_ID = @changedByUserId,
        UPDATED_AT = SYSDATETIME()
      OUTPUT INSERTED.Id, INSERTED.OPERATING_SYSTEM_ID,
             INSERTED.VERSION_NAME, INSERTED.BUILD_NUMBER
      WHERE Id = @versionId;
    `);

  if (!result.recordset?.[0]) {
    throw lookupNotFound("Operating system version not found.");
  }

  return result.recordset[0];
}

export async function deleteOperatingSystemVersion(versionId) {
  await poolConnect;

  const usage = await pool.request()
    .input("versionId", sql.Int, Number(versionId))
    .query(`
      SELECT COUNT(*) AS USAGE_COUNT
      FROM dbo.IT_Assets
      WHERE OPERATING_SYSTEM_VERSION_ID = @versionId
        AND IS_DELETED = 0;
    `);

  const usageCount = Number(usage.recordset?.[0]?.USAGE_COUNT || 0);

  if (usageCount > 0) {
    throw lookupConflict(
      `This operating system version cannot be deleted because it is used by ${usageCount} asset${usageCount === 1 ? "" : "s"}.`,
      usageCount
    );
  }

  const result = await pool.request()
    .input("versionId", sql.Int, Number(versionId))
    .query(`
      DELETE FROM dbo.IT_Operating_System_Versions
      OUTPUT DELETED.Id
      WHERE Id = @versionId;
    `);

  if (!result.recordset?.[0]) {
    throw lookupNotFound("Operating system version not found.");
  }

  return { success: true };
}
