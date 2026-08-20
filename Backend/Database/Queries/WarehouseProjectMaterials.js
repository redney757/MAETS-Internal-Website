//..................................IMPORTS................................//
import { sql, pool, poolConnect } from "../Client.js"; //SEE Backend/Database/Client.js in the README.md for details on this file

const WAREHOUSE_DB = "MAETS_WAREHOUSE_OPERATIONS";
//..................................HELPER FUNCTIONS................................//

/**
 * @function warehouseTable() constructs a fully qualified table name for the warehouse database.
 * @param {string} tableName - The name of the table
 * @returns {string} The fully qualified table name
 * Pseudocode:
 * RETURN the fully qualified table name in the format [WAREHOUSE_DB].[dbo].[tableName]
 */
function warehouseTable(tableName) { return `[${WAREHOUSE_DB}].[dbo].[${tableName}]`; }
/**
 * @function normalizeUser() normalizes the user value.
 * @param {string} value - The user value
 * @returns {string} The normalized user value
 * Pseudocode:
 * RETURN the user value or "UNKNOWN_USER" if the value is falsy
 */
function normalizeUser(value) { return value || "UNKNOWN_USER"; }
/**
 * @function toNullableString() converts a value to a nullable string.
 * @param {any} value - The value to convert
 * @returns {string|null} The nullable string
 * Pseudocode:
 * IF value is undefined or null THEN RETURN null
 * CONVERT value to string and trim whitespace
 * IF the resulting string is empty THEN RETURN null
 * ELSE RETURN the string
 */
function toNullableString(value) { if (value === undefined || value === null) return null; const t = String(value).trim(); return t.length ? t : null; }
/**
 * @function toNullableNumber() converts a value to a nullable number.
 * @param {any} value - The value to convert
 * @returns {number|null} The nullable number
 * Pseudocode:
 * IF value is undefined, null, or empty string THEN RETURN null
 * REMOVE any dollar signs or commas from the string
 * CONVERT the string to a number
 * IF the number is finite THEN RETURN the number
 * ELSE RETURN null
 */
function toNullableNumber(value) { if (value === undefined || value === null || value === "") return null; const n = Number(String(value).replace(/[$,]/g, "").trim()); return Number.isFinite(n) ? n : null; }
/**
 * @function toNullableDate() converts a value to a nullable date string in YYYY-MM-DD format.
 * @param {any} value - The value to convert
 * @returns {string|null} The nullable date string
 * Pseudocode:
 * IF value is undefined or null THEN RETURN null
 * CONVERT value to a Date object
 * IF the Date object is invalid THEN RETURN null
 * ELSE RETURN the date in YYYY-MM-DD format
 */

function toNullableDate(value) { if (!value) return null; const d = new Date(value); return Number.isNaN(d.getTime()) ? null : d.toISOString().slice(0,10); }
/**
 * @function toNullableBit() converts a value to a nullable boolean.
 * @param {any} value - The value to convert
 * @returns {boolean|null} The nullable boolean
 * Pseudocode:
 * IF value is undefined, null, or empty string THEN RETURN null
 * CONVERT value to a string and trim whitespace
 * CONVERT string to lowercase
 * IF string is in ["yes","y","true","1","required","purchase","x"] THEN RETURN true
 * IF string is in ["no","n","false","0"] THEN RETURN false
 * ELSE RETURN null
 */
function toNullableBit(value) { if (value === undefined || value === null || value === "") return null; const t = String(value).trim().toLowerCase(); if (["yes","y","true","1","required","purchase","x"].includes(t)) return true; if (["no","n","false","0"].includes(t)) return false; return null; }
/**
 * @function normalizeListType() normalizes the list type value.
 * @param {any} value - The value to normalize
 * @returns {string} The normalized list type
 * Pseudocode:
 * CONVERT value to a string and trim whitespace
 * CONVERT string to uppercase
 * IF string is not in ["RACK","FAB"] THEN THROW an error
 * ELSE RETURN the string
 */
