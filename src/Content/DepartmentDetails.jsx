import {
  useMemo
} from "react";

import {
  Navigate,
  useParams
} from "react-router-dom";

import {
  useAuth
} from "../../Context/Context.jsx";

import departments
  from "../assets/departments.js";

import InformationTechnology
  from "./Departments/InformationTechnology.jsx";
 
function DepartmentDetails() {
  const { user } = useAuth();
  const { name } = useParams();

  const department = useMemo(
    () =>
      departments.find(
        item => item.urlv === name
      ) || null,
    [name]
  );

  if (!user || !department) {
    return (
      <Navigate
        to="/departments"
        replace
      />
    );
  }

  if (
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

  return (
    <InformationTechnology
      department={department}
    />
  );
}

export default DepartmentDetails;
