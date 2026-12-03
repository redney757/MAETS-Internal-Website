# React + Vite

This template provides a minimal setup to get React working in Vite with HMR and some ESLint rules.

Currently, two official plugins are available:

- [@vitejs/plugin-react](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react) uses [Babel](https://babeljs.io/) (or [oxc](https://oxc.rs) when used in [rolldown-vite](https://vite.dev/guide/rolldown)) for Fast Refresh
- [@vitejs/plugin-react-swc](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react-swc) uses [SWC](https://swc.rs/) for Fast Refresh

## React Compiler

The React Compiler is not enabled on this template because of its impact on dev & build performances. To add it, see [this documentation](https://react.dev/learn/react-compiler/installation).

## Expanding the ESLint configuration

If you are developing a production application, we recommend using TypeScript with type-aware lint rules enabled. Check out the [TS template](https://github.com/vitejs/vite/tree/main/packages/create-vite/template-react-ts) for information on how to integrate TypeScript and [`typescript-eslint`](https://typescript-eslint.io) in your project.

SEE: GITIGNORE for files that should not be tracked by git.

SEE: package.json for dependencies and scripts that can be run from the command line.

Ensure all variables in the .env file are set correctly for your environment. The .env file is not tracked by git and will need to be created manually.

Ensure that you run:
    npm install, to install all dependencies.
    npm run dev, to start the development server.
    npm run server, to start the backend server.

before running any scripts.



## ............................................Defenitions...........................................##

NOTE: The following defenitions are provided to help you understand the purpose of certain files and components within the project. These defenitions are not exhaustive and may be subject to change as the project evolves.

- JSX - JavaScript XML, a syntax extension for JavaScript that allows you to write HTML-like code within your JavaScript code, making it easier to create and manage user interfaces in React applications
- Vite - A build tool that aims to provide a faster and leaner development experience for modern web projects, leveraging native ES modules and providing features like hot module replacement (HMR) for a smoother development workflow.
- React - A popular JavaScript library for building user interfaces, particularly single-page applications, by creating reusable components and managing the state of the application efficiently.
- DOM - Document Object Model, a programming interface for web documents that represents the structure of a document as a tree of objects, allowing developers to manipulate and interact with the content and structure of web pages dynamically.
- BLOB - Binary Large Object, a data type that can store large amounts of binary data, such as images, audio, or video files, in databases or file systems.
- RSA Token (Rivest-Shamir-Adleman Token) - A hardware or software-based security device that generates a one-time password (OTP) or token for user authentication, providing an additional layer of security for accessing systems or applications.
- PBX (Private Branch Exchange) - A private telephone network used within an organization that allows internal communication between users and provides access to external phone lines, often with features like call routing, voicemail, and conference calling.
- CRUD - Create, Read, Update, Delete, a set of basic operations for managing data in databases or applications, representing the fundamental actions that can be performed on data entities.
- LDAP (Lightweight Directory Access Protocol) - A protocol used for accessing and managing directory services, allowing applications to query and modify information stored in a directory, such as user accounts, groups, and organizational structures.
- CA (Certificate Authority) - An entity that issues digital certificates, which are used to verify the identity of individuals, organizations, or devices in secure communications, ensuring trust and authenticity in online transactions and interactions.
- pagination - A technique used in web applications to divide large sets of data into smaller, manageable chunks or pages, allowing users to navigate through the data more easily and improving performance by loading only a subset of the data at a time.
- state - In the context of React, state refers to an object that holds data or information about a component's current condition or status, allowing components to manage and respond to changes in their data over time, triggering re-rendering when the state is updated.
- nonce - A random value used in cryptographic operations to ensure uniqueness and prevent replay attacks, often used in authentication protocols to verify the integrity and authenticity of requests or messages.
- rate limiting - A technique used to control the rate at which requests are made to a server or API, preventing abuse or overloading of resources by limiting the number of requests that can be made within a specified time period.
- PKCE (Proof Key for Code Exchange) - An extension to the OAuth 2.0 authorization framework that enhances security for public clients, such as mobile or single-page applications, by requiring the use of a code verifier and code challenge during the authorization process to prevent interception of authorization codes.
- OpenID Connect (OIDC) - An authentication layer built on top of the OAuth 2.0 protocol that allows clients to verify the identity of users and obtain basic profile information, enabling secure and standardized user authentication across different applications and services.
- Promise - An object in JavaScript that represents the eventual completion (or failure) of an asynchronous operation and its resulting value, allowing developers to handle asynchronous code more effectively using methods like `.then()`, `.catch()`, and `async/await`.
- Asynchronous (async) - A programming paradigm that allows tasks to be executed independently of the main program flow, enabling non-blocking operations and improving performance by allowing multiple tasks to run concurrently without waiting for each other to complete.
- MIME - Multipurpose Internet Mail Extensions, a standard that defines the format of files and data transmitted over the internet, allowing different types of content (such as text, images, audio, and video) to be identified and handled appropriately by web browsers and email clients.
- express-session - A middleware for the Express.js framework that provides session management capabilities, allowing developers to store and manage user session data on the server side, enabling features like user authentication and personalized experiences in web applications.
- middleware - In the context of web development, middleware refers to functions or components that sit between the request and response cycle of a web application, allowing developers to process requests, modify responses, or perform additional tasks before reaching the final route handler or sending the response back to the client.
- session - A session is a temporary and interactive information interchange between two or more communicating devices, or between a computer and user, typically lasting for the duration of a user's interaction with a web application, allowing the server to maintain state and track user activity across multiple requests.
- route - In web development, a route refers to a specific URL pattern or endpoint that is associated with a particular function or handler in a web application, allowing developers to define how the application should respond to different HTTP requests and navigate between different pages or resources.
- Recursion - A programming technique where a function calls itself (Directly or Indirectly) in order to solve a problem, often used for tasks that can be broken down into smaller, similar subproblems, such as traversing hierarchical data structures or implementing algorithms like sorting and searching.
- REGEX (Regular Expression) - A sequence of characters that defines a search pattern, used for pattern matching and manipulation of strings in programming languages, allowing developers to validate input, extract information, or perform complex text processing tasks.

## .................................................................SQL Server Settings..................................................##
NOTE: when possible it is recommended to structure your queries similar to JavaScript code, starting with a try catch block, and using a finally block to ensure that the connection is closed after the query is executed. This helps to prevent resource leaks and ensures that the database connection is properly managed. It is also recommended to use parameterized queries to prevent SQL injection attacks and improve security. Additionally, consider using transactions when performing multiple related operations to ensure data integrity and consistency. an example of a well-structured query is provided below:

```
try {
    // Execute your SQL query here
} catch (error) {
    // Handle any errors that occur during the query execution
} finally {
    // Ensure that the database connection is closed after the query is executed
}

or directly in SQL Server Management Studio (SSMS) using the following structure:

USE [YourDatabaseName];
GO
SET NOCOUNT ON/OFF;
SET XACT_ABORT ON/OFF;
BEGIN TRY
    BEGIN TRANSACTION;
    -- Execute your SQL query here
    COMMIT TRANSACTION;
END TRY
BEGIN CATCH
    -- Handle any errors that occur during the query execution
    IF @@TRANCOUNT > 0
        ROLLBACK TRANSACTION;
END CATCH

- SET NOCOUNT ON / OFF - A setting in SQL Server that controls whether the message indicating the number of rows affected by a T-SQL statement is returned. When SET NOCOUNT is ON, this message is suppressed, which can improve performance by reducing network traffic, especially in stored procedures that execute multiple statements.
- SET XACT_ABORT ON / OFF - A setting in SQL Server that controls the behavior of transactions when a runtime error occurs. When SET XACT_ABORT is ON, if a runtime error occurs during a transaction, the entire transaction is automatically rolled back, ensuring data integrity and preventing partial updates. When SET XACT_ABORT is OFF, the transaction may continue, allowing for error handling and potential recovery.

## ............................................Certificates...........................................##

### LDAP(S) Certificate
## MAETS-AD19-ROOT-CA.cer - //MainProjectFolder/Backend/certs/MAETS-AD19-ROOT-CA.cer
    - Root CA certificate for the MAETS-AD19 domain, used to establish trust and verify the authenticity of the domain's SSL/TLS certificates.
### Website SSL Certificate
## intweb.key - /etc/ssl/intweb/intweb.key
    - Private key for the intweb SSL certificate, used for encrypting and decrypting data transmitted between the web server and clients, ensuring secure communication.
## fullchain.pem - /etc/ssl/intweb/fullchain.pem
    - Full chain SSL certificate for the intweb domain, including the server certificate and any intermediate certificates, used to establish a secure connection between the web server and clients



## ............................................References...........................................##

## ...........................................Procedures...........................................##

### Importing Documents from OpenKM

**NOTE:** If you have previously imported documents into MAETS DMS and want to replace them, skip to the **SKIP HERE — Reimporting Documents** section.

To import documents from the OpenKM document management system into the web application, follow these steps:

1. **Ensure Required Access:**
   - Ensure that you have the necessary permissions to access OpenKM, the web application server, and the `INT_WEB_V2` database.

2. **Export Files from OpenKM:**
   - Log into https://openkm.maets.net:8080/OpenKM/ as an administrator.
   - Navigate to the **Administration** tab.
   - Select **Export** from the available options.
   - Leave the repository path as is and select the filesystem path where you wish to export the files.
   - Ensure **Metadata** is checked so the `.okm` metadata files are included.
   - Select **Export** to begin the process. This may take some time depending on the number of files.

3. **Transfer Exported Files to the Web Application Server:**
   - Once the export is complete, use WinSCP or another file transfer method to access the OpenKM server.
   - Transfer the exported folders, documents, and associated `.okm` metadata files to:

   ```text
   /home/admin/MAETS-DMS/imports/openkm-export
   ```

   - Preserve the exported folder structure and metadata filenames.

4. **Run the Import Script:**
   - Open the web application server terminal.
   - Navigate to the main project directory:

   ```bash
   cd /home/admin/InternalWeb/MAETS-Internal-Website
   ```

   - Run the import script:

   ```bash
   node Backend/Scripts/importOpenKM.js
   ```

   - The script recursively imports folders and documents into `INT_WEB_V2`, preserving available OpenKM UUIDs and metadata.

5. **Generate MAETS Metadata:**
   - Run the metadata reconciliation script:

   ```bash
   node Backend/Scripts/reconcileDMSMetadata.js --apply
   ```

   - This generates missing `.maets` metadata files for documents and folders and archives available original `.okm` metadata files.

6. **Verify the Import:**
   - Run:

   ```bash
   node Backend/Scripts/reconcileDMSMetadata.js
   ```

   - Confirm the results show:

   ```text
   missingSidecars: 0
   failures: 0
   ```

   - Open MAETS DMS and verify that the imported files and folders are visible and accessible.

---

### ..............................SKIP HERE — Reimporting Documents..............................

If documents have previously been imported into MAETS DMS and you want to replace the entire imported repository with a fresh OpenKM export, follow these steps.

**WARNING:** This process removes all existing DMS documents and non-root folders, including documents uploaded through the web interface. It is intended for a complete replacement, not for updating individual documents.

1. **Database Cleanup:**
   - Stop DMS operations so no files or folders are being created, moved, or modified during the replacement.
   - Connect to the web application server's SQL Server database.
   - Ensure you are using `INT_WEB_V2`.
   - First identify the root folder:

   ```sql
   USE INT_WEB_V2;

   SELECT Id, Name, LogicalPath
   FROM dbo.DMS_Folders
   WHERE LogicalPath = '/';
   ```

   - Confirm that there is exactly one active root folder.
   - After confirming that no additional DMS tables have foreign-key dependencies requiring cleanup, execute:

   ```sql
   USE INT_WEB_V2;

   SET XACT_ABORT ON;
   BEGIN TRANSACTION;

   DECLARE @RootId INT;

   IF (
       SELECT COUNT(*)
       FROM dbo.DMS_Folders
       WHERE LogicalPath = '/' AND IsDeleted = 0
   ) <> 1
   BEGIN
       ROLLBACK TRANSACTION;
       THROW 50001, 'Expected exactly one active DMS root.', 1;
   END;

   SELECT @RootId = Id
   FROM dbo.DMS_Folders
   WHERE LogicalPath = '/' AND IsDeleted = 0;

   DELETE FROM dbo.DMS_Documents;

   DELETE FROM dbo.DMS_Folders
   WHERE Id <> @RootId;

   COMMIT TRANSACTION;
   ```

   - This clears all DMS document records and all folders except the active root folder. It also includes previously soft-deleted records.
   - Do not assume the root folder always has `Id = 1`.

2. **Remove Existing DMS Storage:**
   - Navigate to the DMS directory:

   ```bash
   cd /home/admin/MAETS-DMS
   ```

   - For a complete replacement, remove the contents of the following directories after confirming the paths are correct:

   ```text
   storage/documents/
   storage/metadata/
   storage/versions/
   provenance/openkm/
   ```

   - Keep the directories themselves.
   - `storage/documents` contains the physical DMS document files and folder structure.
   - `storage/metadata` contains native `.maets` metadata.
   - `storage/versions` contains retained document versions, where available.
   - `provenance/openkm` contains preserved original `.okm` metadata.

   **Do not clear these directories unless the database cleanup has completed successfully and you intend to discard the entire existing DMS repository.**

3. **Clear the Previous OpenKM Export:**
   - Navigate to:

   ```bash
   cd /home/admin/MAETS-DMS/imports/openkm-export
   ```

   - Remove the previous exported files and folders, including hidden entries, while keeping the `openkm-export` directory itself.
   - This directory is only the import source; clearing it does not remove database records or files already imported into DMS.

4. **Export Files from OpenKM:**
   - Log into https://openkm.maets.net:8080/OpenKM/ as an administrator.
   - Navigate to the **Administration** tab.
   - Select **Export**.
   - Leave the repository path as is and choose the desired filesystem export path.
   - Ensure **Metadata** is checked.
   - Select **Export** and allow the process to complete.

5. **Transfer Exported Files to the Web Application Server:**
   - Use WinSCP or another file transfer method to transfer the newly exported OpenKM files.
   - Place all exported documents, folders, and associated `.okm` files into:

   ```text
   /home/admin/MAETS-DMS/imports/openkm-export
   ```

   - Ensure the directory contains the exported top-level folders directly, without an unintended additional parent folder.

6. **Run the Import Script:**
   - Navigate to the main project directory:

   ```bash
   cd /home/admin/InternalWeb/MAETS-Internal-Website
   ```

   - Run:

   ```bash
   node Backend/Scripts/importOpenKM.js
   ```

   - The importer recursively recreates the folder hierarchy, imports documents, and populates the DMS database.

7. **Generate and Archive Metadata:**
   - Run:

   ```bash
   node Backend/Scripts/reconcileDMSMetadata.js --apply
   ```

   - This generates native `.maets` files for the imported documents and folders and preserves the original OpenKM `.okm` metadata files where available.
   - The DMS root folder is a special exception: it does not have an original `.okm` file and instead uses `__root__.maets`.

8. **Verify the Reimport:**
   - Run:

   ```bash
   node Backend/Scripts/reconcileDMSMetadata.js
   ```

   - Confirm:

   ```text
   missingSidecars: 0
   failures: 0
   ```

   - Verify the records in SQL Server:

   ```sql
   USE INT_WEB_V2;

   SELECT COUNT(*) AS ActiveFolders
   FROM dbo.DMS_Folders
   WHERE IsDeleted = 0;

   SELECT COUNT(*) AS ActiveDocuments
   FROM dbo.DMS_Documents
   WHERE IsDeleted = 0;
   ```

   - Open MAETS DMS and confirm that folders, files, previews, and downloads are functioning correctly.

**Metadata Note:** Every active DMS document and folder requires a native `.maets` file. Original `.okm` files are preserved for imported OpenKM content when available. The root folder has no original `.okm`, which is expected.