function normalizeListType(value) { const t = String(value || "").trim().toUpperCase(); if (!["RACK","FAB"].includes(t)) throw new Error("List type must be RACK or FAB."); return t; }
/**
 * @function calculateTotalCost() calculates the total cost of a project material line.
 * @param {number} qtyRequired - The quantity required
 * @param {number} unitCost - The unit cost
 * @param {number} taxShip - The tax and shipping cost
 * @param {number} totalCost - The total cost (optional)
 * @returns {number|null} The calculated total cost
 * Pseudocode:
 * IF totalCost is not null or undefined THEN RETURN totalCost
 * CONVERT qtyRequired, unitCost, and taxShip to numbers
 * IF all values are zero THEN RETURN null
 * ELSE RETURN qtyRequired * unitCost + taxShip
 */
function calculateTotalCost(qtyRequired, unitCost, taxShip, totalCost) { if (totalCost !== null && totalCost !== undefined) return totalCost; const qty = Number(qtyRequired || 0); const unit = Number(unitCost || 0); const tax = Number(taxShip || 0); if (!qty && !unit && !tax) return null; return qty * unit + tax; }


/**
 * @async @function getProjectMaterialStatuses() retrieves the project material statuses from the warehouse database.
 * @returns {Array} An array of project material statuses
 * Pseudocode:
 * WAIT for database connection pool to be ready
 * EXECUTE the SQL query to retrieve project material statuses
 * RETURN the project material statuses
 */
export async function getProjectMaterialStatuses() {
  await poolConnect;
  const result = await pool.request().query(`
    SELECT StatusCode, StatusName, AppliesToListType, SortOrder
    FROM ${warehouseTable("ProjectMaterialStatusLookup")}
    ORDER BY SortOrder ASC, StatusCode ASC;
  `);
  return result.recordset || [];
}
/**
 * @async @function getProjectMaterialProjects() retrieves the project material projects from the warehouse database.
 * @returns {Array} An array of project material projects
 * Pseudocode:
 * WAIT for database connection pool to be ready
 * EXECUTE the SQL query to retrieve project material projects
 * RETURN the project material projects
 */
export async function getProjectMaterialProjects() {
  await poolConnect;
  const result = await pool.request().query(`
    SELECT p.ProjectId, p.ProjectNumber, p.ProjectName, p.Customer, p.Status, p.AwardDate, p.DueDate,
      p.CreatedAt, p.CreatedBy, p.UpdatedAt, p.UpdatedBy,
      COUNT(DISTINCT ml.ListId) AS ListCount,
      COUNT(line.LineId) AS LineCount,
      SUM(CASE WHEN ISNULL(line.StatusCode, '') = 'R' THEN 1 ELSE 0 END) AS ReceivedLineCount,
      SUM(CASE WHEN ISNULL(line.StatusCode, '') IN ('O','P','S','Q') THEN 1 ELSE 0 END) AS InProcessLineCount,
      SUM(ISNULL(line.TotalCost, 0)) AS TotalCost
    FROM ${warehouseTable("Projects")} p
    LEFT JOIN ${warehouseTable("ProjectMaterialLists")} ml ON ml.ProjectId = p.ProjectId
    LEFT JOIN ${warehouseTable("ProjectMaterialLines")} line ON line.ProjectId = p.ProjectId
    GROUP BY p.ProjectId, p.ProjectNumber, p.ProjectName, p.Customer, p.Status, p.AwardDate, p.DueDate,
      p.CreatedAt, p.CreatedBy, p.UpdatedAt, p.UpdatedBy
    ORDER BY CASE WHEN p.Status IN ('ACTIVE','IN_PROGRESS','OPEN') THEN 0 ELSE 1 END, p.CreatedAt DESC, p.ProjectNumber ASC;
  `);
  return result.recordset || [];
}
/**
 * @async @function createProjectMaterialProject() creates a new project material project in the warehouse database.
 * @param {Object} params - The project material project parameters
 * @param {string} params.projectNumber - The project number
 * @param {string} params.projectName - The project name
 * @param {string} [params.customer] - The customer
 * @param {string} [params.status] - The project status
 * @param {Date} [params.awardDate] - The award date
 * @param {Date} [params.dueDate] - The due date
 * @param {string} params.createdBy - The user who created the project
 * @returns {Object} The created project material project
 * Pseudocode:
 * WAIT for database connection pool to be ready
 * SPECIFY the required parameters for the new project material project
 * VALIDATE the required parameters
 * EXECUTE the SQL query to insert the new project material project
 * RETURN the created project material project
 */
