import {
  useMemo,
  useState
} from "react";

import {
  useNavigate
} from "react-router-dom";

import departments
  from "../assets/departments.js";

import "../Design/Departments.css";

function Departments() {
  const navigate = useNavigate();

  const [search, setSearch] =
    useState("");

  const filteredDepartments =
    useMemo(() => {
      const normalizedSearch =
        search
          .trim()
          .toLowerCase();

      if (!normalizedSearch) {
        return departments;
      }

      return departments.filter(
        department => {
          const name =
            department.name
              .toLowerCase();

          const description =
            department.description
              .toLowerCase();

          return (
            name.includes(
              normalizedSearch
            ) ||
            description.includes(
              normalizedSearch
            )
          );
        }
      );
    }, [search]);

  function openDepartment(
    department
  ) {
    navigate(
      `/departments/${department.urlv}`
    );
  }

  return (
    <div className="content departments-page">
      <div className="departments-shell">
        <header className="departments-header">
          <h1 className="departments-header-title">
            Departments
          </h1>

          <p className="departments-header-subtitle">
            Open a department workspace
            to view its available tools
            and records.
          </p>
        </header>

        <main className="departments-content">
          <section className="departments-toolbar">
            <div className="departments-search">
              <label htmlFor="department-search">
                Search departments
              </label>

              <input
                id="department-search"
                type="search"
                value={search}
                onChange={event =>
                  setSearch(
                    event.target.value
                  )
                }
                placeholder="Search departments..."
              />
            </div>
          </section>

          {filteredDepartments.length >
          0 ? (
            <section className="departments-grid">
              {filteredDepartments.map(
                department => (
                  <article
                    key={department.id}
                    className="department-card"
                  >
                    <div className="department-card-accent">
                      <span>
                        {department.name
                          .split(" ")
                          .map(word =>
                            word.charAt(0)
                          )
                          .join("")
                          .slice(0, 3)}
                      </span>
                    </div>

                    <div className="department-card-body">
                      <h2>
                        {department.name}
                      </h2>

                      <p>
                        {
                          department.description
                        }
                      </p>
                    </div>

                    <div className="department-card-footer">
                      <button
                        type="button"
                        onClick={() =>
                          openDepartment(
                            department
                          )
                        }
                      >
                        View Department
                      </button>
                    </div>
                  </article>
                )
              )}
            </section>
          ) : (
            <section className="departments-empty-state">
              <h2>
                No departments found
              </h2>

              <p>
                No departments match
                the current search.
              </p>

              <button
                type="button"
                onClick={() =>
                  setSearch("")
                }
              >
                Clear Search
              </button>
            </section>
          )}
        </main>
      </div>
    </div>
  );
}

export default Departments;
