// Import the openid-client library for handling OpenID Connect (OIDC) authentication and dotenv for loading environment variables.
import * as client from "openid-client";
// Import the dotenv library to load environment variables from a .env file.
import dotenv from "dotenv";
/*
* Load environment variables from a .env file.
*/
dotenv.config();
/*
* Initialize a variable to hold the ADFS client configuration.
*/
let config;

/**
 * @function initADFS() Initializes the ADFS client configuration from the environment variables and export it for use in other modules
 * @returns {Promise<Object>} - A promise that resolves to the initialized ADFS client configuration.
 * Pseudocode:
 *  IF config is already initialized, RETURN it
 *  INITIALIZE the ADFS client configuration using the environment variables
 *  RETURN the initialized ADFS client configuration
 */
export async function initADFS() {
  if (config) return config;
  config = await client.discovery(
    new URL(process.env.ADFS_ISSUER),
    process.env.ADFS_CLIENT_ID,
    process.env.ADFS_CLIENT_SECRET
  );
  return config;
}
/**
 * @function getADFSClient() retrieves the ADFS client configuration, initializing it if necessary, and export it for use in other modules
 * @returns {Promise<Object>} - A promise that resolves to the ADFS client configuration.
 * Pseudocode:
 *  IF config is not initialized, CALL initADFS to initialize it
 *  RETURN the ADFS client configuration
 */
export async function getADFSClient() {
  if (!config) {
    await initADFS();
  }
  return config;
}
/**
 * @function generateAuthState() generates a new authentication state, nonce, and code verifier for OpenID Connect (OIDC) authentication and export it for use in other modules
 * @returns {Object} - An object containing the generated state, nonce, and code verifier.
 * Pseudocode:
 *  GENERATE a random state using the openid-client library
 *  GENERATE a random nonce using the openid-client library
 *  GENERATE a random PKCE code verifier using the openid-client library
 *  RETURN an object containing the generated state, nonce, and code verifier
 */
export function generateAuthState() {
  return {
    state: client.randomState(),
    nonce: client.randomNonce(),
    codeVerifier: client.randomPKCECodeVerifier()
  };
}
/**
 * @function generateCodeChallenge() generates a PKCE code challenge for a given code verifier using the openid-client library and export it for use in other modules
 * @param {string} codeVerifier - The code verifier for which to generate the PKCE code challenge.
 * @returns {Promise<string>} - A promise that resolves to the PKCE code challenge.
 * Pseudocode:
 *  CALCULATE the PKCE code challenge for the given code verifier using the openid-client library
 *  RETURN the PKCE code challenge
 */
export async function generateCodeChallenge(codeVerifier) {
  return client.calculatePKCECodeChallenge(codeVerifier);
}