import {
  UserRound,
  ShieldCheck,
  Mail,
  BriefcaseBusiness,
  Network,
  KeyRound,
  Building2,
  UserRoundCheck,
  Fingerprint,
} from "lucide-react";
import { useAuth } from "../../Context/Context";
import "../Design/Account.css";

function displayValue(value) {
  return typeof value === "string" && value.trim() ? value.trim() : "Not available";
}

function Account() {
  const { user } = useAuth();
  const permissions = Array.isArray(user?.permissions)
    ? user.permissions.filter(Boolean)
    : [];

  const displayName = displayValue(user?.displayName || user?.username);
  const initials = displayName === "Not available"
    ? "U"
    : displayName.split(/[\s,]+/).filter(Boolean).slice(0, 2)
        .map(part => part.charAt(0).toUpperCase()).join("");

  const providerName = {
    ADFS: "Active Directory Federation Services",
    AD: "Active Directory",
    LOCAL: "Local Administrator",
  }[String(user?.authProvider || "").toUpperCase()] || displayValue(user?.authProvider);

  const accountFields = [
    { label: "Username", value: user?.username, icon: UserRound },
    { label: "Display name", value: user?.displayName, icon: UserRoundCheck },
    { label: "Email address", value: user?.email, icon: Mail },
    { label: "Department", value: user?.department, icon: Building2 },
    { label: "Job title", value: user?.title, icon: BriefcaseBusiness },
    { label: "Manager", value: user?.manager, icon: Network },
  ];

  return (
    <main className="content account-page">
      <div className="account-shell">
        <header className="account-page-header">
          <div>
            <p className="account-eyebrow">MY PROFILE</p>
            <h1>My Account</h1>
            <p>View your directory profile, sign-in method, and application access.</p>
          </div>
        </header>

        <div className="account-layout">
          <aside className="account-sidebar">
            <div className="account-avatar" aria-hidden="true">{initials}</div>
            <div className="account-sidebar-identity">
              <h2>{displayName}</h2>
              <p>{displayValue(user?.email)}</p>
            </div>
            <div className="account-identity-divider" />
            <div className="account-sidebar-stat">
              <span><ShieldCheck size={16} aria-hidden="true" /> Sign-in method</span>
              <strong>{providerName}</strong>
            </div>
            <div className="account-sidebar-stat">
              <span><KeyRound size={16} aria-hidden="true" /> App permissions</span>
              <strong>{permissions.length}</strong>
            </div>
          </aside>

          <div className="account-details">
            <section className="account-card account-user-card">
              <header className="account-card-header">
                <span className="account-card-icon"><UserRound size={20} aria-hidden="true" /></span>
                <div>
                  <h2>User Information</h2>
                  <p>Profile details provided by your sign-in session.</p>
                </div>
              </header>
              <div className="account-information-grid">
                {accountFields.map(({ label, value, icon: Icon }) => (
                  <div className="account-information-item" key={label}>
                    <span><Icon size={15} aria-hidden="true" /> {label}</span>
                    <strong>{displayValue(value)}</strong>
                  </div>
                ))}
              </div>
            </section>

          </div>
        </div>

        <section className="account-bottom-section" aria-label="Application access">
              <section className="account-card account-permissions-card">
                <header className="account-card-header">
                  <span className="account-card-icon"><Fingerprint size={20} aria-hidden="true" /></span>
                  <div>
                    <h2>Application Permissions</h2>
                    <p>Permissions resolved for your current session.</p>
                  </div>
                  <span className="account-card-count">{permissions.length}</span>
                </header>
                {permissions.length ? (
                  <div className="account-pill-list">
                    {permissions.map((permission, index) => (
                      <span className="account-permission-pill" key={`${permission}-${index}`}>
                        <KeyRound size={14} aria-hidden="true" />{permission}
                      </span>
                    ))}
                  </div>
                ) : (
                  <div className="account-state">
                    <KeyRound size={28} aria-hidden="true" />
                    <strong>No application permissions assigned</strong>
                    <span>Your sign-in session doesn't currently contain any mapped application permissions.</span>
                  </div>
                )}
              </section>
        </section>
      </div>
    </main>
  );
}

export default Account;
