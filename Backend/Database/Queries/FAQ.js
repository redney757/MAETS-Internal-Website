import { sql, getDatabase } from "../../Core/Database/connection.js";
import { FAQQueries } from "./QueryVariables.js";

/**
 * AUDIT
 */
/**
 * Inserts an audit record into the Application_Audit table.
 * @async @function insertAudit() inserts an audit record into the Application_Audit table with the provided details.
 * @param {Object} params - The audit record parameters
 * @param {string} params.auditType - The type of audit (e.g., "FAQ", "DMS", etc.)
 * @param {string} params.tableName - The name of the table being audited
 * @param {string|number} params.recordId - The ID of the record being audited
 * @param {string} params.fieldName - The name of the field being audited
 * @param {string|null} params.oldValue - The old value of the field (before change)
 * @param {string|null} params.newValue - The new value of the field (after change)
 * @param {string} params.actionType - The type of action performed (e.g., "INSERT", "UPDATE", "DELETE")
 * @param {string} params.changedBy - The user who performed the action (default: "SYSTEM")
 * @returns {Promise<void>} - A promise that resolves when the audit record is inserted.
 * Pseudocode:
 * WAIT for database connection pool to be ready
 * SPECIFY input parameters for the SQL query using the provided audit record details
 * EXECUTE the SQL query to insert the audit record into the Application_Audit table
 */
async function insertAudit({
  auditType = "FAQ",
  tableName,
  recordId,
  fieldName,
  oldValue = null,
  newValue = null,
  actionType,
  changedBy = "SYSTEM"
}) {
  const pool = await getDatabase();
  await pool.request()
    .input("auditType", sql.NVarChar(50), auditType)
    .input("tableName", sql.NVarChar(128), tableName)
    .input("recordId", sql.NVarChar(50), String(recordId))
    .input("fieldName", sql.NVarChar(128), fieldName)
    .input("oldValue", sql.NVarChar(sql.MAX), oldValue)
    .input("newValue", sql.NVarChar(sql.MAX), newValue)
    .input("actionType", sql.NVarChar(100), actionType)
    .input("changedBy", sql.NVarChar(100), changedBy)
    .query(FAQQueries.insertAudit);
}

/**
 * GET FULL FAQ STRUCTURE
 * @async @function getFAQs() retrieves the full FAQ structure from the database, including categories, questions, steps, and images.
 * @returns {Promise<Array>} An array of FAQ categories, each containing questions, steps, and images.
 * @throws {Error} If there is an error during the database query.
 * 
 * Pseudocode:
 * WAIT for database connection pool to be ready
 * QUERY FAQ_Categories table for all categories
 * QUERY FAQ_Questions table for all questions
 * QUERY FAQ_Steps table for all steps
 * QUERY FAQ_Step_Images table for all images
 * MAP categories, questions, steps, and images into a hierarchical structure
 * RETURN the structured FAQ data
 */
