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

## ............................................JS Descriptions...........................................##

### Backend Server Setup
## App.js - //MainProjectFolder/Backend/App.js
    - file contains the main Express application setup, including middleware configuration, route definitions, and server initialization for handling incoming requests and serving responses.
## server.js - //MainProjectFolder/Backend/server.js
    - file contains the server configuration and initialization code, setting up the Express server to listen for incoming requests and handle routing for the web application API requests.

### Backend Routes
## Auth.js - //MainProjectFolder/Backend/Routes/Auth.js
    - file contains route defenitions and handlers including but not limited to user authentication, login, and logout functionality, ensuring secure access to the web application.
## Landing.js - //MainProjectFolder/Backend/Routes/Landing.js
    - file contains route defenitions and handlers for the landing page functionality, serving as the initial page that users are presented with upon accessing the web application.
## DMS.js - //MainProjectFolder/Backend/Routes/DMS.js
    - file contains route defenitions and handlers for document management system (DMS) functionality, allowing users to upload, organize, and access documents within the web application.
## FAQ.js - //MainProjectFolder/Backend/Routes/FAQ.js
    - file contains route defenitions and handlers for frequently asked questions (FAQ) functionality, providing users with a resource to find answers to common inquiries or issues related and non-related to the web application.
## Logout.js - //MainProjectFolder/Backend/Routes/Logout.js
    - file contains route defenitions and handlers for user logout functionality, allowing users to securely log out of the web application and terminate their session.
## Messages.js - //MainProjectFolder/Backend/Routes/Messages.js
    - file contains route defenitions and handlers for messaging functionality, enabling users to send, receive, and manage messages within the web application.
## PBX.js - //MainProjectFolder/Backend/Routes/PBX.js
    - file contains route defenitions and handlers for PBX (Private Branch Exchange) functionality, allowing users to view their colleagues' phone numbers and extensions, facilitating internal communication within the organization.
## Settings.js - //MainProjectFolder/Backend/Routes/Settings.js
    - file contains route defenitions and handlers for application settings functionality, allowing administrative users to configure the web application according to preferences or requirements.
## WarehouseOperations.js - //MainProjectFolder/Backend/Routes/WarehouseOperations.js
    - file contains route defenitions and handlers for warehouse operations functionality, allowing users to view and manage project materials, ensure accurate inventory, and facilitate efficient warehouse operations within the web application.
## WarehouseProjectMaterials.js - //MainProjectFolder/Backend/Routes/WarehouseProjectMaterials.js
    - file contains route defenitions and handlers for warehouse project materials functionality, allowing users to view and manage the materials associated with specific projects, ensuring accurate inventory tracking and facilitating efficient project management within the web application. 
    
    NOTE: this will soon replace WarehouseOperations.js as the main route for warehouse operations and project management.

### Backend Middleware & Authentication
## adfs.js - //MainProjectFolder/Backend/Auth/adfs.js
    - file contains middleware functions for handling ADFS (Active Directory Federation Services) authentication, allowing users to log in to the web application using their RSA token and providing a secure authentication mechanism.

## AuthVerify.js - //MainProjectFolder/Backend/AuthVerify.js
    - file contains middleware functions for verifying a users session, ensuring that only authenticated users can access certain routes or perform specific actions within the web application.

## ldapSync.js - //MainProjectFolder/Backend/API/ldapSync.js
    - file contains functions for synchronizing user data between the web application and the LDAP (Lightweight Directory Access Protocol) directory, ensuring that user information is up-to-date and consistent across both systems.
## login.js - //MainProjectFolder/Backend/API/login.js
    - file contains functions for handling user login functionality, including authentication and session management, allowing users to securely log in to the web application using their RSA token.

### Backend Database
## Client.js - //MainProjectfolder/Backend/Database/Client.js
    - file contains the database client configuration and connection setup, allowing the web application to interact with the database for data storage and retrieval using the standard CRUD Methods.

### Backend Utilities
## Crypto.js - //MainProjectFolder/Backend/Utils/Crypto.js
    - file contains functions for handling cryptographic operations, such as encryption and decryption, to ensure secure data transmission and storage within the web application.

### Backend WebSocket
## messagesSocket.js - //MainProjectFolder/Backend/Socket/messagesSocket.js
    - file contains functions for managing WebSocket connections related to messaging functionality, enabling real-time communication between users within the web application.

