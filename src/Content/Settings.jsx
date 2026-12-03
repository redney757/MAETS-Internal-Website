import "../Design/Settings.css";
import { useEffect, useState } from "react";
import { useAuth } from "../../Context/Context";
import api from "../API/api.js";
import PermissionMappings from "./PermissionMappings.jsx";


function Settings() {
const { user, hasPermission } = useAuth();
const canEditSettings = hasPermission("int.settings.edit");
  const [isEditing, setIsEditing] = useState(false);
  
  const [settingsSaving, setSettingsSaving] = useState(false);
  const [draftProviders, setDraftProviders] = useState({});
  const [draftFailover, setDraftFailover] = useState(null);

const [localAdminStatus, setLocalAdminStatus] = useState(null);
const [localAdminLoading, setLocalAdminLoading] = useState(true);
const [localAdminUsername, setLocalAdminUsername] = useState("admin");
const [localAdminPassword, setLocalAdminPassword] = useState("");
const [localAdminConfirmPassword, setLocalAdminConfirmPassword] = useState("");
const [localAdminSaving, setLocalAdminSaving] = useState(false);
const [localAdminMessage, setLocalAdminMessage] = useState("");
const [localAdminError, setLocalAdminError] = useState("");
const [currentLocalPassword, setCurrentLocalPassword] = useState("");
const [newLocalPassword, setNewLocalPassword] = useState("");
const [confirmNewLocalPassword, setConfirmNewLocalPassword] = useState("");


  // INT_WEB_V2 Active Directory authentication settings.
  const [adConfig, setAdConfig] = useState({
    LDAP_URL: "",
    LDAP_DOMAIN: "",
    LDAP_BASE_DN: "",
    LDAP_BIND_DN: "",
    LDAP_BIND_PASSWORD: ""
  });
  const [adPasswordSet, setAdPasswordSet] = useState(false);
  const [adLoading, setAdLoading] = useState(true);
  const [adSaving, setAdSaving] = useState(false);
  const [adTesting, setAdTesting] = useState(false);
  const [adDirty, setAdDirty] = useState(false);
  const [adMessage, setAdMessage] = useState("");
  const [adError, setAdError] = useState("");

  // Database-backed AD FS settings; existing AD FS sign-in remains unchanged.
  const [adfsConfig, setAdfsConfig] = useState({
    ADFS_ISSUER: "",
    ADFS_CLIENT_ID: "",
    ADFS_CLIENT_SECRET: "",
    ADFS_REDIRECT_URI: "https://intweb.maets.net/auth/callback",
    ADFS_POST_LOGOUT_REDIRECT_URI: ""
  });
  const [adfsSecretSet, setAdfsSecretSet] = useState(false);
  const [adfsLoading, setAdfsLoading] = useState(true);
  const [adfsSaving, setAdfsSaving] = useState(false);
  const [adfsTesting, setAdfsTesting] = useState(false);
  const [adfsDirty, setAdfsDirty] = useState(false);
  const [adfsMessage, setAdfsMessage] = useState("");
  const [adfsError, setAdfsError] = useState("");

  const [authProviders, setAuthProviders] = useState([]);
  const [authPolicy, setAuthPolicy] = useState(null);
  const [authActionMessage, setAuthActionMessage] = useState("");
  const [authActionError, setAuthActionError] = useState("");

  useEffect(() => {
    if (user && !canEditSettings) {
      window.location.href = "/";
    }
  }, [user, canEditSettings])

 useEffect(() => {
    if (!user || !canEditSettings) {
      setLocalAdminStatus(null);
      setLocalAdminLoading(false);
      return;
    }

    let cancelled = false;

    async function loadLocalAdministrator() {
      setLocalAdminLoading(true);
      setLocalAdminError("");
      try {
        const response = await api.get("/api/admin/authentication/local-admin/status");
        if (!cancelled) setLocalAdminStatus(response.data);
      } catch (error) {
        if (!cancelled) {
          setLocalAdminStatus(null);
          setLocalAdminError(
            error.response?.data?.message ||
            error.response?.data?.error ||
            "Failed to load Local Administrator status."
          );
        }
      } finally {
        if (!cancelled) setLocalAdminLoading(false);
      }
    }

    loadLocalAdministrator();
    return () => { cancelled = true; };
  }, [user, canEditSettings]);

 useEffect(() => {
    if (!user || !canEditSettings) return;

    let cancelled = false;

    async function loadADConfiguration() {
      setAdLoading(true);
      setAdError("");
      try {
        const response = await api.get(
          "/api/admin/authentication/providers/AD/configuration"
        );
        if (cancelled) return;

        const configuration = response.data?.configuration ?? {};
        setAdConfig({
          LDAP_URL: configuration.LDAP_URL ?? "",
          LDAP_DOMAIN: configuration.LDAP_DOMAIN ?? "",
          LDAP_BASE_DN: configuration.LDAP_BASE_DN ?? "",
          LDAP_BIND_DN: configuration.LDAP_BIND_DN ?? "",
          LDAP_BIND_PASSWORD: ""
        });
        setAdPasswordSet(Boolean(configuration.LDAP_BIND_PASSWORD_SET));
        setAdDirty(false);
      } catch (error) {
        if (!cancelled) {
          setAdError(error.response?.data?.message ||
            "Unable to load the new Active Directory authentication settings.");
        }
      } finally {
        if (!cancelled) setAdLoading(false);
      }
    }

    loadADConfiguration();
    return () => { cancelled = true; };
  }, [user, canEditSettings]);

  useEffect(() => {
    if (!user || !canEditSettings) return;
    let cancelled = false;
    async function loadADFSConfiguration() {
      setAdfsLoading(true);
      setAdfsError("");
      try {
        const response = await api.get("/api/admin/authentication/providers/ADFS/configuration");
        if (cancelled) return;
        const config = response.data?.configuration ?? {};
        setAdfsConfig({
          ADFS_ISSUER: config.ADFS_ISSUER ?? "",
          ADFS_CLIENT_ID: config.ADFS_CLIENT_ID ?? "",
          ADFS_CLIENT_SECRET: "",
          ADFS_REDIRECT_URI: config.ADFS_REDIRECT_URI ?? "https://intweb.maets.net/auth/callback",
          ADFS_POST_LOGOUT_REDIRECT_URI: config.ADFS_POST_LOGOUT_REDIRECT_URI ?? ""
        });
        setAdfsSecretSet(Boolean(config.ADFS_CLIENT_SECRET_SET));
        setAdfsDirty(false);
      } catch (error) {
        if (!cancelled) setAdfsError(error.response?.data?.message || "Unable to load AD FS settings.");
      } finally {
        if (!cancelled) setAdfsLoading(false);
      }
    }
    loadADFSConfiguration();
    return () => { cancelled = true; };
  }, [user, canEditSettings]);

  useEffect(() => {
    if (!user || !canEditSettings) return;
    let cancelled = false;
    async function loadPolicy() {
      try {
        const [providers, policy] = await Promise.all([
          api.get("/api/admin/authentication/providers"),
          api.get("/api/admin/authentication/policy")
        ]);
        if (cancelled) return;
        setAuthProviders(providers.data);
        setAuthPolicy(policy.data);
        setDraftProviders({});
        setDraftFailover(null);
      } catch(e) { if(!cancelled)setAuthActionError(e.response?.data?.message || "Unable to read authentication policy"); }
    }
    loadPolicy();
    return () => {cancelled=true;};
  }, [user, canEditSettings]);

 

async function initializeLocalAdmin() {
    if (localAdminSaving || localAdminStatus?.isConfigured) {
        return;
    }

    setLocalAdminMessage("");
    setLocalAdminError("");

    if (!localAdminUsername.trim()) {
        setLocalAdminError("Administrator username is required.");
        return;
    }

    if (localAdminPassword.length < 12) {
        setLocalAdminError(
            "Password must contain at least 12 characters."
        );
        return;
    }

    if (localAdminPassword !== localAdminConfirmPassword) {
        setLocalAdminError("Passwords do not match.");
        return;
    }

    try {
        setLocalAdminSaving(true);

        // Obtain the CSRF token associated with this session.
        const tokenResponse = await api.get(
            "/api/admin/authentication/csrf-token"
        );

        // Create the single Local Administrator account.
        const response = await api.post(
            "/api/admin/authentication/local-admin/initialize",
            {
                username: localAdminUsername.trim(),
                password: localAdminPassword
            },
            {
                headers: {
                    "X-CSRF-Token": tokenResponse.data.csrfToken
                }
            }
        );

        setLocalAdminPassword("");
        setLocalAdminConfirmPassword("");

        setLocalAdminStatus({
            isConfigured: true
        });

        setLocalAdminMessage(
            response.data.message ||
            "Local Administrator initialized successfully."
        );
    } catch (error) {
        setLocalAdminError(
            error.response?.data?.message ||
            "Failed to initialize Local Administrator."
        );
    } finally {
        setLocalAdminSaving(false);
    }
}

  function handleADChange(event) {
    const { name, value } = event.target;
    setAdConfig(previous => ({ ...previous, [name]: value }));
    setAdDirty(true);
    setAdMessage("");
    setAdError("");
  }

  async function getAuthenticationSettingsCsrfToken() {
    const response = await api.get("/api/admin/authentication/csrf-token");
    return response.data.csrfToken;
  }

  async function saveADConfiguration() {
    if (adSaving || adTesting || adLoading) return;
    setAdSaving(true);
    setAdMessage("");
    setAdError("");

    try {
      const required = ["LDAP_URL", "LDAP_DOMAIN", "LDAP_BASE_DN", "LDAP_BIND_DN"];
      if (required.some(name => !adConfig[name].trim())) {
        setAdError("Complete all Active Directory connection fields before saving.");
        return;
      }
      if (!adPasswordSet && !adConfig.LDAP_BIND_PASSWORD) {
        setAdError("Enter the LDAP bind password before saving.");
        return;
      }

      const payload = Object.fromEntries(
        required.map(name => [name, adConfig[name].trim()])
      );
      if (adConfig.LDAP_BIND_PASSWORD) {
        payload.LDAP_BIND_PASSWORD = adConfig.LDAP_BIND_PASSWORD;
      }

      const csrfToken = await getAuthenticationSettingsCsrfToken();
      await api.put(
        "/api/admin/authentication/providers/AD/configuration",
        payload,
        { headers: { "X-CSRF-Token": csrfToken } }
      );

      setAdPasswordSet(adPasswordSet || Boolean(payload.LDAP_BIND_PASSWORD));
      setAdConfig(previous => ({ ...previous, LDAP_BIND_PASSWORD: "" }));
      setAdDirty(false);
      setAdMessage("Active Directory configuration saved. Test the connection before enabling it.");
    } catch (error) {
      setAdError(error.response?.data?.message || "Failed to save Active Directory configuration.");
    } finally {
      setAdSaving(false);
    }
  }

  async function testADConfiguration() {
    if (adSaving || adTesting || adLoading) return;

    setAdMessage("");
    setAdError("");

    const required = ["LDAP_URL", "LDAP_DOMAIN", "LDAP_BASE_DN", "LDAP_BIND_DN"];
    if (required.some(name => !adConfig[name]?.trim())) {
      setAdError("Complete all Active Directory connection fields before testing.");
      return;
    }
    if (!adConfig.LDAP_BIND_PASSWORD && !adPasswordSet) {
      setAdError("Enter the LDAP bind password before testing.");
      return;
    }

    setAdTesting(true);
    try {
      const payload = Object.fromEntries(
        required.map(name => [name, adConfig[name].trim()])
      );
      // Empty password means use the existing encrypted value on the server.
      // Never send a password placeholder or a decrypted stored password.
      if (adConfig.LDAP_BIND_PASSWORD) {
        payload.LDAP_BIND_PASSWORD = adConfig.LDAP_BIND_PASSWORD;
      }

      const csrfToken = await getAuthenticationSettingsCsrfToken();
      const response = await api.post(
        "/api/admin/authentication/providers/AD/test",
        payload,
        { headers: { "X-CSRF-Token": csrfToken } }
      );
      setAdMessage(
        `${response.data.message || "Active Directory connection test passed."} ${
          adDirty ? "(Unsaved settings tested; no changes saved.)" : "(Current form tested.)"
        }`
      );
    } catch (error) {
      setAdError(error.response?.data?.message || "Active Directory connection test failed.");
    } finally {
      setAdTesting(false);
    }
  }

  function handleADFSChange(event) {
    const { name, value } = event.target;
    setAdfsConfig(previous => ({ ...previous, [name]: value }));
    setAdfsDirty(true);
    setAdfsMessage("");
    setAdfsError("");
  }

  function getADFSPayload() {
    const payload = {
      ADFS_ISSUER: adfsConfig.ADFS_ISSUER.trim(),
      ADFS_CLIENT_ID: adfsConfig.ADFS_CLIENT_ID.trim(),
      ADFS_REDIRECT_URI: adfsConfig.ADFS_REDIRECT_URI.trim(),
      ADFS_POST_LOGOUT_REDIRECT_URI: adfsConfig.ADFS_POST_LOGOUT_REDIRECT_URI.trim()
    };
    if (adfsConfig.ADFS_CLIENT_SECRET) {
      payload.ADFS_CLIENT_SECRET = adfsConfig.ADFS_CLIENT_SECRET;
    }
    return payload;
  }

  function validateADFSForm() {
    if (!adfsConfig.ADFS_ISSUER.trim() || !adfsConfig.ADFS_CLIENT_ID.trim() ||
        !adfsConfig.ADFS_REDIRECT_URI.trim()) {
      return "Issuer, client ID and redirect URI are required.";
    }
    if (!adfsConfig.ADFS_CLIENT_SECRET && !adfsSecretSet) {
      return "Enter the AD FS client secret.";
    }
    return "";
  }

  async function saveADFSConfiguration() {
    if (adfsSaving || adfsTesting || adfsLoading) return;
    setAdfsMessage("");
    setAdfsError("");
    const error = validateADFSForm();
    if (error) { setAdfsError(error); return; }
    setAdfsSaving(true);
    try {
      const payload = getADFSPayload();
      const csrfToken = await getAuthenticationSettingsCsrfToken();
      await api.put("/api/admin/authentication/providers/ADFS/configuration", payload,
        { headers: { "X-CSRF-Token": csrfToken } });
      setAdfsSecretSet(adfsSecretSet || Boolean(payload.ADFS_CLIENT_SECRET));
      setAdfsConfig(previous => ({ ...previous, ADFS_CLIENT_SECRET: "" }));
      setAdfsDirty(false);
      setAdfsMessage("AD FS settings saved. Complete a real OIDC sign-in test before enabling the provider.");
    } catch (error) {
      setAdfsError(error.response?.data?.message || "Failed to save AD FS settings.");
    } finally {
      setAdfsSaving(false);
    }
  }

  async function testADFSConfiguration() {
    if (adfsSaving || adfsTesting || adfsLoading) return;
    setAdfsMessage("");
    setAdfsError("");
    const error = validateADFSForm();
    if (error) { setAdfsError(error); return; }
    setAdfsTesting(true);
    try {
      const csrfToken = await getAuthenticationSettingsCsrfToken();
      const response = await api.post("/api/admin/authentication/providers/ADFS/test",
        getADFSPayload(), { headers: { "X-CSRF-Token": csrfToken } });
      setAdfsMessage(`${response.data.message || "AD FS discovery passed."} ${
        adfsDirty ? "(Unsaved settings tested; nothing saved.)" : "(Current form tested.)"
      }`);
    } catch (error) {
      setAdfsError(error.response?.data?.message || "AD FS discovery test failed.");
    } finally {
      setAdfsTesting(false);
    }
  }

  async function refreshAuthenticationPolicy() {
    const [providers, policy] = await Promise.all([
      api.get("/api/admin/authentication/providers"),
      api.get("/api/admin/authentication/policy")
    ]);
    setAuthProviders(providers.data);
    setAuthPolicy(policy.data);
    setDraftProviders({});
    setDraftFailover(null);
  }
  const providerByCode = code => authProviders.find(p => p.ProviderCode === code);

  function providerEnabled(code) {
    return Object.prototype.hasOwnProperty.call(draftProviders, code)
      ? draftProviders[code]
      : Boolean(providerByCode(code)?.IsEnabled);
  }

  function setProviderEnabled(code, enabled) {
    if (!isEditing || settingsSaving) return;
    setDraftProviders(previous => ({ ...previous, [code]: enabled }));
  }

  function setFailover(enabled) {
    if (!isEditing || settingsSaving) return;
    setDraftFailover(enabled);
  }

  async function testLocalAdministratorPassword() {
    setLocalAdminMessage("");
    setLocalAdminError("");
    if (!currentLocalPassword) {
      setLocalAdminError("Enter the current administrator password to test it.");
      return;
    }
    setLocalAdminSaving(true);
    try {
      const csrfToken = await getAuthenticationSettingsCsrfToken();
      await api.post("/api/admin/authentication/local-admin/test", {
        password: currentLocalPassword
      }, { headers: { "X-CSRF-Token": csrfToken } });
      setLocalAdminMessage("Local Administrator password verified.");
    } catch (error) {
      setLocalAdminError(error.response?.data?.message || "Password verification failed.");
    } finally {
      setLocalAdminSaving(false);
    }
  }

  async function changeLocalAdministratorPassword() {
    setLocalAdminMessage("");
    setLocalAdminError("");
    if (!currentLocalPassword || newLocalPassword.length < 12 || newLocalPassword !== confirmNewLocalPassword) {
      setLocalAdminError("Enter the current password and a matching new password of at least 12 characters.");
      return;
    }
    setLocalAdminSaving(true);
    try {
      const csrfToken = await getAuthenticationSettingsCsrfToken();
      await api.put("/api/admin/authentication/local-admin/password", {
        currentPassword: currentLocalPassword,
        newPassword: newLocalPassword
      }, { headers: { "X-CSRF-Token": csrfToken } });
      setCurrentLocalPassword("");
      setNewLocalPassword("");
      setConfirmNewLocalPassword("");
      setLocalAdminMessage("Local Administrator password updated.");
    } catch (error) {
      setLocalAdminError(error.response?.data?.message || "Unable to change Local Administrator password.");
    } finally {
      setLocalAdminSaving(false);
    }
  }

  function handleEdit() {
    setIsEditing(true);
  }

  function handleCancel() {
    

    setDraftProviders({});
    setDraftFailover(null);
    setAdDirty(false);
    setAdfsDirty(false);
    setCurrentLocalPassword("");
    setNewLocalPassword("");
    setConfirmNewLocalPassword("");
    setLocalAdminPassword("");
    setLocalAdminConfirmPassword("");
    setAdError("");
    setAdfsError("");
    setAuthActionError("");
    // Read the saved values again rather than keeping abandoned edits.
    Promise.all([
      api.get("/api/admin/authentication/providers/AD/configuration"),
      api.get("/api/admin/authentication/providers/ADFS/configuration")
    ]).then(([ad, adfs]) => {
      const a = ad.data?.configuration ?? {};
      const f = adfs.data?.configuration ?? {};
      setAdConfig({
        LDAP_URL: a.LDAP_URL ?? "", LDAP_DOMAIN: a.LDAP_DOMAIN ?? "",
        LDAP_BASE_DN: a.LDAP_BASE_DN ?? "", LDAP_BIND_DN: a.LDAP_BIND_DN ?? "",
        LDAP_BIND_PASSWORD: ""
      });
      setAdPasswordSet(Boolean(a.LDAP_BIND_PASSWORD_SET));
      setAdfsConfig({
        ADFS_ISSUER: f.ADFS_ISSUER ?? "", ADFS_CLIENT_ID: f.ADFS_CLIENT_ID ?? "",
        ADFS_CLIENT_SECRET: "", ADFS_REDIRECT_URI: f.ADFS_REDIRECT_URI ?? "",
        ADFS_POST_LOGOUT_REDIRECT_URI: f.ADFS_POST_LOGOUT_REDIRECT_URI ?? ""
      });
      setAdfsSecretSet(Boolean(f.ADFS_CLIENT_SECRET_SET));
    }).catch(() => setAuthActionError("Unable to reload saved authentication settings."));
    setIsEditing(false);
  }

  async function handleSave() {
    if (!isEditing || settingsSaving) return;
    setSettingsSaving(true);
    setAuthActionError("");
    try {
      // Save the edited provider configuration before switching provider flags.
      const csrfToken = await getAuthenticationSettingsCsrfToken();
      const savedADConfiguration = adDirty;
      const savedADFSConfiguration = adfsDirty;
      if (adDirty) {
        const required = ["LDAP_URL", "LDAP_DOMAIN", "LDAP_BASE_DN", "LDAP_BIND_DN"];
        if (required.some(name => !adConfig[name].trim()) || (!adPasswordSet && !adConfig.LDAP_BIND_PASSWORD)) {
          throw new Error("Complete the Active Directory fields and password before saving.");
        }
        const payload = Object.fromEntries(required.map(name => [name, adConfig[name].trim()]));
        if (adConfig.LDAP_BIND_PASSWORD) payload.LDAP_BIND_PASSWORD = adConfig.LDAP_BIND_PASSWORD;
        await api.put("/api/admin/authentication/providers/AD/configuration", payload,
          { headers: { "X-CSRF-Token": csrfToken } });
        setAdPasswordSet(true);
        setAdConfig(previous => ({ ...previous, LDAP_BIND_PASSWORD: "" }));
        setAdDirty(false);
      }
      if (adfsDirty) {
        const error = validateADFSForm();
        if (error) throw new Error(error);
        await api.put("/api/admin/authentication/providers/ADFS/configuration", getADFSPayload(),
          { headers: { "X-CSRF-Token": csrfToken } });
        setAdfsSecretSet(true);
        setAdfsConfig(previous => ({ ...previous, ADFS_CLIENT_SECRET: "" }));
        setAdfsDirty(false);
      }

      // Apply pending enable/disable choices only after Save Settings is pressed.
      // Enabled providers are validated by the existing protected endpoint.
      for (const code of ["AD", "ADFS", "LOCAL"]) {
        const changed = Object.prototype.hasOwnProperty.call(draftProviders, code);
        const currentEnabled = Boolean(providerByCode(code)?.IsEnabled);
        const requestedEnabled = changed ? draftProviders[code] : currentEnabled;
        // Saving new AD/ADFS configuration clears IsConfigured server-side.
        // Re-verify an enabled provider, even when the switch was not touched.
        const configChanged = (code === "AD" && savedADConfiguration) ||
          (code === "ADFS" && savedADFSConfiguration);
        if ((!changed || currentEnabled === requestedEnabled) && !(requestedEnabled && configChanged)) continue;
        await api.put(`/api/admin/authentication/providers/${code}/enabled`,
          { enabled: requestedEnabled },
          { headers: { "X-CSRF-Token": csrfToken } });
      }
      if (draftFailover !== null) {
        await api.put("/api/admin/authentication/policy", {
          primary: "ADFS", secondary: draftFailover ? "AD" : null,
          failover: draftFailover
        }, { headers: { "X-CSRF-Token": csrfToken } });
      }
      await refreshAuthenticationPolicy();
      setIsEditing(false);
        setAuthActionMessage("Settings saved.");
    } catch (error) {
      setAuthActionError(error.response?.data?.message || error.response?.data?.error || error.message || "Could not save Settings.");
    } finally {
      setSettingsSaving(false);
    }
  }

  return (
    <>
    {user && canEditSettings ? (
      <div className="content settingsPage">
      <div className="settingsShell">
        <div className="settingsHeader">
          <h1>Settings</h1>
        {canEditSettings && (
          <div className="settingsActions">
            {!isEditing ? (
              <button type="button" onClick={handleEdit}>
                Edit Settings
              </button>
            ) : (
              <>
                <button id="saveButton" type="button" onClick={handleSave} disabled={settingsSaving}>
                  {settingsSaving ? "Saving..." : "Save Settings"}
                </button>

                <button id="cancelButton" type="button" onClick={handleCancel} disabled={settingsSaving}>
                  Cancel
                </button>
              </>
            )}
            
          </div>
        )}
        </div>
        {authActionError && <div className="settingsSyncError" role="alert">{authActionError}</div>}
        <div className="settingsContent">
          {canEditSettings ? (
            <>
              <PermissionMappings isEditing={isEditing} />

<section className="settingsCard">
    <h2>Local Administrator</h2>
<div className="providerControls">
    <span className="providerState">{providerEnabled("LOCAL") ? "Enabled" : "Disabled"}</span>
    <button type="button" disabled={!isEditing || settingsSaving}
      onClick={() => setProviderEnabled("LOCAL", !providerEnabled("LOCAL"))}>
      {providerEnabled("LOCAL") ? "Disable" : "Enable"}
    </button>
  </div>

    <p className="settingsFieldHint">
        Configure the single local administrator account.
        This account authenticates independently of
        Active Directory and AD FS.
    </p>

    {localAdminLoading && (
        <p>Loading administrator status...</p>
    )}

    {!localAdminLoading && !localAdminError && (localAdminStatus?.isConfigured ? (
        <>
          <div className="settingsField">
            <label>Status</label>
            <p>Local Administrator account configured.</p>
          </div>
          <div className="settingsField">
            <label htmlFor="local-current-pass">Current Password</label>
            <input id="local-current-pass" type="password" autoComplete="current-password"
              value={currentLocalPassword} onChange={e => setCurrentLocalPassword(e.target.value)} />
          </div>
          <div className="settingsField">
            <label htmlFor="local-new-pass">New Password</label>
            <input id="local-new-pass" type="password" autoComplete="new-password"
              value={newLocalPassword} onChange={e => setNewLocalPassword(e.target.value)} />
          </div>
          <div className="settingsField">
            <label htmlFor="local-confirm-pass">Confirm New Password</label>
            <input id="local-confirm-pass" type="password" autoComplete="new-password"
              value={confirmNewLocalPassword} onChange={e => setConfirmNewLocalPassword(e.target.value)} />
          </div>
          <div className="settingsSyncButtons">
            <button type="button" onClick={testLocalAdministratorPassword} disabled={!isEditing || localAdminSaving}>
              Test Password
            </button>
            <button type="button" onClick={changeLocalAdministratorPassword} disabled={!isEditing || localAdminSaving}>
              {localAdminSaving ? "Updating..." : "Save New Password"}
            </button>
          </div>
        </>
    ) : (
        <>
            <div className="settingsField">
                <label>Administrator Username</label>
                <input
                    type="text"
                    autoComplete="off"
                    value={localAdminUsername}
                    onChange={event =>
                        setLocalAdminUsername(event.target.value)
                    }
                    disabled={!isEditing || localAdminSaving}
                />
            </div>

            <div className="settingsField">
                <label>Administrator Password</label>
                <input
                    type="password"
                    autoComplete="new-password"
                    value={localAdminPassword}
                    onChange={event =>
                        setLocalAdminPassword(event.target.value)
                    }
                    disabled={!isEditing || localAdminSaving}
                />
            </div>

            <div className="settingsField">
                <label>Confirm Password</label>
                <input
                    type="password"
                    autoComplete="new-password"
                    value={localAdminConfirmPassword}
                    onChange={event =>
                        setLocalAdminConfirmPassword(event.target.value)
                    }
                    disabled={!isEditing || localAdminSaving}
                />
            </div>

            <button
                type="button"
                className="syncUsersButton"
                onClick={initializeLocalAdmin}
                disabled={
                    !isEditing || localAdminSaving ||
                    localAdminStatus === null || localAdminLoading || Boolean(localAdminError)
                }
            >
                {localAdminSaving
                    ? "Initializing..."
                    : "Initialize Local Administrator"}
            </button>
        </>
    ))}

    {localAdminMessage && (
        <div className="settingsSyncResult">
            {localAdminMessage}
        </div>
    )}

    {localAdminError && (
        <div className="settingsSyncError">
            {localAdminError}
        </div>
    )}
</section>


              <section className="settingsCard">
                <h2>Active Directory</h2>
<div className="providerControls">
    <span className="providerState">{providerEnabled("AD") ? "Enabled" : "Disabled"}</span>
    <button type="button" disabled={!isEditing || settingsSaving}
      onClick={() => setProviderEnabled("AD", !providerEnabled("AD"))}>
      {providerEnabled("AD") ? "Disable" : "Enable"}
    </button>
  </div>
                <p className="settingsFieldHint">
                  Configure Active Directory sign-in using the saved LDAPS connection.
                </p>

                {adLoading ? (
                  <p>Loading authentication configuration...</p>
                ) : (
                  <>
                    {[
                      ["LDAP_URL", "LDAPS Server URL"],
                      ["LDAP_DOMAIN", "Domain Name"],
                      ["LDAP_BASE_DN", "Base DN"],
                      ["LDAP_BIND_DN", "Bind DN"]
                    ].map(([name, label]) => (
                      <div className="settingsField" key={name}>
                        <label htmlFor={`new-ad-${name}`}>{label}</label>
                        <input
                          id={`new-ad-${name}`}
                          type="text"
                          name={name}
                          value={adConfig[name]}
                          onChange={handleADChange}
                          disabled={!isEditing || adSaving || adTesting}
                        />
                      </div>
                    ))}

                    <div className="settingsField">
                      <label htmlFor="new-ad-bind-password">LDAP Bind Password</label>
                      <input
                        id="new-ad-bind-password"
                        type="password"
                        name="LDAP_BIND_PASSWORD"
                        value={adConfig.LDAP_BIND_PASSWORD}
                        onChange={handleADChange}
                        autoComplete="new-password"
                        placeholder={adPasswordSet
                          ? "Password saved — leave blank to keep existing password"
                          : "Enter LDAP bind password"}
                        disabled={!isEditing || adSaving || adTesting}
                      />
                    </div>

                    <div className="settingsSyncButtons">
                      <button
                        type="button"
                        onClick={saveADConfiguration}
                        disabled={!isEditing || adSaving || adTesting}
                      >
                        {adSaving ? "Saving..." : "Save"}
                      </button>
                      <button
                        type="button"
                        onClick={testADConfiguration}
                        disabled={!isEditing || adSaving || adTesting || adLoading}
                      >
                        {adTesting ? "Testing..." : "Test Connection"}
                      </button>
                    </div>
                    {adDirty && (
                      <p className="settingsFieldHint">You have unsaved changes. Test Connection will test these values without saving them.</p>
                    )}
                  </>
                )}

                {adMessage && <div className="settingsSyncResult">{adMessage}</div>}
                {adError && <div className="settingsSyncError">{adError}</div>}
              </section>

              <section className="settingsCard">
                <h2>AD FS</h2>
<div className="providerControls">
    <span className="providerState">{providerEnabled("ADFS") ? "Enabled" : "Disabled"}</span>
    <button type="button" disabled={!isEditing || settingsSaving}
      onClick={() => setProviderEnabled("ADFS", !providerEnabled("ADFS"))}>
      {providerEnabled("ADFS") ? "Disable" : "Enable"}
    </button>
  </div>
                <p className="settingsFieldHint">
                  Configure AD FS OIDC sign-in.
                </p>
                {adfsLoading ? <p>Loading AD FS configuration...</p> : (
                  <>
                    {[
                      ["ADFS_ISSUER", "Issuer URL"],
                      ["ADFS_CLIENT_ID", "Client ID"],
                      ["ADFS_REDIRECT_URI", "Redirect URI"],
                      ["ADFS_POST_LOGOUT_REDIRECT_URI", "Post-Logout Redirect URI"]
                    ].map(([name, label]) => (
                      <div className="settingsField" key={name}>
                        <label htmlFor={`new-adfs-${name}`}>{label}</label>
                        <input id={`new-adfs-${name}`} type="text" name={name}
                          value={adfsConfig[name]} onChange={handleADFSChange}
                          disabled={!isEditing || adfsSaving || adfsTesting} />
                      </div>
                    ))}
                    <div className="settingsField">
                      <label htmlFor="new-adfs-client-secret">Client Secret</label>
                      <input id="new-adfs-client-secret" type="password"
                        name="ADFS_CLIENT_SECRET" value={adfsConfig.ADFS_CLIENT_SECRET}
                        onChange={handleADFSChange} autoComplete="new-password"
                        placeholder={adfsSecretSet
                          ? "Secret saved — leave blank to keep existing secret"
                          : "Enter client secret"}
                        disabled={!isEditing || adfsSaving || adfsTesting} />
                    </div>
                    <div className="settingsSyncButtons">
                      <button type="button" onClick={saveADFSConfiguration}
                        disabled={!isEditing || adfsSaving || adfsTesting}>
                        {adfsSaving ? "Saving..." : "Save"}
                      </button>
                      <button type="button" onClick={testADFSConfiguration}
                        disabled={!isEditing || adfsSaving || adfsTesting}>
                        {adfsTesting ? "Testing..." : "Test Connection"}
                      </button>
                    </div>
                    <div className="providerFailover">
                      <label>
                        <input type="checkbox" checked={draftFailover ?? Boolean(authPolicy?.FailoverEnabled)}
                          disabled={!isEditing || settingsSaving || !providerEnabled("ADFS") || !providerEnabled("AD")}
                          onChange={e => setFailover(e.target.checked)} />
                        Enable automatic failover to Active Directory if AD FS is unavailable
                      </label>
                      <p className="settingsFieldHint">Failed credentials or MFA do not trigger failover.</p>
                    </div>
                    {adfsDirty && <p className="settingsFieldHint">
                      Unsaved changes. Test Connection tests the current form without saving.
                    </p>}
                    <p className="settingsFieldHint">
                      Discovery testing does not verify the client secret or MFA sign-in.
                    </p>
                  </>
                )}
                {adfsMessage && <div className="settingsSyncResult">{adfsMessage}</div>}
                {adfsError && <div className="settingsSyncError">{adfsError}</div>}
                {authActionMessage && <p className="providerActionMessage" role="status">{authActionMessage}</p>}
                {authActionError && <div className="settingsSyncError" role="alert">{authActionError}</div>}
              </section>

            

            </>
          ) : (
            null
          )}
        </div>
          

      </div>
      <label className="versionLabel">Version: 1.0.0</label>
    </div>
    ):(
      <p>You do not have access to this page.</p>
    )}
    </>
    
  );
}

export default Settings;