export async function getFAQs() {
  const pool = await getDatabase();
  /**
   * @constant {result} categoriesResult - Result of the query to retrieve FAQ categories
   */
  const categoriesResult = await pool.request().query(FAQQueries.categoriesResult);
  /**
   * @constant {result} questionsResult - Result of the query to retrieve FAQ questions
   */
  const questionsResult = await pool.request().query(FAQQueries.questionResult);
  /**
   * @constant {result} stepsResult - Result of the query to retrieve FAQ steps
   */
  const stepsResult = await pool.request().query(FAQQueries.stepsResult);
  /**
   * @constant {result} imagesResult - Result of the query to retrieve FAQ step images
   */
  const imagesResult = await pool.request().query(FAQQueries.imagesResult);
  /**
   * @constant {Array} categories - Array of FAQ categories with nested questions, steps, and images
   */
  const categories = categoriesResult.recordset.map(c => ({
    categoryId: c.Id,
    categoryName: c.NAME,
    description: c.DESCRIPTION,
    sortOrder: c.SORT_ORDER,
    questions: []
  }));
  /**
   * @constant {Object} categoryMap - Map of category IDs to category objects
   */
  const categoryMap = {};
  categories.forEach(c => {
    categoryMap[c.categoryId] = c;
  });

  /**
   * @constant {Object} stepsMap - Map of step IDs to step objects
   */
  const stepsMap = {};
  stepsResult.recordset.forEach(step => {
    stepsMap[step.Id] = {
      id: step.Id,
      faqId: step.FAQ_ID,
      stepNumber: step.STEP_NUMBER,
      stepTitle: step.STEP_TITLE,
      stepBody: step.STEP_BODY,
      images: []
    };
  });

  imagesResult.recordset.forEach(img => {
    if (stepsMap[img.STEP_ID]) {
      stepsMap[img.STEP_ID].images.push({
        id: img.Id,
        stepId: img.STEP_ID,
        imageUrl: img.IMAGE_URL,
        imageFileName: img.IMAGE_FILE_NAME,
        imageMimeType: img.IMAGE_MIME_TYPE,
        caption: img.CAPTION,
        sortOrder: img.SORT_ORDER
      });
    }
  });
  /**
   * @constant {Object} faqStepsMap - Map of FAQ IDs to arrays of step objects
   */
  const faqStepsMap = {};
  stepsResult.recordset.forEach(step => {
    if (!faqStepsMap[step.FAQ_ID]) {
      faqStepsMap[step.FAQ_ID] = [];
    }

    faqStepsMap[step.FAQ_ID].push(stepsMap[step.Id]);
  });

  questionsResult.recordset.forEach(q => {
    const questionObj = {
      id: q.Id,
      categoryId: q.CATEGORY_ID,
      question: q.QUESTION,
      answer: q.ANSWER,
      sortOrder: q.SORT_ORDER,
      steps: faqStepsMap[q.Id] || []
    };

    if (categoryMap[q.CATEGORY_ID]) {
      categoryMap[q.CATEGORY_ID].questions.push(questionObj);
    }
  });

  return categories;
}

/**
 * CATEGORY CRUD
 * @async @function createFAQCategory() creates a new FAQ category in the database and logs the action in the audit table.
 * @param {Object} params - The category creation parameters
 * @param {string} params.name - The name of the category
 * @param {string} [params.description] - The description of the category
 * @param {string} [params.changedBy="SYSTEM"] - The user who made the change
 * Pseudocode:
 * WAIT for database connection pool to be ready
 * SPECIFY input parameters for the SQL query using the provided category details
 * EXECUTE the SQL query to insert the new category
 * LOG the action in the audit table
 * RETURN the created category object
 */
export async function createFAQCategory({
  name,
  description = null,
  changedBy = "SYSTEM"
}) {
  const pool = await getDatabase();

  const result = await pool.request()
    .input("name", sql.NVarChar(100), name)
    .input("description", sql.NVarChar(500), description)
    .query(FAQQueries.createFAQCategory);

  const created = result.recordset[0];

  await insertAudit({
    tableName: "FAQ_Categories",
    recordId: created.Id,
    fieldName: "CATEGORY",
    oldValue: null,
    newValue: created.NAME,
    actionType: "INSERT",
    changedBy
  });

  return {
    categoryId: created.Id,
    categoryName: created.NAME,
    description: created.DESCRIPTION,
    sortOrder: created.SORT_ORDER
  };
}
/**
 * @async @function updateFAQCategory() updates an existing FAQ category in the database and logs the action in the audit table.
 * @param {Object} params - The category update parameters
 * @param {number} params.id - The ID of the category to update
 * @param {string} params.name - The new name of the category
 * @param {string} [params.description] - The new description of the category
 * @param {number} [params.sortOrder=0] - The new sort order of the category
 * @param {string} [params.changedBy="SYSTEM"] - The user who made the change
 * Pseudocode:
 * WAIT for database connection pool to be ready
 * QUERY the database to check if the category exists
 * IF the category does not exist, THROW an error
 * SPECIFY input parameters for the SQL query using the provided category details
 * EXECUTE the SQL query to update the existing category
 * LOG the action in the audit table with old and new values
 * RETURN an object indicating that the update was successful
 */
