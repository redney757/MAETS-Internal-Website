import {
  useCallback,
  useEffect,
  useMemo,
  useState
} from "react";

import {
  FontAwesomeIcon
} from "@fortawesome/react-fontawesome";

import ITModuleLayout
  from "./ITModuleLayout.jsx";

import api
  from "../../API/api.js";

import "../../Design/ITAssets.css";

const EMPTY_ASSET = {
  assetName: "",
  categoryId: "",
  statusId: "",
  manufacturerId: "",
  modelId: "",
  serialOrServiceTag: "",
  description: "",

  assignedUserId: "",
  departmentId: "",
  locationId: "",

  vendorId: "",
  purchaseDate: "",
  purchaseCost: "",
  purchaseOrderNumber: "",
  warrantyStartDate: "",
  warrantyEndDate: "",
  expectedReplacementDate: "",
  retiredDate: "",

  ipAssignmentType:
    "NOT_APPLICABLE",

  ipAddress: "",
  macAddress: "",

  operatingSystemId: "",
  operatingSystemVersionId: "",

  notes: ""
};

const EMPTY_LOOKUPS = {
  categories: [],
  statuses: [],
  users: [],
  departments: [],
  locations: [],
  vendors: [],
  manufacturers: [],
  models: [],
  operatingSystems: [],
  operatingSystemVersions: []
};

function formatDateForInput(value) {
  if (!value) {
    return "";
  }

  const parsed = new Date(value);

  if (Number.isNaN(parsed.getTime())) {
    return "";
  }

  return parsed
    .toISOString()
    .slice(0, 10);
}

function assetToForm(asset) {
  return {
    assetName:
      asset.ASSET_NAME || "",

    categoryId:
      asset.CATEGORY_ID || "",

    statusId:
      asset.STATUS_ID || "",

    manufacturerId:
      asset.MANUFACTURER_ID || "",

    modelId:
      asset.MODEL_ID || "",

    serialOrServiceTag:
      asset.SERIAL_OR_SERVICE_TAG || "",

    description:
      asset.DESCRIPTION || "",

    assignedUserId:
      asset.ASSIGNED_USER_ID || "",

    departmentId:
      asset.DEPARTMENT_ID || "",

    locationId:
      asset.LOCATION_ID || "",

    vendorId:
      asset.VENDOR_ID || "",

    purchaseDate:
      formatDateForInput(
        asset.PURCHASE_DATE
      ),

    purchaseCost:
      asset.PURCHASE_COST ?? "",

    purchaseOrderNumber:
      asset.PURCHASE_ORDER_NUMBER || "",

    warrantyStartDate:
      formatDateForInput(
        asset.WARRANTY_START_DATE
      ),

    warrantyEndDate:
      formatDateForInput(
        asset.WARRANTY_END_DATE
      ),

    expectedReplacementDate:
      formatDateForInput(
        asset.EXPECTED_REPLACEMENT_DATE
      ),

    retiredDate:
      formatDateForInput(
        asset.RETIRED_DATE
      ),

    ipAssignmentType:
      asset.IP_ASSIGNMENT_TYPE ||
      "NOT_APPLICABLE",

    ipAddress:
      asset.IP_ADDRESS || "",

    macAddress:
      asset.MAC_ADDRESS || "",

    operatingSystemId:
      asset.OPERATING_SYSTEM_ID || "",

    operatingSystemVersionId:
      asset.OPERATING_SYSTEM_VERSION_ID ||
      "",

    notes:
      asset.NOTES || ""
  };
}

