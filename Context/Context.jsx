import React, { useState, useEffect, useContext } from "react";
import api from "../src/API/api.js";

const AuthContext = React.createContext();

const ADFS_LOGIN_URL = "https://intweb.maets.net:3001/auth/login";

const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [ldapConfig, setLdapConfig] = useState(null);

  useEffect(() => {
    async function getSettings() {
      try {
        const config = await api.get("/api/settings");
        // console.log("Settings loaded:", config.data);
        setLdapConfig(config.data);
      } catch (err) {
        console.error("Failed to load settings:", err.response?.data || err.message);
      }
    }

    getSettings();
  }, []);

  async function checkAuth() {
    try {
      const res = await api.get("/api/me");
      setUser(res.data);
      return res.data;
    } catch {
      setUser(null);
      return null;
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    checkAuth();

    const sessionTimer = setInterval(() => {
      checkAuth();
    }, 1000 * 60 * 5);

    return () => clearInterval(sessionTimer);
  }, []);

  function login() {
    window.location.href = ADFS_LOGIN_URL;
  }

  async function logout() {
    try {
      const res = await api.post("/api/logout");
      setUser(null);

      if (res.data.logoutUrl) {
        window.location.href = res.data.logoutUrl;
      } else {
        window.location.href = "/logged-out";
      }
    } catch (err) {
      console.error("Logout failed:", err);
      window.location.href = "/logged-out";
    }
  }

  function hasRole(role) {
    if (!role || !user?.groups) return false;
    return user.groups.includes(role);
  }

  function hasAnyRole(roles = []) {
    if (!user?.groups) return false;

    return roles
      .filter(Boolean)
      .some(role => user.groups.includes(role));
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
    <AuthContext.Provider
      value={{
        user,
        setUser,
        loading,
        login,
        logout,
        checkAuth,
        ldapConfig,
        setLdapConfig,
        canAccessDMS,
        isDMSAdmin,
        hasRole,
        hasAnyRole,
        isSiteAdmin,
        canEditLDAPSettings,
        canEditQuickAccess
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

const useAuth = () => useContext(AuthContext);

export { AuthContext, AuthProvider, useAuth };