export async function updateFAQCategory({
  id,
  name,
  description = null,
  sortOrder = 0,
  changedBy = "SYSTEM"
}) {
  const pool = await getDatabase();

  const existingResult = await pool.request()
    .input("id", sql.Int, id)
    .query(FAQQueries.categoriesExistingResult);

  const existing = existingResult.recordset[0];

  if (!existing) {
    throw new Error("Category not found.");
  }

  await pool.request()
    .input("id", sql.Int, id)
    .input("name", sql.NVarChar(100), name)
    .input("description", sql.NVarChar(500), description)
    .input("sortOrder", sql.Int, sortOrder)
    .query(FAQQueries.updateFAQCategory);

  await insertAudit({
    tableName: "FAQ_Categories",
    recordId: id,
    fieldName: "CATEGORY",
    oldValue: existing.NAME,
    newValue: name,
    actionType: "UPDATE",
    changedBy
  });

  return { updated: true };
}
/**
 * @async @function deleteFAQCategory() deletes an existing FAQ category from the database and logs the action in the audit table.
 * @param {number} id - The ID of the category to delete
 * @param {string} [changedBy="SYSTEM"] - The user who made the change
 * @returns {number} The number of rows affected
 * Pseudocode:
 * WAIT for database connection pool to be ready
 * QUERY the database to check if the category exists
 * IF the category does not exist, RETURN 0
 * EXECUTE the SQL query to delete the existing category
 * LOG the action in the audit table with old and new values
 * RETURN the number of rows affected by the delete operation
 */

export async function deleteFAQCategory(id, changedBy = "SYSTEM") {
  const pool = await getDatabase();

  const existingResult = await pool.request()
    .input("id", sql.Int, id)
    .query(FAQQueries.categoriesExistingResult);

  const existing = existingResult.recordset[0];

  if (!existing) {
    return 0;
  }

  const result = await pool.request()
    .input("id", sql.Int, id)
    .query(FAQQueries.deleteFAQCategory);

  await insertAudit({
    tableName: "FAQ_Categories",
    recordId: id,
    fieldName: "CATEGORY",
    oldValue: existing.NAME,
    newValue: null,
    actionType: "DELETE",
    changedBy
  });

  return result.rowsAffected[0];
}

/**
 * FAQ QUESTION CRUD
 * @async @function createFAQ() creates a frequently asked question to the database from information provided by the user
 * @param {Object} params the category of parameters
 * @param {Number} params.catagoryID identifier for inserting the question into the right section of the database
 * @param {String} [params.question] question to be answered created by the user provided in a form 
 * @param {String} [param.answer] description including multiple steps for the provided question 
 * @param {String} [param.createdBy="SYSTEM"] description of who performed this action of creating an FAQ
 * Pseudocode:
 * WAIT for database connection pool to be ready
 * SPECIFY input parameters for the SQL query using the provided FAQ details
 * EXECUTE the SQL query to insert the new FAQ question into the database
 * LOG the action in the audit table with old and new values
 * RETURN the created FAQ object with its ID, category ID, question, and answer
 */
export async function createFAQ({
  categoryId,
  question,
  answer,
  createdBy = "SYSTEM"
}) {
  const pool = await getDatabase();

  const result = await pool.request()
    .input("categoryId", sql.Int, categoryId)
    .input("question", sql.NVarChar(500), question)
    .input("answer", sql.NVarChar(sql.MAX), answer || null)
    .input("createdBy", sql.NVarChar(100), createdBy)
    .query(FAQQueries.createFAQ);

  const created = result.recordset[0];

  await insertAudit({
    tableName: "FAQ_Questions",
    recordId: created.Id,
    fieldName: "FAQ",
    oldValue: null,
    newValue: created.QUESTION,
    actionType: "INSERT",
    changedBy: createdBy
  });

  return {
    id: created.Id,
    categoryId: created.CATEGORY_ID,
    question: created.QUESTION,
    answer: created.ANSWER
  };
}
/**
 * @async @function updateFAQ() updates an existing FAQ question in the database and logs the action in the audit table.
 * @param {Object} params - The parameters for updating the FAQ
 * @param {number} params.id - The ID of the FAQ to update
 * @param {string} [params.question] - The updated question
 * @param {string} [params.answer] - The updated answer
 * @param {number} [params.categoryId] - The updated category ID
 * @param {string} [params.changedBy="SYSTEM"] - The user who made the change
 * @returns {Object} An object indicating that the update was successful
 * Pseudocode:
 * WAIT fot the database connection pool to be ready
 * QUERY the database to check if the FAQ exists
 * IF the FAQ does not exist, THROW an error
 * SPECIFY input parameters for the SQL query using the provided FAQ details
 * EXECUTE the SQL query to update the existing FAQ question
 * LOG the action in the audit table with old and new values
 * RETURN an object indicating that the update was successful
 */
