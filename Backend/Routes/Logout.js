import express from "express"
import dotenv from "dotenv";
import session from "express-session";



dotenv.config();

const router = express.Router();
export default router;

router.route("").post( (req, res) => {
  const idToken = req.session.idToken;

  req.session.destroy(() => {
    res.clearCookie("sid");

    let logoutUrl =
      `${process.env.ADFS_ISSUER}/oauth2/logout` +
      `?post_logout_redirect_uri=${encodeURIComponent(process.env.ADFS_POST_LOGOUT_REDIRECT_URI)}`;

    if (idToken) {
      logoutUrl += `&id_token_hint=${encodeURIComponent(idToken)}`;
    }

    res.json({
      message: "Logged out",
      logoutUrl
    });
  });
});