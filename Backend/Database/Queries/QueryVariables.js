



const DMSQueries = {
  getAllDMSFolders: `
    SELECT
      Id,
      FolderUuid,
      Name,
      ParentId,
      LogicalPath,
      PhysicalPath,
      CreatedAt,
      UpdatedAt,
      CreatedBy,
      UpdatedBy
    FROM dbo.DMS_Folders
    WHERE IsDeleted = 0
    ORDER BY LogicalPath ASC;
  `,
  getDMSFolderById: `
      SELECT TOP 1
        Id,
        FolderUuid,
        Name,
        ParentId,
        LogicalPath,
        PhysicalPath,
        CreatedAt,
        UpdatedAt,
        CreatedBy,
        UpdatedBy
      FROM dbo.DMS_Folders
      WHERE Id = @id
        AND IsDeleted = 0;
    `,
    createDMSFolder: `
      INSERT INTO dbo.DMS_Folders (
        Name,
        ParentId,
        LogicalPath,
        PhysicalPath,
        CreatedBy
      )
      OUTPUT
        INSERTED.Id,
        INSERTED.FolderUuid,
        INSERTED.Name,
        INSERTED.ParentId,
        INSERTED.LogicalPath,
        INSERTED.PhysicalPath,
        INSERTED.CreatedAt,
        INSERTED.UpdatedAt,
        INSERTED.CreatedBy,
        INSERTED.UpdatedBy
      VALUES (
        @name,
        @parentId,
        @logicalPath,
        @physicalPath,
        @createdBy
      );
    `,
    folderResult: `
      SELECT TOP 1
        Id,
        LogicalPath,
        PhysicalPath
      FROM dbo.DMS_Folders
      WHERE Id = @folderId
        AND IsDeleted = 0;
    `,
    createDMSDocumentRecord: `
      INSERT INTO dbo.DMS_Documents (
        FolderId,
        OriginalName,
        StoredName,
        StoredPath,
        FolderPath,
        MimeType,
        Extension,
        SizeBytes,
        Author,
        CreatedBy
      )
      OUTPUT
        INSERTED.Id,
        INSERTED.DocumentUuid,
        INSERTED.FolderId,
        INSERTED.OriginalName,
        INSERTED.StoredName,
        INSERTED.StoredPath,
        INSERTED.FolderPath,
        INSERTED.MimeType,
        INSERTED.Extension,
        INSERTED.SizeBytes,
        INSERTED.Author,
        INSERTED.Status,
        INSERTED.VersionNumber,
        INSERTED.CreatedAt,
        INSERTED.UpdatedAt,
        INSERTED.CreatedBy
      VALUES (
        @folderId,
        @originalName,
        @storedName,
        @storedPath,
        @folderPath,
        @mimeType,
        @extension,
        @sizeBytes,
        @author,
        @createdBy
      );
    `,
    getDMSDocumentsByFolder: `
      SELECT
        Id,
        DocumentUuid,
        FolderId,
        OriginalName,
        StoredName,
        StoredPath,
        FolderPath,
        MimeType,
        Extension,
        SizeBytes,
        Author,
        Status,
        VersionNumber,
        CreatedAt,
        UpdatedAt,
        CreatedBy,
        UpdatedBy
      FROM dbo.DMS_Documents
      WHERE IsDeleted = 0
        AND FolderId = @folderId
      ORDER BY OriginalName ASC;
    `
};