export async function updateFAQ({
  id,
  question,
  answer,
  categoryId,
  changedBy = "SYSTEM"
}) {
  const pool = await getDatabase();

  const existingResult = await pool.request()
    .input("id", sql.Int, id)
    .query(FAQQueries.questionsExistingResult);

  const existing = existingResult.recordset[0];

  if (!existing) {
    throw new Error("FAQ not found.");
  }

  await pool.request()
    .input("id", sql.Int, id)
    .input("question", sql.NVarChar(500), question)
    .input("answer", sql.NVarChar(sql.MAX), answer || null)
    .input("categoryId", sql.Int, categoryId)
    .input("changedBy", sql.NVarChar(100), changedBy)
    .query(FAQQueries.updateFAQ);

  await insertAudit({
    tableName: "FAQ_Questions",
    recordId: id,
    fieldName: "FAQ",
    oldValue: existing.QUESTION,
    newValue: question,
    actionType: "UPDATE",
    changedBy
  });

  return { updated: true };
}
/**
 * @async @function deleteFAQ() deletes an existing FAQ question from the database and logs the action in the audit table.
 * @param {number} id - The ID of the FAQ to delete
 * @param {string} [changedBy="SYSTEM"] - The user who made the change
 * @returns {number} The number of rows affected
 * Pseudocode:
 * WAIT for the database connection pool to be ready
 * QUERY the database to check if the FAQ exists
 * IF the FAQ does not exist, RETURN 0
 * EXECUTE the SQL query to delete the existing FAQ question
 * LOG the action in the audit table with old and new values
 * RETURN the number of rows affected
 */
export async function deleteFAQ(id, changedBy = "SYSTEM") {
  const pool = await getDatabase();

  const existingResult = await pool.request()
    .input("id", sql.Int, id)
    .query(FAQQueries.questionsExistingResult);

  const existing = existingResult.recordset[0];

  if (!existing) {
    return 0;
  }

  const result = await pool.request()
    .input("id", sql.Int, id)
    .query(FAQQueries.deleteFAQQuestion);

  await insertAudit({
    tableName: "FAQ_Questions",
    recordId: id,
    fieldName: "FAQ",
    oldValue: existing.QUESTION,
    newValue: null,
    actionType: "DELETE",
    changedBy
  });

  return result.rowsAffected[0];
}

/**
 * STEP CRUD
 * @async @function createFAQStep() creates a new step for a specific FAQ question in the database and logs the action in the audit table.
 * @param {Object} params - The parameters for creating the FAQ step
 * @param {number} params.faqId - The ID of the FAQ question to which the step belongs
 * @param {number} params.stepNumber - The number of the step in the sequence
 * @param {string} [params.stepTitle] - The title of the step (optional)
 * @param {string} params.stepBody - The body/content of the step
 * @param {string} [params.changedBy="SYSTEM"] - The user who made the change
 * @returns {Object} An object representing the created FAQ step, including its ID, FAQ ID, step number, title, body, and an empty images array.
 * Pseudocode:
 * WAIT for database connection pool to be ready
 * SPECIFY input parameters for the SQL query using the provided FAQ step details
 * EXECUTE the SQL query to insert the new FAQ step into the database
 * LOG the action in the audit table with old and new values
 * RETURN an object representing the created FAQ step, including its ID, FAQ ID, step number, title, body, and an empty images array.
 */
export async function createFAQStep({
  faqId,
  stepNumber,
  stepTitle = null,
  stepBody,
  changedBy = "SYSTEM"
}) {
  const pool = await getDatabase();

  const result = await pool.request()
    .input("faqId", sql.Int, faqId)
    .input("stepNumber", sql.Int, stepNumber)
    .input("stepTitle", sql.NVarChar(200), stepTitle)
    .input("stepBody", sql.NVarChar(sql.MAX), stepBody)
    .query(FAQQueries.createFAQstep);

  const created = result.recordset[0];

  await insertAudit({
    tableName: "FAQ_Steps",
    recordId: created.Id,
    fieldName: "STEP",
    oldValue: null,
    newValue: created.STEP_BODY,
    actionType: "INSERT",
    changedBy
  });

  return {
    id: created.Id,
    faqId: created.FAQ_ID,
    stepNumber: created.STEP_NUMBER,
    stepTitle: created.STEP_TITLE,
    stepBody: created.STEP_BODY,
    images: []
  };
}