### Backend Scripts
## importOpenKM.js - //MainProjectFolder/Backend/Scripts/importOpenKM.js
    - file contains a script for importing documents from the OpenKM document management system into the web application, facilitating the migration of existing documents and resources. For more information on how to use this script, please refer to the "Procedures" section of the README.md file.
### Database Queries
## DMS.js - //MainProjectFolder/Backend/Database/Queries/DMS.js
    - file contains functions for interacting with the document management system (DMS) database, allowing the web application to perform CRUD operations on documents and related data.
## FAQ.js - //MainProjectFolder/Backend/Database/Queries/FAQ.js
    - file contains functions for interacting with the frequently asked questions (FAQ) database, allowing the web application to perform CRUD operations on FAQ entries and related data.
## LANDING_QUICKACCESS.js - //MainProjectFolder/Backend/Database/Queries/LANDING_QUICKACCESS.js
    - file contains functions for interacting with the landing page quick access database, allowing the web application to perform CRUD operations on quick access entries and related data.
## LandingAnnouncements.js - //MainProjectFolder/Backend/Database/Queries/LandingAnnouncements.js
    - file contains functions for interacting with the landing page announcements database, allowing the web application to perform CRUD operations on announcements and related data.
## LandingPayrollHolidays.js - //MainProjectFolder/Backend/Database/Queries/LandingPayrollHolidays.js
    - file contains functions for interacting with the landing page payroll and holidays database, allowing the web application to perform CRUD operations on payroll and holiday entries and related data.
## LDAP.js - //MainProjectFolder/Backend/Database/Queries/LDAP.js
    - file contains functions for interacting with the LDAP (Lightweight Directory Access Protocol) database, allowing the web application to perform CRUD operations on user and group entries and related data. Currently, only the "Read" functionality is implemented, allowing the web application to retrieve user and group information from the LDAP database.
## Messages.js - //MainProjectFolder/Backend/Database/Queries/Messages.js
    - file contains functions for interacting with the messaging database, allowing the web application to perform CRUD operations on messages and related data.
## ServiceStatus.js - //MainProjectFolder/Backend/Database/Queries/ServiceStatus.js
    - file contains functions for interacting with the service status database, allowing the web application to perform CRUD operations on service status entries and related data.
## WarehouseOperations.js - //MainProjectFolder/Backend/Database/Queries/WarehouseOperations.js
    - file contains functions for interacting with the warehouse operations database, allowing the web application to perform CRUD operations on warehouse project materials and related data.
## WarehouseProjectMaterials.js - //MainProjectFolder/Backend/Database/Queries/WarehouseProjectMaterials.js
    - file contains functions for interacting with the warehouse project materials database, allowing the web application to perform CRUD operations on warehouse project materials and related data. This file is expected to replace WarehouseOperations.js as the main database query file for warehouse operations and project management.
### Frontend API
## api.js - //MainProjectFolder/src/API/api.js
    - file contains functions for making API requests to the backend server, handling data retrieval and submission for various components within the web application.
## socket.js - //MainProjectFolder/src/API/socket.js
    - file contains functions for establishing and managing WebSocket connections, enabling real-time communication between the client and server for features like messaging and notifications.

### Frontend Assets
## icons.js  - //MainProjectFolder/src/assets/icons.js
    - file contains a collection of icon components from the fontawesome library, providing a useful visual represention of various actions, statuses, or features within the web application.






    
## ...........................................JSX Descriptions..............................##

NOTE: Each of the following compoenents  contain a matching .css file for styling purposes. The following descriptions are based on the current state of the components and may be subject to change as the project evolves. You may find these files in the //MainProjectFolder/src/Content/Design directory. 
## Account.jsx - //MainProjectFolder/src/Content/Account.jsx
    - component handles the display and while not currently implemented, management of user account information, allowing users to view and potentially update their personal details.
## App.jsx - //MainProjectFolder/src/Defaults/App.jsx
    - component serves as the main entry point for the web application, handling routing and navigation between different pages or components within the application.
## Context.jsx - //MainProjectFolder/src/Context/Context.jsx
    - component is a custom hook for accessing authentication-related data and functions or settings, enabling component continuity and state management related to user authentication or settings.