const FAQQueries = {
  insertAudit: `
  INSERT INTO dbo.Application_Audit
      (
        AUDIT_TYPE,
        TABLE_NAME,
        RECORD_ID,
        FIELD_NAME,
        OLD_VALUE,
        NEW_VALUE,
        ACTION_TYPE,
        CHANGED_BY
      )
      VALUES
      (
        @auditType,
        @tableName,
        @recordId,
        @fieldName,
        @oldValue,
        @newValue,
        @actionType,
        @changedBy
      )
    `,
    categoriesResult: `
    SELECT Id, NAME, DESCRIPTION, SORT_ORDER
    FROM dbo.FAQ_Categories
    ORDER BY SORT_ORDER ASC, Id ASC
  `,
  questionResult: `
    SELECT Id, CATEGORY_ID, QUESTION, ANSWER, SORT_ORDER
    FROM dbo.FAQ_Questions
    ORDER BY SORT_ORDER ASC, Id ASC
  `,
  stepsResult: `
    SELECT Id, FAQ_ID, STEP_NUMBER, STEP_TITLE, STEP_BODY
    FROM dbo.FAQ_Steps
    ORDER BY STEP_NUMBER ASC
  `,
  imagesResult: `
    SELECT Id, STEP_ID, IMAGE_URL, IMAGE_FILE_NAME, IMAGE_MIME_TYPE, CAPTION, SORT_ORDER
    FROM dbo.FAQ_Step_Images
    ORDER BY SORT_ORDER ASC, Id ASC
  `,
  createFAQCategory: `
      INSERT INTO dbo.FAQ_Categories
      (
        NAME,
        DESCRIPTION
      )
      OUTPUT INSERTED.*
      VALUES
      (
        @name,
        @description
      )
    `,
    categoriesExistingResult: `
    SELECT TOP 1 * 
    FROM dbo.FAQ_Categories 
    WHERE Id = @id
    `,
    updateFAQCategory: `
      UPDATE dbo.FAQ_Categories
      SET
        NAME = @name,
        DESCRIPTION = @description,
        SORT_ORDER = @sortOrder
      WHERE Id = @id
    `,
    deleteFAQCategory: `
    DELETE FROM dbo.FAQ_Categories
     WHERE Id = @id
     `,
     createFAQ: `
      INSERT INTO dbo.FAQ_Questions
      (
        CATEGORY_ID,
        QUESTION,
        ANSWER,
        CREATED_BY
      )
      OUTPUT INSERTED.*
      VALUES
      (
        @categoryId,
        @question,
        @answer,
        @createdBy
      )
    `,
    questionsExistingResult: `
    SELECT TOP 1 * 
    FROM dbo.FAQ_Questions 
    WHERE Id = @id
    `,
    updateFAQ: `
      UPDATE dbo.FAQ_Questions
      SET
        QUESTION = @question,
        ANSWER = @answer,
        CATEGORY_ID = @categoryId,
        UPDATED_AT = SYSDATETIME(),
        UPDATED_BY = @changedBy
      WHERE Id = @id
    `,
    deleteFAQQuestion: `
    DELETE FROM dbo.FAQ_Questions 
    WHERE Id = @id
    `,
    createFAQstep: `
      INSERT INTO dbo.FAQ_Steps
      (
        FAQ_ID,
        STEP_NUMBER,
        STEP_TITLE,
        STEP_BODY
      )
      OUTPUT INSERTED.*
      VALUES
      (
        @faqId,
        @stepNumber,
        @stepTitle,
        @stepBody
      )
    `,
    stepExistingResult: `
    SELECT TOP 1 * 
    FROM dbo.FAQ_Steps 
    WHERE Id = @id
    `,
    updateFAQStep: `
      UPDATE dbo.FAQ_Steps
      SET
        STEP_NUMBER = @stepNumber,
        STEP_TITLE = @stepTitle,
        STEP_BODY = @stepBody
      WHERE Id = @id
    `,
    deleteFAQStep: `
    DELETE FROM dbo.FAQ_Steps 
    WHERE Id = @id
    `,
    createFAQStepImage: `
      INSERT INTO dbo.FAQ_Step_Images
      (
        STEP_ID,
        IMAGE_URL,
        IMAGE_DATA,
        IMAGE_FILE_NAME,
        IMAGE_MIME_TYPE,
        CAPTION,
        UPLOADED_BY
      )
      OUTPUT INSERTED.*
      VALUES
      (
        @stepId,
        @imageUrl,
        @imageData,
        @imageFileName,
        @imageMimeType,
        @caption,
        @uploadedBy
      )
    `,
    stepImageExistingResult: `
    SELECT TOP 1 * 
    FROM dbo.FAQ_Step_Images 
    WHERE Id = @id
    `,
    updateFAQStepImage: `
      UPDATE dbo.FAQ_Step_Images
      SET
        IMAGE_URL = @imageUrl,
        IMAGE_DATA = @imageData,
        IMAGE_FILE_NAME = @imageFileName,
        IMAGE_MIME_TYPE = @imageMimeType,
        CAPTION = @caption
      WHERE Id = @id
    `,
    deleteFAQStepImage: `
    DELETE FROM dbo.FAQ_Step_Images 
    WHERE Id = @id
    `,
    getFAQStepImage: `
      SELECT TOP 1 IMAGE_DATA, IMAGE_MIME_TYPE
      FROM dbo.FAQ_Step_Images
      WHERE Id = @id
    `

};


export { DMSQueries, FAQQueries };