export async function updateFAQStep({
  id,
  stepNumber,
  stepTitle = null,
  stepBody,
  changedBy = "SYSTEM"
}) {
  const pool = await getDatabase();

  const existingResult = await pool.request()
    .input("id", sql.Int, id)
    .query(FAQQueries.stepExistingResult);

  const existing = existingResult.recordset[0];

  if (!existing) {
    throw new Error("Step not found.");
  }

  await pool.request()
    .input("id", sql.Int, id)
    .input("stepNumber", sql.Int, stepNumber)
    .input("stepTitle", sql.NVarChar(200), stepTitle)
    .input("stepBody", sql.NVarChar(sql.MAX), stepBody)
    .query(FAQQueries.updateFAQStep);

  await insertAudit({
    tableName: "FAQ_Steps",
    recordId: id,
    fieldName: "STEP",
    oldValue: existing.STEP_BODY,
    newValue: stepBody,
    actionType: "UPDATE",
    changedBy
  });

  return { updated: true };
}

export async function deleteFAQStep(id, changedBy = "SYSTEM") {
  const pool = await getDatabase();

  const existingResult = await pool.request()
    .input("id", sql.Int, id)
    .query(FAQQueries.stepExistingResult);

  const existing = existingResult.recordset[0];

  if (!existing) {
    return 0;
  }

  const result = await pool.request()
    .input("id", sql.Int, id)
    .query(FAQQueries.deleteFAQStep);

  await insertAudit({
    tableName: "FAQ_Steps",
    recordId: id,
    fieldName: "STEP",
    oldValue: existing.STEP_BODY,
    newValue: null,
    actionType: "DELETE",
    changedBy
  });

  return result.rowsAffected[0];
}

/**
 * STEP IMAGE CRUD
 * @async @function createFAQStepImage() creates a new image for a specific FAQ step in the database and logs the action in the audit table.
 * @param {Object} params - The parameters for creating the FAQ step image
 * @param {number} params.stepId - The ID of the FAQ step to which the image belongs
 * @param {string} [params.imageUrl] - The URL of the image (optional)
 * @param {Buffer} [params.file] - The image file data (optional)
 * @param {string} [params.caption] - The caption for the image (optional)
 * @param {string} [params.uploadedBy="SYSTEM"] - The user who made the change
 * @returns {Object} An object representing the created FAQ step image, including its ID, step ID, image URL, and caption.
 * Pseudocode:
 * WAIT for database connection pool to be ready
 * SPECIFY input parameters for the SQL query using the provided FAQ step image details
 * EXECUTE the SQL query to insert the new FAQ step image into the database
 * LOG the action in the audit table with old and new values
 * RETURN an object representing the created FAQ step image, including its ID, step ID, image URL, and caption.
 */
export async function createFAQStepImage({
  stepId,
  imageUrl = null,
  file = null,
  caption = null,
  uploadedBy = "SYSTEM"
}) {
  const pool = await getDatabase();

  const result = await pool.request()
    .input("stepId", sql.Int, stepId)
    .input("imageUrl", sql.NVarChar(sql.MAX), imageUrl)
    .input("imageData", sql.VarBinary(sql.MAX), file?.buffer || null)
    .input("imageFileName", sql.NVarChar(255), file?.originalname || null)
    .input("imageMimeType", sql.NVarChar(100), file?.mimetype || null)
    .input("caption", sql.NVarChar(300), caption)
    .input("uploadedBy", sql.NVarChar(100), uploadedBy)
    .query(FAQQueries.createFAQStepImage);

  const created = result.recordset[0];

  await insertAudit({
    tableName: "FAQ_Step_Images",
    recordId: created.Id,
    fieldName: "IMAGE",
    oldValue: null,
    newValue: created.IMAGE_URL || created.IMAGE_FILE_NAME,
    actionType: "INSERT",
    changedBy: uploadedBy
  });

  return {
    id: created.Id,
    stepId: created.STEP_ID,
    imageUrl: created.IMAGE_URL,
    caption: created.CAPTION
  };
}
/**
 * @async @function updateFAQStepImage() updates an existing image for a specific FAQ step in the database and logs the action in the audit table.
 * @param {Object} params - The parameters for updating the FAQ step image
 * @param {number} params.id - The ID of the FAQ step image to update
 * @param {string} [params.imageUrl] - The updated URL of the image (optional)
 * @param {Buffer} [params.file] - The updated image file data (optional)
 * @param {string} [params.caption] - The updated caption for the image (optional)
 * @param {string} [params.changedBy="SYSTEM"] - The user who made the change
 * @returns {Object} An object indicating that the update was successful
 * Pseudocode:
 * WAIT for database connection pool to be ready
 * QUERY the database to check if the FAQ step image exists
 * IF the FAQ step image does not exist, THROW an error
 * SPECIFY input parameters for the SQL query using the provided FAQ step image details
 * EXECUTE the SQL query to update the existing FAQ step image
 * LOG the action in the audit table with old and new values
 * RETURN an object indicating that the update was successful
 */