export async function createProjectMaterialProject({ projectNumber, projectName, customer, status = "ACTIVE", awardDate, dueDate, createdBy }) {
  await poolConnect;
  const number = toNullableString(projectNumber); const name = toNullableString(projectName);
  if (!number) throw new Error("Project number is required."); if (!name) throw new Error("Project name is required.");
  const result = await pool.request()
    .input("projectNumber", sql.NVarChar(100), number)
    .input("projectName", sql.NVarChar(255), name)
    .input("customer", sql.NVarChar(255), toNullableString(customer))
    .input("status", sql.NVarChar(50), toNullableString(status) || "ACTIVE")
    .input("awardDate", sql.Date, toNullableDate(awardDate))
    .input("dueDate", sql.Date, toNullableDate(dueDate))
    .input("createdBy", sql.NVarChar(255), normalizeUser(createdBy))
    .query(`INSERT INTO ${warehouseTable("Projects")} (ProjectNumber, ProjectName, Customer, Status, AwardDate, DueDate, CreatedBy, CreatedAt)
      OUTPUT INSERTED.* VALUES (@projectNumber, @projectName, @customer, @status, @awardDate, @dueDate, @createdBy, SYSUTCDATETIME());`);
  return result.recordset[0];
}
/**
 * @async @function getProjectMaterialProject() retrieves a project material project by its ID from the warehouse database.
 * @param {number} projectId - The ID of the project material project
 * @returns {Object|null} The project material project or null if not found
 * Pseudocode:
 * WAIT for database connection pool to be ready.
 * SPECIFY the input parameter for the project ID
 * EXECUTE the SQL query to retrieve the project material project by its ID
 * RETURN the project material project or null if not found
 */
export async function getProjectMaterialProject(projectId) {
  await poolConnect;
  const result = await pool.request().input("projectId", sql.Int, Number(projectId)).query(`SELECT TOP 1 * FROM ${warehouseTable("Projects")} WHERE ProjectId = @projectId;`);
  return result.recordset[0] || null;
}
/**
 * @async @function updateProjectMaterialProject() updates a project material project in the warehouse database.
 * @param {Object} params - The project material project parameters
 * @param {number} params.projectId - The ID of the project material project
 * @param {Object} params.updates - The updates to apply to the project material project
 * @returns {Object|null} The updated project material project or null if not found
 * Pseudocode:
 * WAIT for database connection pool to be ready
 * SPECIFY the input parameters for the project ID and updates
 * EXECUTE the SQL query to update the project material project
 * RETURN the updated project material project or null if not found
 */
