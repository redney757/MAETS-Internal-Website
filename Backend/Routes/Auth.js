//.....................................IMPORTS..............................................//
import express from "express" // import the express module for creating the router and handling HTTP requests
import dotenv from "dotenv"; //import the dotenv module for loading environment variables from a .env file
import session from "express-session"; //import the express-session module for managing user sessions

import { getLDAPUserDetails } from "../API/login.js"; //SEE Backend/API/login.js in the README.md for details on this file
import { getADFSClient, generateAuthState, generateCodeChallenge} from "../Auth/adfs.js"; //SEE Backend/Auth/adfs.js in the README.md for details on this file
import * as oidc from "openid-client"; //import the openid-client module for handling OpenID Connect (OIDC) authentication
import { syncAuthenticatedUser, getUsersFromLDAP} from "../Database/Queries/LDAP.js"; //SEE Backend/Database/Queries/LDAP.js in the README.md for details on this file





// Load environment variables from a .env file
dotenv.config();
// create an instance of the express router to define routes for authentication
const router = express.Router();
//export the router to be used in other parts of the application
export default router;


//.....................................ROUTES..............................................//
/**
 * @route GET /auth/login
 * @description Initiates the ADFS login process by redirecting the user to the ADFS authorization endpoint.
 * @returns {void} Redirects the user to the ADFS authorization URL.
 * Pseudocode:
 *  IF user is already authenticated, REDIRECT to frontend URL
 *  GENERATE a new authentication state, nonce, and code verifier
 *  STORE the generated values in the session
 *  BUILD the ADFS authorization URL with required parameters
 *  REDIRECT the user to the ADFS authorization URL
 */
router.route("/login").get(async (req, res, next) => {
  try {
    const config = await getADFSClient();

    if (req.session.user) {
      return res.redirect(process.env.FRONTEND_URL);
    }

    const { state, nonce, codeVerifier } = generateAuthState();
    const codeChallenge = await generateCodeChallenge(codeVerifier);

    req.session.oidcState = state;
    req.session.oidcNonce = nonce;
    req.session.codeVerifier = codeVerifier;
    req.session.authInProgress = true;

    const parameters = {
      redirect_uri: process.env.ADFS_REDIRECT_URI,
      scope: "openid profile email",
      code_challenge: codeChallenge,
      code_challenge_method: "S256",
      state,
      nonce
    };

    const authorizationUrl = oidc.buildAuthorizationUrl(config, parameters);

    return res.redirect(authorizationUrl.href);
  } catch (err) {
    next(err);
  }
});
/**
 * @route GET /auth/callback
 * @description Handles the ADFS callback after user authentication, retrieves user information, and synchronizes it with the database.
 * @returns {void} Redirects the user to the frontend URL after successful authentication and synchronization.
 * Pseudocode:
 *  IF user is already authenticated, REDIRECT to frontend URL
 *  IF authentication is not in progress, REDIRECT to frontend URL
 *  RETRIEVE expected state, nonce, and code verifier from session
 *  VALIDATE that expected values are present
 *  BUILD the current URL for the callback
 *  EXCHANGE authorization code for tokens using the ADFS client
 *  DELETE session values related to OIDC authentication
 *  STORE the ID token in the session
 *  EXTRACT claims from the ID token
 *  RETRIEVE username from claims (upn, unique_name, or email)
 *  CLEANUP username by removing domain or suffix if present
 *  RETRIEVE user details from LDAP
 *  CREATE a user object with relevant details
 *  LOG the final user being synchronized
 *  SYNCHRONIZE the authenticated user with the database
 *  STORE the user object in the session
 *  REDIRECT to frontend URL after successful authentication and synchronization
 */
router.route("/callback").get(async (req, res, next) => {
  try {
    if (req.session.user) {
      return res.redirect(process.env.FRONTEND_URL);
    }

    if (!req.session.authInProgress) {
      return res.redirect(process.env.FRONTEND_URL);
    }

    const config = await getADFSClient();

    const expectedState = req.session.oidcState;
    const expectedNonce = req.session.oidcNonce;
    const codeVerifier = req.session.codeVerifier;

    if (!expectedState || !expectedNonce || !codeVerifier) {
      throw new Error("OIDC session values missing");
    }

    const currentUrl = new URL(
      `${req.protocol}://${req.get("host")}${req.originalUrl}`
    );

    const tokenSet = await oidc.authorizationCodeGrant(config, currentUrl, {
      pkceCodeVerifier: codeVerifier,
      expectedState,
      expectedNonce,
      idTokenExpected: true
    });

    delete req.session.oidcState;
    delete req.session.oidcNonce;
    delete req.session.codeVerifier;
    delete req.session.authInProgress;

    req.session.idToken = tokenSet.id_token;

    const claims = tokenSet.claims();
    console.log("ADFS claims:", claims);

    let username =
      claims.upn ||
      claims.unique_name ||
      claims.email;

    if (!username) {
      throw new Error("No username claim returned by ADFS");
    }

    if (username.includes("\\")) {
      username = username.split("\\").pop();
    }

    if (username.includes("@")) {
      username = username.split("@")[0];
    }

    const ldapUser = await getLDAPUserDetails(username);

    const user = {
      username: ldapUser.username,
      displayName: ldapUser.displayName,
      email: ldapUser.email,
      groups: ldapUser.groups,
      dn: ldapUser.dn,
      givenName: ldapUser.givenName,
      sn: ldapUser.sn,
      employeeID: ldapUser.employeeID,
      department: ldapUser.department,
      manager: ldapUser.manager,
      title: ldapUser.title
    };

    console.log("Final user being synced:", {
      username: user.username,
      displayName: user.displayName,
      email: user.email,
      userRoles: user.groups
    });

    await syncAuthenticatedUser({
      username: user.username,
      displayName: user.displayName,
      email: user.email,
      userRoles: user.groups,
      distinguishedName: user.dn,
      givenName: user.givenName,
      surname: user.sn,
      employeeID: user.employeeID,
      department: user.department,
      managerDN: user.manager,
      title: user.title,
      changedBy: user.username
    });

    req.session.user = user;

    return res.redirect(process.env.FRONTEND_URL);
  } catch (err) {
    delete req.session.oidcState;
    delete req.session.oidcNonce;
    delete req.session.codeVerifier;
    delete req.session.authInProgress;
    next(err);
  }
});