export async function updateFAQStepImage({
  id,
  imageUrl = null,
  file = null,
  caption = null,
  changedBy = "SYSTEM"
}) {
  const pool = await getDatabase();

  const existingResult = await pool.request()
    .input("id", sql.Int, id)
    .query(FAQQueries.stepImageExistingResult);

  const existing = existingResult.recordset[0];

  if (!existing) {
    throw new Error("Image not found.");
  }

  await pool.request()
    .input("id", sql.Int, id)
    .input("imageUrl", sql.NVarChar(sql.MAX), imageUrl)
    .input("imageData", sql.VarBinary(sql.MAX), file?.buffer || existing.IMAGE_DATA)
    .input("imageFileName", sql.NVarChar(255), file?.originalname || existing.IMAGE_FILE_NAME)
    .input("imageMimeType", sql.NVarChar(100), file?.mimetype || existing.IMAGE_MIME_TYPE)
    .input("caption", sql.NVarChar(300), caption)
    .query(FAQQueries.updateFAQStepImage);

  await insertAudit({
    tableName: "FAQ_Step_Images",
    recordId: id,
    fieldName: "IMAGE",
    oldValue: existing.IMAGE_URL || existing.IMAGE_FILE_NAME,
    newValue: imageUrl || file?.originalname || existing.IMAGE_FILE_NAME,
    actionType: "UPDATE",
    changedBy
  });

  return { updated: true };
}
/**
 * @async @function deleteFAQStepImage() deletes an existing image for a specific FAQ step in the database and logs the action in the audit table.
 * @param {number} id - The ID of the FAQ step image to delete
 * @param {string} [changedBy="SYSTEM"] - The user who made the change
 * @returns {number} The number of rows affected by the delete operation
 * Pseudocode:
 * WAIT for database connection pool to be ready
 * QUERY the database to check if the FAQ step image exists
 * IF the FAQ step image does not exist, RETURN 0
 * EXECUTE the SQL query to delete the existing FAQ step image
 * LOG the action in the audit table with old and new values
 * RETURN the number of rows affected by the delete operation
 */
export async function deleteFAQStepImage(id, changedBy = "SYSTEM") {
  const pool = await getDatabase();

  const existingResult = await pool.request()
    .input("id", sql.Int, id)
    .query(FAQQueries.stepImageExistingResult);

  const existing = existingResult.recordset[0];

  if (!existing) {
    return 0;
  }

  const result = await pool.request()
    .input("id", sql.Int, id)
    .query(FAQQueries.deleteFAQStepImage);

  await insertAudit({
    tableName: "FAQ_Step_Images",
    recordId: id,
    fieldName: "IMAGE",
    oldValue: existing.IMAGE_URL || existing.IMAGE_FILE_NAME,
    newValue: null,
    actionType: "DELETE",
    changedBy
  });

  return result.rowsAffected[0];
}
/**
 * @async @function getFAQStepImage() retrieves the image data and MIME type for a specific FAQ step image from the database.
 * @param {number} id - The ID of the FAQ step image to retrieve
 * @returns {Object} An object containing the image data and MIME type
 * Pseudocode:
 * WAIT for database connection pool to be ready
 * EXECUTE the SQL query to retrieve the image data and MIME type for the specified FAQ step image
 * RETURN the retrieved image data and MIME type
 */
export async function getFAQStepImage(id) {
  const pool = await getDatabase();

  const result = await pool.request()
    .input("id", sql.Int, id)
    .query(FAQQueries.getFAQStepImage);

  return result.recordset[0];
}