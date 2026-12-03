import React, { useEffect, useState } from "react";
import "../Design/Login.css";
import Logo from "../assets/Logo.avif";
import { useNavigate, useLocation } from "react-router";
import api from "../API/api.js";
import { useAuth } from "../../Context/Context";

function Login() {
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [options, setOptions] = useState(null);
  const [provider, setProvider] = useState("");
  const { pathname } = useLocation();
  const adminLogin = pathname === "/login/admin";
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const navigate = useNavigate();
  const { setUser } = useAuth();

  useEffect(() => {
    let active = true;
    async function initialize() {
      try {
        const session = await api.get("/api/me");
        if (!active) return;
        setUser(session.data);
        navigate("/", { replace: true });
        return;
      } catch {
        // A missing session is expected on the login screen.
      }
      try {
        const result = await api.get(adminLogin ? "/auth/admin/options" : "/auth/options");
        if (!active) return;
        if (result.data.authenticated) {
          navigate("/", { replace: true });
          return;
        }
        // The normal login page never presents the administrator provider.
        // With only Local Administrator active, use its dedicated login URL.
        if (!adminLogin && result.data.adminOnly) {
          navigate("/login/admin", { replace: true });
          return;
        }
        setOptions(result.data);
        setProvider(result.data.preferred || "");
        setError(result.data.message || "");
      } catch {
        if (active) setError("Unable to load available sign-in methods.");
      } finally {
        if (active) setLoading(false);
      }
    }
    initialize();
    return () => { active = false; };
  }, [adminLogin, navigate, setUser]);

  async function signIn(event) {
    event.preventDefault();
    if (provider === "ADFS") {
      window.location.assign("/auth/login");
      return;
    }
    setBusy(true);
    setError("");
    try {
      await api.post("/auth/password", {
        username, password, csrf: options.csrfToken
      });
      setPassword("");
      window.location.assign("/");
    } catch (err) {
      const response = err.response?.data;
      setError(response?.error || "Sign-in failed. Please try again.");
      if (response?.csrfToken) setOptions(prev => ({ ...prev, csrfToken: response.csrfToken }));
      setPassword("");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div id="loginPageDiv">
      <div id="formWrapper" className="maetsLoginCard">
        <img id="MAETSLOGO" src={Logo} alt="MAETS logo" />
        <h1>{adminLogin ? "Local Administrator" : "Sign in"}</h1>
        <p className="maetsLoginSubtitle">MAETS Internal Website</p>
        {loading ? <p>Checking sign-in options...</p> : (
          <>
            {error && <p role="alert" className="maetsLoginError">{error}</p>}
            {provider ? (
              <form id="loginForm" onSubmit={signIn}>
                {provider !== "ADFS" && (
                  <>
                    <label htmlFor="maetsUsername">Username</label>
                    <input id="maetsUsername" autoComplete="username" maxLength={100} required
                      value={username} onChange={e => setUsername(e.target.value)} />
                    <label htmlFor="maetsPassword">Password</label>
                    <input id="maetsPassword" type="password" autoComplete="current-password" required
                      value={password} onChange={e => setPassword(e.target.value)} />
                  </>
                )}
                <button className="maetsLoginSubmit" type="submit" disabled={busy}>
                  {busy ? "Signing in..." : "Sign in"}
                </button>
              </form>
            ) : !error ? <p>No sign-in method is currently available.</p> : null}
          </>
        )}
      </div>
    </div>
  );
}

export default Login;