## Directory.jsx - //MainProjectFolder/src/Content/Directory.jsx
    - component handles the display of employee contact information, allowing users to search and view said information in a structured manner.
## DocumentManagement.jsx - //MainProjectFolder/src/Content/DocumentManagement.jsx
    - component handles the display and management of documents within the web application, allowing users to upload, organize, and access important files or resources in a centralized manner. This component was created as a possible solution to replace the current document management system OpenKM.
## FrequentlyAsked.jsx - //MainProjectFolder/src/Content/FrequentlyAsked.jsx
    - component handles the display of frequently asked questions, providing users with a resource to find answers to common inquiries or issues related and non-related to the web application.
## Landing.jsx - //MainProjectFolder/src/Content/Landing/Landing.jsx
    - component serves as the initial page that users are presented with upon accessing the web application. This component is comprised of multiple sub-components that collectively create a dashboard-like experience, providing users with an overview of key information and funcitonality within the application.
###### Landing sub-components:
    - AnnouncementsEventsPanel.jsx - component handles the display of announcements and events, providing users with up-to-date information on important updates, alerts, or upcoming events within the web application.
    - LandingData.js - component provides data for the Landing ResourceListPanel.jsx component, which displays a list of resources the users can access and will direct thm to the appropriate web page currently hosted on MAETSFAS02
    - ParollHolidaysPanel.jsx - component handles the display of payroll and holiday information, providing users with with the ability to add, edit, and view relevant details on payroll schedules, holidays.
    - QuickAccessModal.jsx - component handles the display of a modal window that allows users to add resources to the quick access panel.
    - QuickAccessPanel.jsx - component handles the display of resources added by the user, allowing users to quickly access and navigate to frequently used web pages or resources within the web application.
    - ResourceListPanel.jsx - component presents a list of resources imported from the LandingData.js component, allowing users to access and navigate to the appropriate web pages or resources hosted on MAETSFAS02.
    - ResourceImage.jsx - component handles the display of images of resources added by the user in the quick access panel, providing a visual representation of the resources and enhancing the user experience within the web application.
## LoggedOut.jsx - //MainProjectFolder/src/Content/LoggedOut.jsx
    - component handles the logged out state of the application, providing users with a clear indication that they have successfully logged out and redirecting them to the appropriate page.
## Login.jsx - //MainProjectFolder/src/Content/Login.jsx
    - component handles the redirection of users to ADFS for authentication, allowing users to login to the web application using their RSA token, providing a secure and streamlined authentication process.
## main.jsx - //MainProjectFolder/src/Defaults/main.jsx
    - component creates the root of the React application, initializing the rendering process and mounting the main App component to the DOM.
## MainLayout.jsx - //MainProjectFolder/src/Layout/MainLayout.jsx
    - component is used as the consistent layout for the application, providing a common structure and styling across different pages.
## MessagesBadge.jsx - //MainProjectFolder/src/Content/MessagesBadge.jsx
    - component handles the display of a badge or indicator for new messages, providing users with a visual cue that they have unread messages or notifications within the web application.
## Messaging.jsx - //MainProjectFolder/src/Content/Messaging.jsx
    - component handles the display and management of messaging functionality within the web application, allowing users to send, receive, and manage messages in a centralized manner.
## MessagesDesktopNotifications.jsx - //MainProjectFolder/src/Content/MessagesDesktopNotifications.jsx
    - component handles the display of desktop notifications for new messages, providing users with real-time alerts and updates on incoming messages even when they are not actively using the web application.
## NotificationPermissionNudge.jsx - //MainProjectFolder/src/Content/NotificationPermissionNudge.jsx
    - component handles the display of a nudge or prompt for users to enable notification permissions, encouraging them to allow desktop notifications for new messages and enhancing their overall experience within the web application. This feature currently only supports notifications for new messages from the Messaging.jsx component.
## Settings.jsx - //MainProjectFolder/src/Content/Settings.jsx
    - component handles the display and management of application settings allowing administrative users to configure the web application according to preferences or requirements. Also allowing users to customize their experience within the applicaiton.
## SitePresence.jsx - //MainProjectFolder/src/Content/SitePresence.jsx
    - component handles the display of site presence information, providing users with real-time updates on the availability and status of other users using the web application, helping them understand who is currently online or offline and facilitating collaboration and communication within the application.