export async function updateProjectMaterialProject({ projectId, updates = {} }) {
  await poolConnect;
  const result = await pool.request()
    .input("projectId", sql.Int, Number(projectId))
    .input("projectNumber", sql.NVarChar(100), toNullableString(updates.projectNumber || updates.ProjectNumber))
    .input("projectName", sql.NVarChar(255), toNullableString(updates.projectName || updates.ProjectName))
    .input("customer", sql.NVarChar(255), toNullableString(updates.customer || updates.Customer))
    .input("status", sql.NVarChar(50), toNullableString(updates.status || updates.Status))
    .input("awardDate", sql.Date, toNullableDate(updates.awardDate || updates.AwardDate))
    .input("dueDate", sql.Date, toNullableDate(updates.dueDate || updates.DueDate))
    .input("updatedBy", sql.NVarChar(255), normalizeUser(updates.updatedBy))
    .query(`UPDATE ${warehouseTable("Projects")} SET ProjectNumber=COALESCE(@projectNumber,ProjectNumber), ProjectName=COALESCE(@projectName,ProjectName), Customer=@customer, Status=COALESCE(@status,Status), AwardDate=@awardDate, DueDate=@dueDate, UpdatedBy=@updatedBy, UpdatedAt=SYSUTCDATETIME() OUTPUT INSERTED.* WHERE ProjectId=@projectId;`);
  return result.recordset[0];
}
/**
 * @async @function getProjectMaterialLists() retrieves the project material lists for a given project ID.
 * @param {number} projectId - The ID of the project
 * @returns {Array} An array of project material lists
 * Pseudocode:
 * WAIT for database connection pool to be ready
 * SPECIFY the input parameter for the project ID
 * EXECUTE the SQL query to retrieve the project material lists for the given project ID
 * RETURN the project material lists
 */
export async function getProjectMaterialLists(projectId) {
  await poolConnect;
  const result = await pool.request().input("projectId", sql.Int, Number(projectId)).query(`
    SELECT ml.*, COUNT(line.LineId) AS LineCount,
      SUM(CASE WHEN ISNULL(line.StatusCode,'')='R' THEN 1 ELSE 0 END) AS ReceivedLineCount,
      SUM(CASE WHEN ISNULL(line.StatusCode,'')='P' THEN 1 ELSE 0 END) AS PartialLineCount,
      SUM(CASE WHEN ISNULL(line.StatusCode,'')='O' THEN 1 ELSE 0 END) AS OnOrderLineCount,
      SUM(ISNULL(line.TotalCost,0)) AS TotalCost
    FROM ${warehouseTable("ProjectMaterialLists")} ml
    LEFT JOIN ${warehouseTable("ProjectMaterialLines")} line ON line.ListId = ml.ListId
    WHERE ml.ProjectId=@projectId
    GROUP BY ml.ListId, ml.ProjectId, ml.ListType, ml.ListName, ml.OriginalFileName, ml.CreatedAt, ml.CreatedByUserId, ml.CreatedBy, ml.UpdatedAt, ml.UpdatedBy
    ORDER BY ml.CreatedAt DESC;
  `);
  return result.recordset || [];
}
/**
 * @async @function createProjectMaterialList() creates a new project material list.
 * @param {Object} params - The parameters for creating the project material list
 * @param {number} params.projectId - The ID of the project
 * @param {string} params.listType - The type of the list
 * @param {string} params.listName - The name of the list
 * @param {string} params.originalFileName - The original file name
 * @param {string} params.createdBy - The user who created the list
 * @returns {Object} The created project material list
 * Pseudocode:
 * WAIT for database connection pool to be ready
 * SPECIFY the input parameters for the SQL query
 * EXECUTE the SQL query to insert a new project material list into the database
 * RETURN the created project material list
 */
export async function createProjectMaterialList({ projectId, listType, listName, originalFileName, createdBy }) {
  await poolConnect;
  const type = normalizeListType(listType); const name = toNullableString(listName) || (type === "RACK" ? "Rack Material List" : "Fab Shop List");
  const result = await pool.request()
    .input("projectId", sql.Int, Number(projectId)).input("listType", sql.NVarChar(25), type).input("listName", sql.NVarChar(150), name)
    .input("originalFileName", sql.NVarChar(255), toNullableString(originalFileName)).input("createdBy", sql.NVarChar(255), normalizeUser(createdBy))
    .query(`INSERT INTO ${warehouseTable("ProjectMaterialLists")} (ProjectId, ListType, ListName, OriginalFileName, CreatedAt, CreatedBy) OUTPUT INSERTED.* VALUES (@projectId,@listType,@listName,@originalFileName,SYSUTCDATETIME(),@createdBy);`);
  return result.recordset[0];
}
/**
 * @async @function deleteProjectMaterialList() deletes a project material list.
 * @param {Object} params - The parameters for deleting the project material list
 * @param {number} params.listId - The ID of the list to delete
 * @param {string} params.deletedBy - The user who deleted the list
 * @returns {Object} The result of the deletion
 * Pseudocode:
 * WAIT for database connection pool to be ready
 * BEGIN a new transaction
 * SPECIFY the input parameter for the list ID
 * EXECUTE the SQL query to delete the project material lines and list
 * COMMIT the transaction
 * RETURN the result of the deletion
 */
