import {
  useEffect,
  useMemo,
  useState
} from "react";

import {
  FontAwesomeIcon
} from "@fortawesome/react-fontawesome";

import {
  useAuth
} from "../../Context/Context";

import api
  from "../API/api";

import "../Design/Account.css";

function Account() {
  const { user } = useAuth();

  const [
    assignments,
    setAssignments
  ] = useState([]);

  const [
    lookups,
    setLookups
  ] = useState(null);

  const [
    isLoading,
    setIsLoading
  ] = useState(true);

  const [
    error,
    setError
  ] = useState("");

  useEffect(() => {
    if (!user?.username) {
      setAssignments([]);
      setLookups(null);
      setIsLoading(false);

      return;
    }

    let cancelled = false;

    async function loadAccountData() {
      try {
        setIsLoading(true);
        setError("");

        const [
          assetsResponse,
          lookupsResponse
        ] = await Promise.all([
          api.get(
            `/api/information-technology/assets/user-assets/${encodeURIComponent(
              user.username
            )}`
          ),

          api.get(
            "/api/information-technology/assets/lookups"
          )
        ]);

        if (cancelled) {
          return;
        }

        setAssignments(
          Array.isArray(
            assetsResponse.data?.data
          )
            ? assetsResponse.data.data
            : []
        );

        setLookups(
          lookupsResponse.data?.data ||
          null
        );
      } catch (requestError) {
        console.error(
          "Failed to load account data:",
          requestError
        );

        if (cancelled) {
          return;
        }

        setAssignments([]);
        setLookups(null);

        setError(
          requestError.response
            ?.data?.message ||
          "Failed to load your account assignments."
        );
      } finally {
        if (!cancelled) {
          setIsLoading(false);
        }
      }
    }

    loadAccountData();

    return () => {
      cancelled = true;
    };
  }, [user?.username]);

  const categoryLookup =
    useMemo(() => {
      const values =
        lookups?.categories;

      if (!Array.isArray(values)) {
        return new Map();
      }

      return new Map(
        values.map(category => [
          String(category.Id),
          category.CATEGORY_NAME
        ])
      );
    }, [lookups?.categories]);

  const manufacturerLookup =
    useMemo(() => {
      const values =
        lookups?.manufacturers;

      if (!Array.isArray(values)) {
        return new Map();
      }

      return new Map(
        values.map(manufacturer => [
          String(manufacturer.Id),
          manufacturer.MANUFACTURER_NAME
        ])
      );
    }, [lookups?.manufacturers]);

  const modelLookup =
    useMemo(() => {
      const values =
        lookups?.models;

      if (!Array.isArray(values)) {
        return new Map();
      }

      return new Map(
        values.map(model => [
          String(model.Id),
          model.MODEL_NAME
        ])
      );
    }, [lookups?.models]);

  const operatingSystemLookup =
    useMemo(() => {
      const values =
        lookups?.operatingSystems;

      if (!Array.isArray(values)) {
        return new Map();
      }

      return new Map(
        values.map(operatingSystem => [
          String(operatingSystem.Id),
          operatingSystem.OS_NAME
        ])
      );
    }, [lookups?.operatingSystems]);

  const operatingSystemVersionLookup =
    useMemo(() => {
      const values =
        lookups
          ?.operatingSystemVersions;

      if (!Array.isArray(values)) {
        return new Map();
      }

      return new Map(
        values.map(version => [
          String(version.Id),
          version.VERSION_NAME
        ])
      );
    }, [
      lookups
        ?.operatingSystemVersions
    ]);

  function getLookupValue(
    lookup,
    id,
    fallback = "Not specified"
  ) {
    if (
      id === null ||
      id === undefined ||
      id === ""
    ) {
      return fallback;
    }

    return (
      lookup.get(String(id)) ||
      fallback
    );
  }

  function getCategoryName(asset) {
    return (
      asset.CATEGORY_NAME ||
      getLookupValue(
        categoryLookup,
        asset.CATEGORY_ID
      )
    );
  }

  function getManufacturerName(
    asset
  ) {
    return (
      asset.MANUFACTURER_NAME ||
      getLookupValue(
        manufacturerLookup,
        asset.MANUFACTURER_ID
      )
    );
  }

  function getModelName(asset) {
    return (
      asset.MODEL_NAME ||
      getLookupValue(
        modelLookup,
        asset.MODEL_ID
      )
    );
  }

  function getOperatingSystem(
    asset
  ) {
    const operatingSystem =
      asset.OS_NAME ||
      getLookupValue(
        operatingSystemLookup,
        asset.OPERATING_SYSTEM_ID,
        ""
      );

    const version =
      asset.OS_VERSION_NAME ||
      getLookupValue(
        operatingSystemVersionLookup,
        asset
          .OPERATING_SYSTEM_VERSION_ID,
        ""
      );

    const displayValue = [
      operatingSystem,
      version
    ]
      .filter(Boolean)
      .join(" ");

    return (
      displayValue ||
      "Not specified"
    );
  }

  const userRole =
    user?.groups?.includes(
      "CN=Domain Admins,CN=Users,DC=maets,DC=net"
    )
      ? "Admin"
      : "User";

  function getGroupName(group) {
    if (!group) return "";

    const firstPart = group.split(",")[0];
    return firstPart.replace(/^CN=/i, "");
  }

  return (
    <div className="content account-page">
      <div className="account-shell">
        <header className="account-page-header">
          <div>
            <h1>My Account</h1>

            <p>
              View your account information,
              assigned equipment, and directory
              groups.
            </p>
          </div>
        </header>

        {error && (
          <div className="account-alert error">
            <FontAwesomeIcon
              icon="triangle-exclamation"
            />

            <span>{error}</span>
          </div>
        )}

        <div className="account-layout">
          <aside className="account-sidebar">
            <div className="account-avatar">
              {user?.displayName
                ?.charAt(0)
                ?.toUpperCase() ||
                "U"}
            </div>

            <div className="account-sidebar-identity">
              <h2>
                {user?.displayName ||
                  user?.username ||
                  "User"}
              </h2>

              <p>
                {user?.email ||
                  "No email available"}
              </p>
            </div>

            <div className="account-sidebar-stat">
              <span>Role</span>
              <strong>{userRole}</strong>
            </div>

            <div className="account-sidebar-stat">
              <span>
                Assigned Assets
              </span>

              <strong>
                {isLoading
                  ? "--"
                  : assignments.length}
              </strong>
            </div>
          </aside>

          <main className="account-details">
            <section className="account-card account-user-card">
              <header className="account-card-header">
                <div className="account-card-icon">
                  <FontAwesomeIcon
                    icon="user"
                  />
                </div>

                <div>
                  <h2>
                    User Information
                  </h2>

                  <p>
                    Directory information for
                    your account.
                  </p>
                </div>
              </header>

              <div className="account-information-grid">
                <div className="account-information-item">
                  <span>Username</span>

                  <strong>
                    {user?.username ||
                      "Not available"}
                  </strong>
                </div>

                <div className="account-information-item">
                  <span>Display Name</span>

                  <strong>
                    {user?.displayName ||
                      "Not available"}
                  </strong>
                </div>

                <div className="account-information-item">
                  <span>Email</span>

                  <strong>
                    {user?.email ||
                      "Not available"}
                  </strong>
                </div>

                <div className="account-information-item">
                  <span>Manager</span>

                  <strong>
                    {user?.manager ||
                      "Not available"}
                  </strong>
                </div>
              </div>
            </section>

            <div className="account-lower-grid">
              <section className="account-card account-assignments-card">
                <header className="account-card-header">
                  <div className="account-card-icon">
                    <FontAwesomeIcon
                      icon="computer"
                    />
                  </div>

                  <div>
                    <h2>
                      Assigned Equipment
                    </h2>

                    <p>
                      Equipment currently
                      assigned to your account.
                    </p>
                  </div>

                  {!isLoading && (
                    <span className="account-card-count">
                      {
                        assignments.length
                      }
                    </span>
                  )}
                </header>

                {isLoading ? (
                  <div className="account-state">
                    <FontAwesomeIcon
                      icon="spinner"
                      spin
                    />

                    <strong>
                      Loading assignments
                    </strong>

                    <span>
                      Retrieving your assigned
                      equipment.
                    </span>
                  </div>
                ) : assignments.length ===
                  0 ? (
                  <div className="account-state">
                    <FontAwesomeIcon
                      icon="computer"
                    />

                    <strong>
                      No equipment assigned
                    </strong>

                    <span>
                      No IT assets are currently
                      assigned to your account.
                    </span>
                  </div>
                ) : (
                  <div className="account-assignment-list">
                    {assignments.map(
                      asset => (
                        <article
                          key={asset.Id}
                          className="account-assignment-card"
                        >
                          <header className="account-assignment-header">
                            <div className="account-assignment-icon">
                              <FontAwesomeIcon
                                icon="computer"
                              />
                            </div>

                            <div>
                              <h3>
                                {
                                  asset.ASSET_NAME
                                }
                              </h3>

                              <p>
                                {getCategoryName(
                                  asset
                                )}
                              </p>
                            </div>

                            {asset.STATUS_NAME && (
                              <span className="account-assignment-status">
                                {
                                  asset.STATUS_NAME
                                }
                              </span>
                            )}
                          </header>

                          <div className="account-assignment-details">
                            <div>
                              <span>
                                Manufacturer
                              </span>

                              <strong>
                                {getManufacturerName(
                                  asset
                                )}
                              </strong>
                            </div>

                            <div>
                              <span>
                                Model
                              </span>

                              <strong>
                                {getModelName(
                                  asset
                                )}
                              </strong>
                            </div>

                            <div>
                              <span>
                                Serial / Service Tag
                              </span>

                              <strong>
                                {asset
                                  .SERIAL_OR_SERVICE_TAG ||
                                  "Not specified"}
                              </strong>
                            </div>

                            <div>
                              <span>
                                Operating System
                              </span>

                              <strong>
                                {getOperatingSystem(
                                  asset
                                )}
                              </strong>
                            </div>
                          </div>

                          {asset.DESCRIPTION && (
                            <p className="account-assignment-description">
                              {
                                asset.DESCRIPTION
                              }
                            </p>
                          )}
                        </article>
                      )
                    )}
                  </div>
                )}
              </section>

              <section className="account-card account-groups-card">
                <header className="account-card-header">
                  <div className="account-card-icon">
                    <FontAwesomeIcon
                      icon="users"
                    />
                  </div>

                  <div>
                    <h2>
                      Directory Groups
                    </h2>

                    <p>
                      Active Directory groups
                      associated with your
                      account.
                    </p>
                  </div>

                  <span className="account-card-count">
                    {user?.groups?.length ||
                      0}
                  </span>
                </header>

                {user?.groups?.length >
                0 ? (
                  <div className="account-group-list">
                    {user.groups.map(
                      group => (
                        <div
                          key={group}
                          className="account-group-item"
                          title={group}
                        >
                          {getGroupName(group)}
                        </div>
                      )
                    )}
                  </div>
                ) : (
                  <div className="account-state compact">
                    <FontAwesomeIcon
                      icon="users"
                    />

                    <strong>
                      No groups available
                    </strong>
                  </div>
                )}
              </section>
            </div>
          </main>
        </div>
      </div>
    </div>
  );
}

export default Account;