## StatusPage.jsx - //MainProjectFolder/src/Content/StatusPage.jsx
    - component handles the display of the current status of multiple services from other servers, providing users with up-to-date information on the availability and performance of these services, helping them understand any potential issues or disruptions that may be affecting their application experience.
## WarehouseCycleCounts.jsx - //MainProjectFolder/src/Content/External/WarehouseCycleCounts.jsx
    - component handles the display and management of warehouse cycle counts, allowing users to perform regular inventory checks, track discrepancies, and maintain accurate stock levels within the web application.
## WarehouseOperations.jsx - //MainProjectFolder/src/Content/External/WarehouseOperations.jsx
    - component handles the display and management of warehouse project inventory, allowing users to view and manage project materials, ensure accurate inventory, and facilitate efficient warehouse operations within the web application. 
## WarehouseProjectDetail.jsx - //MainProjectFolder/src/Content/External/WarehouseProjectDetail.jsx
    - component handles the display and management of warehouse project details, allowing users to view and manage specific project information, track progress, and ensure accurate documentation within the web application.
## WarehouseProjectMaterials.jsx - //MainProjectFolder/src/Content/External/WarehouseProjectMaterials.jsx
    - component handles the display and management of warehouse project materials, allowing users to view and manage the materials associated with specific projects, ensuring accurate inventory tracking and facilitating efficient project management within the web application.



## ............................................References...........................................##

## ...........................................Procedures...........................................##

### Importing Documents from OpenKM
To import documents from the OpenKM document management system into the web application, follow these steps:
1. Ensure that you have the necessary access and permissions to the OpenKM system and the web application.
2. Export Files from OpenKM:
    - Log into https://openkm.maets.net:8080/OpenKM/ as an adminsitrator.
    - Navigate to the "Administration" tab.
    - Select "Export" from the available options.
    - Leave the repository path as is and select the file system path you wish to export the files to.
    - Ensure Metadata is checked and select "Export" to begin the export process. This may take some time depending on the number of files being exported.
3. Transfer Exported Files to the Web Application Server:
    - Once the export process is complete, use a file transfer method such as WinSCP to access the OpenKM server and transfer the exported files to the web application server.
    - Place both the folders and appropriate file metadata in the following directory: /home/admin/MAETS-DMS/imports/openkm-export
4. Run the Import Script:
    - Navigate to the //MainProjectFolder/Backend/Scripts directory in the web application server terminal.
    - Run the following command to execute the import script: `node importOpenKM.js`
If you already have files in the /home/admin/MAETS-DMS/imports/openkm-export directory, and have ran the script previously, follow these steps to re-import the files:
1. Database Cleanup:
    - Log into the web application servers database using a database management tool or command-line interface.
    - Ensure that you are using the correct database for the execution of the query below:
        - `Use INT_WEB_MASTER;`
        `DELETE FROM DMS_DOCUMENTS;`
        `DELETE FROM DMS_FOLDERS;`
        `WHERE FolderID <> 1;`
2. Backup Existing Files:
    - navigate to the /home/admin/MAETS-DMS/imports/openkm-export directory
    - mv storage/documents storage/documents-backup-$(date +%F)
3. Recreate the storage/documents directory:
    - mkdir storage/documents
4. Remove the /home/admin/MAETS-DMS/imports/openkm-export directory and recreate.
    - rm -rf /home/admin/MAETS-DMS/imports/openkm-export
    - mkdir /home/admin/MAETS-DMS/imports/openkm-export
3. Export Files from OpenKM:
    - Log into https://openkm.maets.net:8080/OpenKM/ as an adminsitrator.
    - Navigate to the "Administration" tab.
    - Select "Export" from the available options.
    - Leave the repository path as is and select the file system path you wish to export the files to.
    - Ensure Metadata is checked and select "Export" to begin the export process. This may take some time depending on the number of files being exported.
4. Transfer Exported Files to the Web Application Server:
    - Once the export process is complete, use a file transfer method such as WinSCP to access the OpenKM server and transfer the exported files to the web application server.
    - Place both the folders and appropriate file metadata in the following directory: /home/admin/MAETS-DMS/imports/openkm-export
5. Run the Import Script:
    - Navigate to the //MainProjectFolder/Backend/Scripts directory in the web application server terminal.
    - Run the following command to execute the import script: `node importOpenKM.js`