export async function deleteProjectMaterialList({ listId, deletedBy }) {
  await poolConnect; const transaction = new sql.Transaction(pool);
  try { await transaction.begin(); await new sql.Request(transaction).input("listId", sql.Int, Number(listId)).query(`DELETE FROM ${warehouseTable("ProjectMaterialLines")} WHERE ListId=@listId; DELETE FROM ${warehouseTable("ProjectMaterialLists")} WHERE ListId=@listId;`); await transaction.commit(); return { success:true, message:"Material list deleted.", deletedBy: normalizeUser(deletedBy) }; }
  catch(err){ await transaction.rollback(); throw err; }
}
/**
 * @async @function getProjectMaterialLines() retrieves the project material lines for a given list ID.
 * @param {number} listId - The ID of the list
 * @returns {Array} The project material lines
 * Pseudocode:
 * WAIT for database connection pool to be ready
 * SPECIFY the input parameter for the list ID
 * EXECUTE the SQL query to retrieve the project material lines
 * RETURN the project material lines
 */
export async function getProjectMaterialLines(listId) {
  await poolConnect;
  const result = await pool.request().input("listId", sql.Int, Number(listId)).query(`
    SELECT line.*, status.StatusName
    FROM ${warehouseTable("ProjectMaterialLines")} line
    LEFT JOIN ${warehouseTable("ProjectMaterialStatusLookup")} status ON status.StatusCode = line.StatusCode
    WHERE line.ListId=@listId
    ORDER BY TRY_CONVERT(int,line.RackNumber), line.RackNumber, line.Drawing, TRY_CONVERT(int,line.ItemNumber), line.ItemNumber, line.LineId;
  `);
  return result.recordset || [];
}
/**
 * @async @function bulkCreateProjectMaterialLines() creates multiple project material lines for a given list and project.
 * @param {Object} params - The parameters for creating the project material lines
 * @param {number} params.listId - The ID of the list
 * @param {number} params.projectId - The ID of the project
 * @param {Array} params.lines - The array of lines to create
 * @param {string} params.createdBy - The user who created the lines
 * @returns {Object} The result of the bulk creation
 * Pseudocode:
 * WAIT for database connection pool to be ready
 * VALIDATE that at least one line is provided
 * BEGIN a new transaction
 * FOR each line in the lines array DO
 *   SPECIFY the input parameters for the SQL query
 *   EXECUTE the SQL query to insert the line into the database
 * COMMIT the transaction
 * RETURN the result of the bulk creation
 */
