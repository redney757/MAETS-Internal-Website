import {
  useMemo
} from "react";

import {
  Navigate,
  useParams
} from "react-router-dom";

import departments
  from "../assets/departments.js";

import informationTechnologyModules
  from "../assets/informationTechnologyModules.js";

import ITAssets
  from "./IT Management/ITAssets.jsx";

import ITModuleLayout
  from "./IT Management/ITModuleLayout.jsx";

import CMMC 
  from "./IT Management/CMMC.jsx";

function DepartmentModules() {
  const {
    name,
    moduleId
  } = useParams();

  const department = useMemo(
    () =>
      departments.find(
        item => item.urlv === name
      ) || null,
    [name]
  );

  const selectedModule =
    useMemo(
      () =>
        informationTechnologyModules.find(
          moduleItem =>
            moduleItem.id === moduleId
        ) || null,
      [moduleId]
    );

  if (
    !department ||
    department.urlv !==
      "information-technology"
  ) {
    return (
      <Navigate
        to="/departments"
        replace
      />
    );
  }

  if (!selectedModule) {
    return (
      <Navigate
        to={`/departments/${department.urlv}`}
        replace
      />
    );
  }

  switch (selectedModule.id) {
    case "assets":
      return (
        <ITAssets
          department={department}
          module={selectedModule}
        />
      );
    case "cmmc-compliance":
      return (
        <CMMC
          department={department}
          module={selectedModule}
        />
      )

    default:
      return (
        <div className="content it-module-placeholder-page">
          <ITModuleLayout
            department={department}
            module={selectedModule}
          >
            <section className="it-module-placeholder">
              <h2>
                {selectedModule.name}
              </h2>

              <p>
                This module has not been
                configured yet.
              </p>
            </section>
          </ITModuleLayout>
        </div>
      );
  }
}

export default DepartmentModules;
