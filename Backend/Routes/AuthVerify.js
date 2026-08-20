//.....................................IMPORTS..............................................//
import express from "express" // import the express module for creating the router and handling HTTP requests
import session from "express-session"; //import the express-session module for managing user sessions


// create an instance of the express router to define routes for authentication
const router = express.Router();
//export the router to be used in other parts of the application NOTE: WHEN Importing you can use any name you want, but the default export is what will be imported when you don't use curly braces. For example, if you import this file as `import authRouter from './Auth.js'`, `authRouter` will refer to the default export, which is the router instance defined in this file. As long as the name of the variable you use to import the router matches the name you use when defining the routes in your main application file (e.g., `app.use('/auth', authRouter)`), it will work correctly. The name of the variable used for importing is independent of the name of the exported router instance.
export default router;
//.....................................ROUTES..............................................//
/**
 * @route GET /auth
 * @description Retrieves the authenticated user's information from the session.
 * @returns {Object} - The authenticated user's information if available, otherwise a 401 Unauthorized response.
 * Pseudocode:
 *  IF user is not authenticated, RETURN a 401 Unauthorized response with a message
 *  ELSE RETURN the authenticated user's information from the session
 */
router.route("/").get( (req, res) => {
  if (!req.session.user) {
    return res.status(401).json({ message: "Not authenticated" });
  }

  res.json(req.session.user);
});