function ITAssets({
  department,
  module
}) {
  const [assets, setAssets] =
    useState([]);

  const [lookups, setLookups] =
    useState(EMPTY_LOOKUPS);

  const [search, setSearch] =
    useState("");

  const [
    categoryFilter,
    setCategoryFilter
  ] = useState("");

  const [
    statusFilter,
    setStatusFilter
  ] = useState("");

  const [form, setForm] =
    useState(EMPTY_ASSET);

  const [
    editingAssetId,
    setEditingAssetId
  ] = useState(null);

  const [
    isEditorOpen,
    setIsEditorOpen
  ] = useState(false);


  const [
    purchaseSectionOpen,
    setPurchaseSectionOpen
  ] = useState(false);

  const [
    systemSectionOpen,
    setSystemSectionOpen
  ] = useState(true);

  const [
    resolvedAddresses,
    setResolvedAddresses
  ] = useState([]);

  const [
    isResolving,
    setIsResolving
  ] = useState(false);

  const [isLoading, setIsLoading] =
    useState(true);

  const [isSaving, setIsSaving] =
    useState(false);

  const [pageError, setPageError] =
  useState("");

const [pageMessage, setPageMessage] =
  useState("");

const [editorError, setEditorError] =
  useState("");

const [editorMessage, setEditorMessage] =
  useState("");

  const fetchLookups = useCallback(
    async () => {
      const response = await api.get(
        "/api/information-technology/assets/lookups"
      );

      setLookups({
        ...EMPTY_LOOKUPS,
        ...(response.data?.data || {})
      });
    },
    []
  );

  const fetchAssets = useCallback(
  async () => {
    try {
      setIsLoading(true);
      setPageError("");

      const response = await api.get(
        "/api/information-technology/assets",
        {
          params: {
            search:
              search.trim() ||
              undefined,

            categoryId:
              categoryFilter ||
              undefined,

            statusId:
              statusFilter ||
              undefined
          }
        }
      );

      setAssets(
        Array.isArray(
          response.data?.data
        )
          ? response.data.data
          : []
      );
    } catch (requestError) {
      console.error(
        "Failed to load assets:",
        requestError
      );

      setPageError(
        requestError.response
          ?.data?.message ||
        "Failed to load assets."
      );

      setAssets([]);
    } finally {
      setIsLoading(false);
    }
  },
  [
    search,
    categoryFilter,
    statusFilter
  ]
);

 useEffect(() => {
  fetchLookups().catch(error => {
    console.error(
      "Failed to load asset lookups:",
      error
    );

    setPageError(
      "Failed to load asset options."
    );
  });
}, [fetchLookups]);

  useEffect(() => {
    const timeout =
      window.setTimeout(
        fetchAssets,
        250
      );

    return () =>
      window.clearTimeout(timeout);
  }, [fetchAssets]);

  const assignedStatus =
    useMemo(
      () =>
        lookups.statuses.find(
          status =>
            status.STATUS_CODE ===
            "ASSIGNED"
        ),
      [lookups.statuses]
    );

  const availableStatus =
    useMemo(
      () =>
        lookups.statuses.find(
          status =>
            status.STATUS_CODE ===
            "AVAILABLE"
        ),
      [lookups.statuses]
    );
    const selectedStatus =
  useMemo(() => {
    return lookups.statuses.find(
      status =>
        String(status.Id) ===
        String(form.statusId)
    );
  }, [
    lookups.statuses,
    form.statusId
  ]);

const assignmentRequired =
  selectedStatus?.STATUS_CODE ===
  "ASSIGNED";

  const filteredModels =
    useMemo(
      () =>
        lookups.models.filter(
          model =>
            String(
              model.MANUFACTURER_ID
            ) ===
            String(
              form.manufacturerId
            )
        ),
      [
        lookups.models,
        form.manufacturerId
      ]
    );

  const filteredVersions =
    useMemo(
      () =>
        lookups
          .operatingSystemVersions
          .filter(
            version =>
              String(
                version
                  .OPERATING_SYSTEM_ID
              ) ===
              String(
                form.operatingSystemId
              )
          ),
      [
        lookups
          .operatingSystemVersions,
        form.operatingSystemId
      ]
    );

  function updateForm(
    field,
    value
  ) {
    setForm(current => ({
      ...current,
      [field]: value
    }));
  }

 function openCreateAsset() {
  setEditingAssetId(null);

  setForm({
    ...EMPTY_ASSET,
    statusId:
      availableStatus?.Id || ""
  });

  setResolvedAddresses([]);
  setPurchaseSectionOpen(false);
  setSystemSectionOpen(true);

  setEditorError("");
  setEditorMessage("");

  setIsEditorOpen(true);
}

  function openEditAsset(asset) {
  setEditingAssetId(asset.Id);
  setForm(assetToForm(asset));

  setPurchaseSectionOpen(
    Boolean(
      asset.VENDOR_ID ||
      asset.PURCHASE_DATE ||
      asset.PURCHASE_COST ||
      asset.PURCHASE_ORDER_NUMBER ||
      asset.WARRANTY_START_DATE ||
      asset.WARRANTY_END_DATE ||
      asset.EXPECTED_REPLACEMENT_DATE
    )
  );

  setSystemSectionOpen(true);
  setResolvedAddresses([]);

  setEditorError("");
  setEditorMessage("");

  setIsEditorOpen(true);
}

  function closeEditor() {
    if (isSaving) {
      return;
    }

    setIsEditorOpen(false);
    setEditingAssetId(null);
    setForm(EMPTY_ASSET);
    setResolvedAddresses([]);
  }

  function handleManufacturerChange(
    value
  ) {
    setForm(current => ({
      ...current,
      manufacturerId: value,
      modelId: ""
    }));
  }

  function handleOperatingSystemChange(
    value
  ) {
    setForm(current => ({
      ...current,
      operatingSystemId: value,
      operatingSystemVersionId: ""
    }));
  }

  function handleAssignedUserChange(
  value
) {
  setForm(current => ({
    ...current,

    assignedUserId: value,

    statusId:
      value
        ? assignedStatus?.Id ||
          current.statusId
        : String(current.statusId) ===
          String(assignedStatus?.Id)
          ? availableStatus?.Id || ""
          : current.statusId
  }));

  setEditorError("");
}

  function handleStatusChange(value) {
  const newStatus =
    lookups.statuses.find(
      status =>
        String(status.Id) ===
        String(value)
    );

  const isAssignedStatus =
    newStatus?.STATUS_CODE ===
    "ASSIGNED";

  setForm(current => ({
    ...current,
    statusId: value,
    assignedUserId:
      isAssignedStatus
        ? current.assignedUserId
        : ""
  }));

  setEditorError(
    isAssignedStatus &&
    !form.assignedUserId
      ? "Select the user who this asset is assigned to."
      : ""
  );
}

  function handleIpAssignmentChange(
    value
  ) {
    setForm(current => ({
      ...current,

      ipAssignmentType:
        value,

      ipAddress:
        value === "STATIC"
          ? current.ipAddress
          : ""
    }));

    setResolvedAddresses([]);
  }

  function selectedLookup(type) {
    if (type === "manufacturer") {
      return lookups.manufacturers.find(
        item => String(item.Id) === String(form.manufacturerId)
      );
    }

    if (type === "model") {
      return lookups.models.find(
        item => String(item.Id) === String(form.modelId)
      );
    }

    if (type === "operatingSystem") {
      return lookups.operatingSystems.find(
        item => String(item.Id) === String(form.operatingSystemId)
      );
    }

    return lookups.operatingSystemVersions.find(
      item => String(item.Id) === String(form.operatingSystemVersionId)
    );
  }

  async function addLookup(type) {
    try {
      setEditorError("");
      setEditorMessage("");
      let response;

      if (type === "manufacturer") {
        const name = window.prompt("Manufacturer name:");
        if (!name?.trim()) return;

        response = await api.post(
          "/api/information-technology/assets/lookups/manufacturers",
          { name }
        );

        const created = response.data.data;
        await fetchLookups();
        setForm(current => ({
          ...current,
          manufacturerId: created.Id,
          modelId: ""
        }));
      }

      if (type === "model") {
        if (!form.manufacturerId) {
          setEditorError("Select a manufacturer before adding a model.");
          return;
        }

        const name = window.prompt("Model name:");
        if (!name?.trim()) return;

        response = await api.post(
          "/api/information-technology/assets/lookups/models",
          {
            manufacturerId: form.manufacturerId,
            name
          }
        );

        const created = response.data.data;
        await fetchLookups();
        setForm(current => ({
          ...current,
          modelId: created.Id
        }));
      }

      if (type === "operatingSystem") {
        const name = window.prompt("Operating system name:");
        if (!name?.trim()) return;

        const platform = window.prompt(
          "Platform (optional, for example Windows or Linux):"
        );

        response = await api.post(
          "/api/information-technology/assets/lookups/operating-systems",
          { name, platform }
        );

        const created = response.data.data;
        await fetchLookups();
        setForm(current => ({
          ...current,
          operatingSystemId: created.Id,
          operatingSystemVersionId: ""
        }));
      }

      if (type === "operatingSystemVersion") {
        if (!form.operatingSystemId) {
          setEditorError("Select an operating system before adding a version.");
          return;
        }

        const versionName = window.prompt("Operating system version:");
        if (!versionName?.trim()) return;

        const buildNumber = window.prompt("Build number (optional):");

        response = await api.post(
          "/api/information-technology/assets/lookups/operating-system-versions",
          {
            operatingSystemId: form.operatingSystemId,
            versionName,
            buildNumber
          }
        );

        const created = response.data.data;
        await fetchLookups();
        setForm(current => ({
          ...current,
          operatingSystemVersionId: created.Id
        }));
      }

      setEditorMessage(response?.data?.message || "Value added successfully.");
    } catch (requestError) {
      setEditorError(
        requestError.response?.data?.message ||
        "Failed to add the value."
      );
    }
  }

  async function editLookup(type) {
    const selected = selectedLookup(type);
    if (!selected) return;

    try {
      setEditorError("");
      setEditorMessage("");
      let response;

      if (type === "manufacturer") {
        const name = window.prompt(
          "Manufacturer name:",
          selected.MANUFACTURER_NAME
        );
        if (!name?.trim()) return;

        response = await api.put(
          `/api/information-technology/assets/lookups/manufacturers/${selected.Id}`,
          { name }
        );
      }

      if (type === "model") {
        const name = window.prompt("Model name:", selected.MODEL_NAME);
        if (!name?.trim()) return;

        response = await api.put(
          `/api/information-technology/assets/lookups/models/${selected.Id}`,
          {
            manufacturerId: form.manufacturerId,
            name
          }
        );
      }

      if (type === "operatingSystem") {
        const name = window.prompt(
          "Operating system name:",
          selected.OS_NAME
        );
        if (!name?.trim()) return;

        const platform = window.prompt(
          "Platform:",
          selected.PLATFORM || ""
        );

        response = await api.put(
          `/api/information-technology/assets/lookups/operating-systems/${selected.Id}`,
          { name, platform }
        );
      }

      if (type === "operatingSystemVersion") {
        const versionName = window.prompt(
          "Operating system version:",
          selected.VERSION_NAME
        );
        if (!versionName?.trim()) return;

        const buildNumber = window.prompt(
          "Build number:",
          selected.BUILD_NUMBER || ""
        );

        response = await api.put(
          `/api/information-technology/assets/lookups/operating-system-versions/${selected.Id}`,
          {
            operatingSystemId: form.operatingSystemId,
            versionName,
            buildNumber
          }
        );
      }

      await fetchLookups();
      setEditorMessage(response?.data?.message || "Value updated successfully.");
    } catch (requestError) {
      setEditorError(
        requestError.response?.data?.message ||
        "Failed to update the value."
      );
    }
  }

  async function removeLookup(type) {
    const selected = selectedLookup(type);
    if (!selected) return;

    const label =
      selected.MANUFACTURER_NAME ||
      selected.MODEL_NAME ||
      selected.OS_NAME ||
      selected.VERSION_NAME;

    if (!window.confirm(`Delete "${label}"?\n\nThis cannot be undone.`)) {
      return;
    }

    const urls = {
      manufacturer:
        `/api/information-technology/assets/lookups/manufacturers/${selected.Id}`,
      model:
        `/api/information-technology/assets/lookups/models/${selected.Id}`,
      operatingSystem:
        `/api/information-technology/assets/lookups/operating-systems/${selected.Id}`,
      operatingSystemVersion:
        `/api/information-technology/assets/lookups/operating-system-versions/${selected.Id}`
    };

    try {
      setEditorError("");
      setEditorMessage("");
      const response = await api.delete(urls[type]);
      await fetchLookups();

      if (type === "manufacturer") {
        setForm(current => ({
          ...current,
          manufacturerId: "",
          modelId: ""
        }));
      } else if (type === "model") {
        updateForm("modelId", "");
      } else if (type === "operatingSystem") {
        setForm(current => ({
          ...current,
          operatingSystemId: "",
          operatingSystemVersionId: ""
        }));
      } else {
        updateForm("operatingSystemVersionId", "");
      }

      setEditorMessage(response.data?.message || "Value deleted successfully.");
    } catch (requestError) {
      setEditorError(
        requestError.response?.data?.message ||
        "Failed to delete the value."
      );
    }
  }

  async function resolveDynamicIp() {
  if (!editingAssetId) {
    return;
  }

  try {
    setIsResolving(true);
    setEditorError("");
    setEditorMessage("");

    const response = await api.get(
      `/api/information-technology/assets/${editingAssetId}/resolve-ip`
    );

    setResolvedAddresses(
      response.data?.addresses || []
    );
  } catch (requestError) {
    console.error(
      "Failed to resolve asset:",
      requestError
    );

    setResolvedAddresses([]);

    setEditorError(
      requestError.response
        ?.data?.message ||
      "Failed to resolve the asset name."
    );
  } finally {
    setIsResolving(false);
  }
}

  async function saveAsset(event) {
  event.preventDefault();

  if (
    assignmentRequired &&
    !form.assignedUserId
  ) {
    setEditorError(
      "Assigned User is required when the asset status is Assigned."
    );

    return;
  }

  if (
    form.assignedUserId &&
    selectedStatus?.STATUS_CODE !==
      "ASSIGNED"
  ) {
    setEditorError(
      "An asset with an assigned user must have the Assigned status."
    );

    return;
  }

  try {
    setIsSaving(true);
    setEditorError("");
    setEditorMessage("");

    if (editingAssetId) {
      const response = await api.put(
        `/api/information-technology/assets/${editingAssetId}`,
        form
      );

      setPageMessage(
        response.data?.message ||
        "Asset updated successfully."
      );
    } else {
      const response = await api.post(
        "/api/information-technology/assets",
        form
      );

      setPageMessage(
        response.data?.message ||
        "Asset created successfully."
      );
    }

    setIsEditorOpen(false);
    setEditingAssetId(null);
    setForm(EMPTY_ASSET);

    await fetchAssets();
  } catch (requestError) {
    console.error(
      "Failed to save asset:",
      requestError
    );

    setEditorError(
      requestError.response
        ?.data?.message ||
      "Failed to save the asset."
    );
  } finally {
    setIsSaving(false);
  }
}

  async function deleteAsset(asset) {
  const confirmed =
    window.confirm(
      `Delete ${asset.ASSET_NAME}?`
    );

  if (!confirmed) {
    return;
  }

  try {
    setPageError("");
    setPageMessage("");

    await api.delete(
      `/api/information-technology/assets/${asset.Id}`
    );

    setPageMessage(
      "Asset deleted successfully."
    );

    await fetchAssets();
  } catch (requestError) {
    console.error(
      "Failed to delete asset:",
      requestError
    );

    setPageError(
      requestError.response
        ?.data?.message ||
      "Failed to delete the asset."
    );
  }
}

  return (
    <div className="content it-assets-page">
      <ITModuleLayout
        department={department}
        module={module}
      >
        <section className="it-assets-toolbar">
          <div className="it-assets-search">
            <FontAwesomeIcon
              icon="magnifying-glass"
            />

            <input
              type="search"
              value={search}
              onChange={event =>
                setSearch(
                  event.target.value
                )
              }
              placeholder="Search asset name, serial or service tag, manufacturer, model, or assigned user..."
            />
          </div>

          <select
            value={categoryFilter}
            onChange={event =>
              setCategoryFilter(
                event.target.value
              )
            }
            aria-label="Filter by category"
          >
            <option value="">
              All categories
            </option>

            {lookups.categories.map(
              category => (
                <option
                  key={category.Id}
                  value={category.Id}
                >
                  {
                    category
                      .CATEGORY_NAME
                  }
                </option>
              )
            )}
          </select>

          <select
            value={statusFilter}
            onChange={event =>
              setStatusFilter(
                event.target.value
              )
            }
            aria-label="Filter by status"
          >
            <option value="">
              All statuses
            </option>

            {lookups.statuses.map(
              status => (
                <option
                  key={status.Id}
                  value={status.Id}
                >
                  {
                    status.STATUS_NAME
                  }
                </option>
              )
            )}
          </select>


          <button
            type="button"
            className="it-assets-primary-button"
            onClick={openCreateAsset}
          >
            <FontAwesomeIcon
              icon="plus"
            />

            <span>
              Create Asset
            </span>
          </button>
        </section>

        {pageError && (
  <div className="it-assets-alert error">
    <FontAwesomeIcon
      icon="triangle-exclamation"
    />

    <span>{pageError}</span>
  </div>
)}

{pageMessage && (
  <div className="it-assets-alert success">
    <FontAwesomeIcon
      icon="circle-check"
    />

    <span>{pageMessage}</span>
  </div>
)}

        <section className="it-assets-list-panel">
          <header className="it-assets-list-header">
            <div>
              <h2>Assets</h2>

              <span>
                {assets.length} total
              </span>
            </div>
          </header>

          {isLoading ? (
            <div className="it-assets-state">
              Loading assets...
            </div>
          ) : assets.length === 0 ? (
            <div className="it-assets-state">
              <FontAwesomeIcon
                icon="computer"
              />

              <strong>
                No assets found
              </strong>

              <span>
                Create the first asset or
                adjust the current filters.
              </span>
            </div>
          ) : (
            <div className="it-assets-table-wrapper">
              <table className="it-assets-table">
                <thead>
                  <tr>
  <th>Asset Name</th>
  <th>Category</th>
  <th>Status</th>
  <th>
    Manufacturer / Model
  </th>
  <th>
    Serial / Service Tag
  </th>
  <th>Operating System</th>
  <th>Assigned User</th>
  <th>Location</th>
  <th aria-label="Actions" />
</tr>
                </thead>

                <tbody>
                  {assets.map(asset => (
                    <tr key={asset.Id}>
                      <td>
                        <button
                          type="button"
                          className="it-assets-name-button"
                          onClick={() =>
                            openEditAsset(
                              asset
                            )
                          }
                        >
                          {
                            asset
                              .ASSET_NAME
                          }
                        </button>
                      </td>

                      <td>
                        {
                          asset
                            .CATEGORY_NAME
                        }
                      </td>

                      <td>
                        <span className="it-assets-status">
                          {
                            asset
                              .STATUS_NAME
                          }
                        </span>
                      </td>

                      <td>
                        {
                          asset
                            .MANUFACTURER_NAME
                        }{" "}
                        {
                          asset
                            .MODEL_NAME
                        }
                      </td>

                      <td>
  {
    asset
      .SERIAL_OR_SERVICE_TAG
  }
</td>

<td>
  {asset.OS_NAME ? (
    <>
      {asset.OS_NAME}

      {asset.OS_VERSION_NAME
        ? ` ${asset.OS_VERSION_NAME}`
        : ""}
    </>
  ) : (
    "—"
  )}
</td>

<td>
  {
    asset
      .ASSIGNED_DISPLAY_NAME ||
    asset
      .ASSIGNED_USERNAME ||
    "Unassigned"
  }
</td>

                      <td>
                        {
                          asset
                            .LOCATION_NAME ||
                          "—"
                        }
                      </td>

                      <td>
                        <div className="it-assets-row-actions">
                          <button
                            type="button"
                            onClick={() =>
                              openEditAsset(
                                asset
                              )
                            }
                            title="Edit asset"
                          >
                            <FontAwesomeIcon
                              icon="pen"
                            />
                          </button>

                          <button
                            type="button"
                            className="danger"
                            onClick={() =>
                              deleteAsset(
                                asset
                              )
                            }
                            title="Delete asset"
                          >
                            <FontAwesomeIcon
                              icon="trash"
                            />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {isEditorOpen && (
          <div
            className="it-assets-modal-backdrop"
            onMouseDown={event => {
              if (
                event.target ===
                event.currentTarget
              ) {
                closeEditor();
              }
            }}
          >
            <div className="it-assets-modal">
              <header className="it-assets-modal-header">
                <div>
                  <h2>
                    {editingAssetId
                      ? "Edit Asset"
                      : "Create Asset"}
                  </h2>

                  <p>
                    Controlled lists keep
                    repeated asset information
                    consistent.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={closeEditor}
                  aria-label="Close editor"
                >
                  <FontAwesomeIcon
                    icon="xmark"
                  />
                </button>
              </header>
                      {editorError && (
  <div className="it-assets-modal-alert error">
    <FontAwesomeIcon
      icon="triangle-exclamation"
    />

    <span>{editorError}</span>
  </div>
)}

{editorMessage && (
  <div className="it-assets-modal-alert success">
    <FontAwesomeIcon
      icon="circle-check"
    />

    <span>{editorMessage}</span>
  </div>
)}
              <form
                className="it-assets-form"
                onSubmit={saveAsset}
              >
                <section className="it-assets-form-section">
                  <h3>
                    Asset Information
                  </h3>

                  <div className="it-assets-form-grid">
                    <label>
                      <span>
                        Asset Name *
                      </span>

                      <input
                        value={
                          form.assetName
                        }
                        onChange={event =>
                          updateForm(
                            "assetName",
                            event.target
                              .value
                          )
                        }
                        required
                      />
                    </label>

                    <label>
                      <span>
                        Category *
                      </span>

                      <select
                        value={
                          form.categoryId
                        }
                        onChange={event =>
                          updateForm(
                            "categoryId",
                            event.target
                              .value
                          )
                        }
                        required
                      >
                        <option value="">
                          Select category
                        </option>

                        {lookups.categories.map(
                          category => (
                            <option
                              key={
                                category.Id
                              }
                              value={
                                category.Id
                              }
                            >
                              {
                                category
                                  .CATEGORY_NAME
                              }
                            </option>
                          )
                        )}
                      </select>
                    </label>

                    <label>
                      <span>Status *</span>

                      <select
                        value={
                          form.statusId
                        }
                        onChange={event =>
                          handleStatusChange(
                            event.target
                              .value
                          )
                        }
                        required
                      >
                        <option value="">
                          Select status
                        </option>

                        {lookups.statuses.map(
                          status => (
                            <option
                              key={
                                status.Id
                              }
                              value={
                                status.Id
                              }
                            >
                              {
                                status
                                  .STATUS_NAME
                              }
                            </option>
                          )
                        )}
                      </select>
                    </label>

                    <InlineLookupField
                      label="Manufacturer *"
                      value={form.manufacturerId}
                      onChange={handleManufacturerChange}
                      options={lookups.manufacturers}
                      optionLabel="MANUFACTURER_NAME"
                      required
                      onAdd={() => addLookup("manufacturer")}
                      onEdit={() => editLookup("manufacturer")}
                      onDelete={() => removeLookup("manufacturer")}
                    />

                    <InlineLookupField
                      label="Model *"
                      value={form.modelId}
                      onChange={value => updateForm("modelId", value)}
                      options={filteredModels}
                      optionLabel="MODEL_NAME"
                      required
                      disabled={!form.manufacturerId}
                      onAdd={() => addLookup("model")}
                      onEdit={() => editLookup("model")}
                      onDelete={() => removeLookup("model")}
                    />

                    <label>
                      <span>
                        Serial Number /
                        Service Tag *
                      </span>

                      <input
                        value={
                          form
                            .serialOrServiceTag
                        }
                        onChange={event =>
                          updateForm(
                            "serialOrServiceTag",
                            event.target
                              .value
                          )
                        }
                        required
                      />
                    </label>

                    <label className="full-width">
  <span>
    Description
  </span>

  <textarea
    rows="3"
    value={
      form.description
    }
    onChange={event =>
      updateForm(
        "description",
        event.target.value
      )
    }
    placeholder="Optional asset description..."
  />
</label>
                  </div>
                </section>

                <section className="it-assets-form-section">
                  <h3>
                    Assignment and Location
                  </h3>

                  <div className="it-assets-form-grid">
                    <label
  className={
    assignmentRequired &&
    !form.assignedUserId
      ? "it-assets-field-required"
      : ""
  }
>
  <span>
    Assigned User
    {assignmentRequired ? " *" : ""}
  </span>

  <select
    value={form.assignedUserId}
    onChange={event =>
      handleAssignedUserChange(
        event.target.value
      )
    }
    required={assignmentRequired}
  >
    <option value="">
      {assignmentRequired
        ? "Select assigned user"
        : "Unassigned"}
    </option>

    {lookups.users.map(user => (
      <option
        key={user.Id}
        value={user.Id}
      >
        {user.DISPLAY_NAME ||
          user.AD_USERNAME}
      </option>
    ))}
  </select>

  {assignmentRequired &&
    !form.assignedUserId && (
      <small className="it-assets-field-help error">
        A user must be selected for
        an assigned asset.
      </small>
    )}
</label>

                    <label>
                      <span>
                        Department
                      </span>

                      <select
                        value={
                          form.departmentId
                        }
                        onChange={event =>
                          updateForm(
                            "departmentId",
                            event.target
                              .value
                          )
                        }
                      >
                        <option value="">
                          No department
                        </option>

                        {lookups.departments.map(
                          departmentItem => (
                            <option
                              key={
                                departmentItem.Id
                              }
                              value={
                                departmentItem.Id
                              }
                            >
                              {
                                departmentItem
                                  .DEPARTMENT_NAME
                              }
                            </option>
                          )
                        )}
                      </select>
                    </label>

                    <label>
                      <span>Location</span>

                      <select
                        value={
                          form.locationId
                        }
                        onChange={event =>
                          updateForm(
                            "locationId",
                            event.target
                              .value
                          )
                        }
                      >
                        <option value="">
                          No location
                        </option>

                        {lookups.locations.map(
                          location => (
                            <option
                              key={
                                location.Id
                              }
                              value={
                                location.Id
                              }
                            >
                              {
                                location
                                  .LOCATION_NAME
                              }
                            </option>
                          )
                        )}
                      </select>
                    </label>
                  </div>
                </section>

                <section className="it-assets-collapsible-section">
                  <button
                    type="button"
                    className="it-assets-section-toggle"
                    onClick={() =>
                      setPurchaseSectionOpen(
                        current =>
                          !current
                      )
                    }
                  >
                    <span>
                      Purchase and Warranty
                    </span>

                    <FontAwesomeIcon
                      icon={
                        purchaseSectionOpen
                          ? "chevron-up"
                          : "chevron-down"
                      }
                    />
                  </button>

                  {purchaseSectionOpen && (
                    <div className="it-assets-form-grid">
                      <label>
                        <span>Vendor</span>

                        <select
                          value={
                            form.vendorId
                          }
                          onChange={event =>
                            updateForm(
                              "vendorId",
                              event.target
                                .value
                            )
                          }
                        >
                          <option value="">
                            No vendor
                          </option>

                          {lookups.vendors.map(
                            vendor => (
                              <option
                                key={
                                  vendor.Id
                                }
                                value={
                                  vendor.Id
                                }
                              >
                                {
                                  vendor
                                    .VENDOR_NAME
                                }
                              </option>
                            )
                          )}
                        </select>
                      </label>

                      <label>
                        <span>
                          Purchase Date
                        </span>

                        <input
                          type="date"
                          value={
                            form.purchaseDate
                          }
                          onChange={event =>
                            updateForm(
                              "purchaseDate",
                              event.target
                                .value
                            )
                          }
                        />
                      </label>

                      <label>
                        <span>
                          Purchase Cost
                        </span>

                        <input
                          type="number"
                          min="0"
                          step="0.01"
                          value={
                            form.purchaseCost
                          }
                          onChange={event =>
                            updateForm(
                              "purchaseCost",
                              event.target
                                .value
                            )
                          }
                        />
                      </label>

                      <label>
                        <span>
                          Purchase Order
                          Number
                        </span>

                        <input
                          value={
                            form
                              .purchaseOrderNumber
                          }
                          onChange={event =>
                            updateForm(
                              "purchaseOrderNumber",
                              event.target
                                .value
                            )
                          }
                        />
                      </label>

                      <label>
                        <span>
                          Warranty Start
                        </span>

                        <input
                          type="date"
                          value={
                            form
                              .warrantyStartDate
                          }
                          onChange={event =>
                            updateForm(
                              "warrantyStartDate",
                              event.target
                                .value
                            )
                          }
                        />
                      </label>

                      <label>
                        <span>
                          Warranty End
                        </span>

                        <input
                          type="date"
                          value={
                            form
                              .warrantyEndDate
                          }
                          onChange={event =>
                            updateForm(
                              "warrantyEndDate",
                              event.target
                                .value
                            )
                          }
                        />
                      </label>

                      <label>
                        <span>
                          Expected Replacement
                          Date
                        </span>

                        <input
                          type="date"
                          value={
                            form
                              .expectedReplacementDate
                          }
                          onChange={event =>
                            updateForm(
                              "expectedReplacementDate",
                              event.target
                                .value
                            )
                          }
                        />
                      </label>
                    </div>
                  )}
                </section>

                <section className="it-assets-collapsible-section">
                  <button
                    type="button"
                    className="it-assets-section-toggle"
                    onClick={() =>
                      setSystemSectionOpen(
                        current =>
                          !current
                      )
                    }
                  >
                    <span>
                      System Information
                    </span>

                    <FontAwesomeIcon
                      icon={
                        systemSectionOpen
                          ? "chevron-up"
                          : "chevron-down"
                      }
                    />
                  </button>

                  {systemSectionOpen && (
                    <div className="it-assets-form-grid">
                      <label>
                        <span>
                          IP Assignment
                        </span>

                        <select
                          value={
                            form
                              .ipAssignmentType
                          }
                          onChange={event =>
                            handleIpAssignmentChange(
                              event.target
                                .value
                            )
                          }
                        >
                          <option value="NOT_APPLICABLE">
                            Not Applicable
                          </option>

                          <option value="DYNAMIC">
                            Dynamic
                          </option>

                          <option value="STATIC">
                            Static
                          </option>
                        </select>
                      </label>

                      {form.ipAssignmentType ===
                        "STATIC" && (
                        <label>
                          <span>
                            Static IP Address *
                          </span>

                          <input
                            value={
                              form.ipAddress
                            }
                            onChange={event =>
                              updateForm(
                                "ipAddress",
                                event.target
                                  .value
                              )
                            }
                            required
                          />
                        </label>
                      )}

                      {form.ipAssignmentType ===
                        "DYNAMIC" &&
                        editingAssetId && (
                        <div className="it-assets-resolved-ip">
                          <span>
                            Current Resolved IP
                          </span>

                          <strong>
                            {resolvedAddresses
                              .length
                              ? resolvedAddresses.join(
                                  ", "
                                )
                              : "Not queried"}
                          </strong>

                          <button
                            type="button"
                            onClick={
                              resolveDynamicIp
                            }
                            disabled={
                              isResolving
                            }
                          >
                            {isResolving
                              ? "Resolving..."
                              : "Resolve"}
                          </button>
                        </div>
                      )}

                      <label>
                        <span>
                          MAC Address
                        </span>

                        <input
                          value={
                            form.macAddress
                          }
                          onChange={event =>
                            updateForm(
                              "macAddress",
                              event.target
                                .value
                            )
                          }
                        />
                      </label>

                      <InlineLookupField
                        label="Operating System"
                        value={form.operatingSystemId}
                        onChange={handleOperatingSystemChange}
                        options={lookups.operatingSystems}
                        optionLabel="OS_NAME"
                        allowEmpty
                        emptyLabel="No operating system"
                        onAdd={() => addLookup("operatingSystem")}
                        onEdit={() => editLookup("operatingSystem")}
                        onDelete={() => removeLookup("operatingSystem")}
                      />

                      <InlineLookupField
                        label="Operating System Version"
                        value={form.operatingSystemVersionId}
                        onChange={value =>
                          updateForm("operatingSystemVersionId", value)
                        }
                        options={filteredVersions}
                        optionLabel="VERSION_NAME"
                        allowEmpty
                        emptyLabel="No version"
                        disabled={!form.operatingSystemId}
                        onAdd={() => addLookup("operatingSystemVersion")}
                        onEdit={() => editLookup("operatingSystemVersion")}
                        onDelete={() => removeLookup("operatingSystemVersion")}
                      />

                      <label className="full-width">
                        <span>Notes</span>

                        <textarea
                          rows="4"
                          value={form.notes}
                          onChange={event =>
                            updateForm(
                              "notes",
                              event.target
                                .value
                            )
                          }
                        />
                      </label>
                    </div>
                  )}
                </section>

                <footer className="it-assets-form-actions">
                  <button
                    type="button"
                    className="secondary"
                    onClick={closeEditor}
                    disabled={isSaving}
                  >
                    Cancel
                  </button>

                  <button
                    type="submit"
                    className="primary"
                    disabled={isSaving}
                  >
                    {isSaving
                      ? "Saving..."
                      : editingAssetId
                        ? "Save Changes"
                        : "Create Asset"}
                  </button>
                </footer>
              </form>
            </div>
          </div>
        )}

      </ITModuleLayout>
    </div>
  );
}



function InlineLookupField({
  label,
  value,
  onChange,
  options,
  optionLabel,
  required = false,
  disabled = false,
  allowEmpty = false,
  emptyLabel = "Select an option",
  onAdd,
  onEdit,
  onDelete
}) {
  const hasSelection = Boolean(value);

  return (
    <label className="it-assets-inline-lookup-label">
      <span>{label}</span>

      <div className="it-assets-inline-lookup">
        <select
          value={value}
          onChange={event => onChange(event.target.value)}
          required={required}
          disabled={disabled}
        >
          <option value="">
            {allowEmpty ? emptyLabel : "Select an option"}
          </option>

          {options.map(option => (
            <option key={option.Id} value={option.Id}>
              {option[optionLabel]}
            </option>
          ))}
        </select>

        <div className="it-assets-inline-lookup-actions">
          <button
            type="button"
            onClick={onAdd}
            disabled={disabled}
            title="Add new"
          >
            <FontAwesomeIcon icon="plus" />
          </button>

          <button
            type="button"
            onClick={onEdit}
            disabled={disabled || !hasSelection}
            title="Edit selected"
          >
            <FontAwesomeIcon icon="pen" />
          </button>

          <button
            type="button"
            className="danger"
            onClick={onDelete}
            disabled={disabled || !hasSelection}
            title="Delete selected"
          >
            <FontAwesomeIcon icon="trash" />
          </button>
        </div>
      </div>
    </label>
  );
}

export default ITAssets;