export async function bulkCreateProjectMaterialLines({ listId, projectId, lines = [], createdBy }) {
  await poolConnect;
  if (!Array.isArray(lines) || lines.length === 0) throw new Error("At least one material line is required.");
  const user = normalizeUser(createdBy); const transaction = new sql.Transaction(pool);
  try {
    await transaction.begin(); let inserted = 0;
    for (const rawLine of lines) {
      const description = toNullableString(rawLine.description || rawLine.Description);
      const partNumber = toNullableString(rawLine.partNumber || rawLine.PartNumber);
      const qtyRequired = toNullableNumber(rawLine.qtyRequired ?? rawLine.qty ?? rawLine.QtyRequired ?? rawLine.QTY);
      if (!description && !partNumber && !qtyRequired) continue;
      const unitCost = toNullableNumber(rawLine.unitCost ?? rawLine.price ?? rawLine.UnitCost ?? rawLine.PRICE);
      const taxShip = toNullableNumber(rawLine.taxShip ?? rawLine.TaxShip);
      const totalCost = calculateTotalCost(qtyRequired, unitCost, taxShip, toNullableNumber(rawLine.totalCost ?? rawLine.TotalCost));
      await new sql.Request(transaction)
        .input("listId", sql.Int, Number(listId)).input("projectId", sql.Int, Number(projectId))
        .input("statusCode", sql.NVarChar(5), toNullableString(rawLine.statusCode || rawLine.StatusCode || rawLine.STATUS))
        .input("drawing", sql.NVarChar(150), toNullableString(rawLine.drawing || rawLine.Drawing))
        .input("whereUsed", sql.NVarChar(150), toNullableString(rawLine.whereUsed || rawLine.WhereUsed))
        .input("rackName", sql.NVarChar(100), toNullableString(rawLine.rackName || rawLine.RackName))
        .input("rackNumber", sql.NVarChar(50), toNullableString(rawLine.rackNumber || rawLine.RackNumber))
        .input("assemblyPartNumber", sql.NVarChar(150), toNullableString(rawLine.assemblyPartNumber || rawLine.AssemblyPartNumber))
        .input("itemNumber", sql.NVarChar(75), toNullableString(rawLine.itemNumber || rawLine.ItemNumber))
        .input("qtyRequired", sql.Decimal(18,4), qtyRequired).input("unitOfIssue", sql.NVarChar(25), toNullableString(rawLine.unitOfIssue || rawLine.UnitOfIssue))
        .input("source", sql.NVarChar(100), toNullableString(rawLine.source || rawLine.Source)).input("purchaseRequired", sql.Bit, toNullableBit(rawLine.purchaseRequired || rawLine.PurchaseRequired))
        .input("description", sql.NVarChar(500), description).input("manufacturer", sql.NVarChar(200), toNullableString(rawLine.manufacturer || rawLine.Manufacturer))
        .input("partNumber", sql.NVarChar(200), partNumber).input("partType", sql.NVarChar(100), toNullableString(rawLine.partType || rawLine.PartType || rawLine.type))
        .input("poNumber", sql.NVarChar(100), toNullableString(rawLine.poNumber || rawLine.PONumber)).input("vendor", sql.NVarChar(200), toNullableString(rawLine.vendor || rawLine.Vendor))
        .input("dateReceived", sql.Date, toNullableDate(rawLine.dateReceived || rawLine.DateReceived)).input("qtyReceived", sql.Decimal(18,4), toNullableNumber(rawLine.qtyReceived || rawLine.QtyReceived))
        .input("unitCost", sql.Decimal(18,4), unitCost).input("taxShip", sql.Decimal(18,4), taxShip).input("totalCost", sql.Decimal(18,4), totalCost)
        .input("notes", sql.NVarChar(sql.MAX), toNullableString(rawLine.notes || rawLine.Notes)).input("remark", sql.NVarChar(sql.MAX), toNullableString(rawLine.remark || rawLine.Remark))
        .input("createdBy", sql.NVarChar(255), user)
        .query(`INSERT INTO ${warehouseTable("ProjectMaterialLines")} (ListId,ProjectId,StatusCode,Drawing,WhereUsed,RackName,RackNumber,AssemblyPartNumber,ItemNumber,QtyRequired,UnitOfIssue,Source,PurchaseRequired,Description,Manufacturer,PartNumber,PartType,PONumber,Vendor,DateReceived,QtyReceived,UnitCost,TaxShip,TotalCost,Notes,Remark,CreatedAt,CreatedBy) VALUES (@listId,@projectId,UPPER(@statusCode),@drawing,@whereUsed,@rackName,@rackNumber,@assemblyPartNumber,@itemNumber,@qtyRequired,@unitOfIssue,@source,@purchaseRequired,@description,@manufacturer,@partNumber,@partType,@poNumber,@vendor,@dateReceived,@qtyReceived,@unitCost,@taxShip,@totalCost,@notes,@remark,SYSUTCDATETIME(),@createdBy);`);
      inserted++;
    }
    await transaction.commit(); return { success:true, inserted, message:`${inserted} material line(s) saved.` };
  } catch(err){ await transaction.rollback(); throw err; }
}
/**
 * @async @function updateProjectMaterialLine() updates a project material line with the given updates.
 * @param {Object} params - The parameters for updating the project material line
 * @param {number} params.lineId - The ID of the line to update
 * @param {Object} params.updates - The updates to apply to the line
 * @param {string} params.updatedBy - The user who updated the line
 * @returns {Object} The updated project material line
 * Pseudocode:
 * WAIT for database connection pool to be ready
 * SPECIFY the input parameters for the SQL query
 * EXECUTE the SQL query to update the project material line
 * RETURN the updated project material line
 */
