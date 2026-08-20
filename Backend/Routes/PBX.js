import express from "express"
import dotenv from "dotenv";
import session from "express-session";
import axios from "axios";
import https from "https";


dotenv.config();

const router = express.Router();
export default router;



const clientId = process.env.CLIENT_ID;
const clientSecret = process.env.CLIENT_SECRET;

const httpsAgent = new https.Agent({
  rejectUnauthorized: false
});

let pbxTokenCache = null;
let pbxTokenExpiresAt = 0;

async function getToken() {
  if (pbxTokenCache && Date.now() < pbxTokenExpiresAt) {
    return pbxTokenCache;
  }

  const res = await axios.post(
    "https://pbx.maets.net:2443/admin/api/api/token",
    new URLSearchParams({
      grant_type: "client_credentials",
      client_id: clientId,
      client_secret: clientSecret
    }).toString(),
    {
      headers: {
        "Content-Type": "application/x-www-form-urlencoded"
      },
      httpsAgent
    }
  );

  console.log("TOKEN RESPONSE:", res.data);

  pbxTokenCache = res.data.access_token;
  pbxTokenExpiresAt = Date.now() + ((res.data.expires_in - 60) * 1000);

  return pbxTokenCache;
}

router.route("/users").get( async (req, res) => {
  try {
    const token = await getToken();

    const users = await axios.get(
      "https://pbx.maets.net:2443/admin/api/api/rest/userman/users",
      {
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: "application/json"
        },
        httpsAgent
      }
    );

    res.json(
      Array.isArray(users.data)
        ? users.data
        : Array.isArray(users.data?.data)
          ? users.data.data
          : []
    );
  } catch (err) {
    console.error("BACKEND ERROR STATUS:", err.response?.status);
    console.error("BACKEND ERROR DATA:", err.response?.data);
    console.error("BACKEND ERROR MESSAGE:", err.message);

    res.status(500).json({
      error: "Failed to fetch PBX users",
      status: err.response?.status || null,
      details: err.response?.data || err.message
    });
  }
});