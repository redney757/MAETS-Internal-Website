import React, { useCallback, useContext, useEffect, useRef, useState } from "react";
import api from "../src/API/api.js";

const AuthContext = React.createContext();
const ADFS_LOGIN_URL = "/auth/login";
const AUTH_CHECK_INTERVAL_MS = 5 * 60 * 1000;

const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [ldapConfig, setLdapConfig] = useState(null);
  const userRef = useRef(null);
  const authGeneration = useRef(0);
  const checkInProgress = useRef(null);

  // Keep the interceptor aware of the current login state without re-registering it.
  useEffect(() => {
    userRef.current = user;
  }, [user]);

  useEffect(() => {
    const interceptor = api.interceptors.response.use(
      response => response,
      error => {
        // A 403 means insufficient permission, not an expired session.
        // Connection errors and 5xx responses must not log the user out.
        if (error.response?.status === 401 && userRef.current) {
          authGeneration.current += 1;
          userRef.current = null;
          setUser(null);
          setLoading(false);
        }
        return Promise.reject(error);
      }
    );
    return () => api.interceptors.response.eject(interceptor);
  }, []);

  useEffect(() => {
    let cancelled = false;
    api.get("/api/settings")
      .then(response => {
        if (!cancelled) setLdapConfig(response.data);
      })
      .catch(error => {
        if (!cancelled) {
          console.error("Failed to load settings:", error.response?.data || error.message);
        }
      });
    return () => { cancelled = true; };
  }, []);

  const checkAuth = useCallback(async () => {
    // Share concurrent checks instead of racing focus, visibility and the timer.
    if (checkInProgress.current) return checkInProgress.current;

    const generationAtStart = authGeneration.current;
    const request = (async () => {
      try {
        const res = await api.get("/api/me", {
          headers: { "Cache-Control": "no-cache" }
        });
        if (generationAtStart !== authGeneration.current) return null;

        if (!res.data?.username) {
          userRef.current = null;
          setUser(null);
          return null;
        }

        userRef.current = res.data;
        setUser(res.data);
        return res.data;
      } catch (error) {
        if (error.response?.status === 401) {
          userRef.current = null;
          setUser(null);
          return null;
        }
        // A timeout, offline network, or server error isn't proof the session expired.
        console.warn("Unable to verify session:", error.message);
        return userRef.current;
      } finally {
        setLoading(false);
      }
    })();

    checkInProgress.current = request;
    try {
      return await request;
    } finally {
      if (checkInProgress.current === request) checkInProgress.current = null;
    }
  }, []);

  useEffect(() => {
    checkAuth();

    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") checkAuth();
    }, AUTH_CHECK_INTERVAL_MS);

    const verifyWhenVisible = () => {
      if (document.visibilityState === "visible") checkAuth();
    };
    window.addEventListener("focus", verifyWhenVisible);
    document.addEventListener("visibilitychange", verifyWhenVisible);

    return () => {
      window.clearInterval(timer);
      window.removeEventListener("focus", verifyWhenVisible);
      document.removeEventListener("visibilitychange", verifyWhenVisible);
    };
  }, [checkAuth]);

  function login() {
    window.location.href = ADFS_LOGIN_URL;
  }

  async function logout() {
    try {
      const res = await api.post("/api/logout");
      authGeneration.current += 1;
      userRef.current = null;
      setUser(null);
      window.location.href = res.data.logoutUrl || "/logged-out";
    } catch (error) {
      console.error("Logout failed:", error);
      authGeneration.current += 1;
      userRef.current = null;
      setUser(null);
      window.location.href = "/logged-out";
    }
  }

  function hasPermission(permission) {
    return typeof permission === "string" && permission.length > 0 &&
      Array.isArray(user?.permissions) && user.permissions.includes(permission);
  }

  // Keep legacy role checks until their remaining consumers are migrated.
  function hasRole(role) {
    return Boolean(role && user?.groups?.includes(role));
  }

  function hasAnyRole(roles = []) {
    if (!user?.groups) return false;
    return roles.filter(Boolean).some(role => user.groups.includes(role));
  }

  function isSiteAdmin() {
    return hasRole(ldapConfig?.SITE_ADMIN_ROLE);
  }

  function canEditLDAPSettings() {
    return hasRole(ldapConfig?.SITE_ADMIN_ROLE);
  }

  function canEditQuickAccess() {
    return hasAnyRole([ldapConfig?.SITE_ADMIN_ROLE]);
  }

  function canAccessDMS() {
    return hasAnyRole([
      ldapConfig?.MAETS_DMS_USER_ROLE,
      ldapConfig?.MAETS_DMS_ADMIN_ROLE,
      ldapConfig?.SITE_ADMIN_ROLE
    ]);
  }

  function isDMSAdmin() {
    return hasAnyRole([
      ldapConfig?.MAETS_DMS_ADMIN_ROLE,
      ldapConfig?.SITE_ADMIN_ROLE
    ]);
  }

  return (
    <AuthContext.Provider value={{
      user, setUser, loading, login, logout, checkAuth,
      ldapConfig, setLdapConfig, hasPermission, canAccessDMS,
      isDMSAdmin, hasRole, hasAnyRole, isSiteAdmin,
      canEditLDAPSettings, canEditQuickAccess
    }}>
      {children}
    </AuthContext.Provider>
  );
};

const useAuth = () => useContext(AuthContext);
export { AuthContext, AuthProvider, useAuth };