export async function updateProjectMaterialLine({ lineId, updates = {}, updatedBy }) {
  await poolConnect;
  const qtyRequired = toNullableNumber(updates.qtyRequired ?? updates.QtyRequired);
  const unitCost = toNullableNumber(updates.unitCost ?? updates.UnitCost ?? updates.price);
  const taxShip = toNullableNumber(updates.taxShip ?? updates.TaxShip);
  const totalCost = calculateTotalCost(qtyRequired, unitCost, taxShip, toNullableNumber(updates.totalCost ?? updates.TotalCost));
  const result = await pool.request()
    .input("lineId", sql.Int, Number(lineId)).input("statusCode", sql.NVarChar(5), toNullableString(updates.statusCode || updates.StatusCode))
    .input("qtyReceived", sql.Decimal(18,4), toNullableNumber(updates.qtyReceived ?? updates.QtyReceived)).input("dateReceived", sql.Date, toNullableDate(updates.dateReceived || updates.DateReceived))
    .input("totalCost", sql.Decimal(18,4), totalCost).input("notes", sql.NVarChar(sql.MAX), toNullableString(updates.notes || updates.Notes))
    .input("remark", sql.NVarChar(sql.MAX), toNullableString(updates.remark || updates.Remark)).input("updatedBy", sql.NVarChar(255), normalizeUser(updatedBy || updates.updatedBy))
    .query(`UPDATE ${warehouseTable("ProjectMaterialLines")} SET StatusCode=COALESCE(UPPER(@statusCode),StatusCode), QtyReceived=COALESCE(@qtyReceived,QtyReceived), DateReceived=COALESCE(@dateReceived,DateReceived), TotalCost=COALESCE(@totalCost,TotalCost), Notes=COALESCE(@notes,Notes), Remark=COALESCE(@remark,Remark), UpdatedAt=SYSUTCDATETIME(), UpdatedBy=@updatedBy OUTPUT INSERTED.* WHERE LineId=@lineId;`);
  return result.recordset[0];
}
/**
 * @async @function deleteProjectMaterialLine() deletes a project material line with the given ID.
 * @param {Object} params - The parameters for deleting the project material line
 * @param {number} params.lineId - The ID of the line to delete
 * @param {string} params.deletedBy - The user who deleted the line
 * @returns {Object} The result of the deletion
 * Pseudocode:
 * WAIT for database connection pool to be ready
 * SPECIFY the input parameters for the SQL query
 * EXECUTE the SQL query to delete the project material line
 * RETURN the result of the deletion
 */
export async function deleteProjectMaterialLine({ lineId, deletedBy }) {
  await poolConnect;
  await pool.request().input("lineId", sql.Int, Number(lineId)).query(`DELETE FROM ${warehouseTable("ProjectMaterialLines")} WHERE LineId=@lineId;`);
  return { success:true, message:"Material line deleted.", deletedBy: normalizeUser(deletedBy) };
}
