import {useEffect, useState} from "react";
import api from "../API/api.js";
import "../Design/PermissionMappings.css";

export default function PermissionMappings({isEditing}) {
  const [catalog,setCatalog]=useState([]);
  const [mappings,setMappings]=useState([]);
  const [permission,setPermission]=useState("");
  const [search,setSearch]=useState("");
  const [groups,setGroups]=useState([]);
  const [selected,setSelected]=useState(null);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const [message,setMessage]=useState("");

  async function load() {
    const {data}=await api.get("/api/admin/authentication/permissions");
    setCatalog(data.permissions || []);
    setMappings(data.mappings || []);
    setPermission(old=>old || data.permissions?.find(p=>p.IsEnabled)?.PermissionKey || "");
  }
  useEffect(()=>{load().catch(e=>setError(e.response?.data?.message||"Unable to load permissions."));},[]);

  async function searchGroups() {
    setBusy(true);setError("");setMessage("");setSelected(null);
    try {
      const {data}=await api.get("/api/admin/authentication/permissions/ad-groups",{params:{q:search.trim()}});
      setGroups(data);
      if(!data.length) setMessage("No matching AD groups found.");
    } catch(e) {setError(e.response?.data?.message||"AD group search failed.");}
    finally {setBusy(false);}
  }
  async function csrf() {
    return (await api.get("/api/admin/authentication/csrf-token")).data.csrfToken;
  }
  async function addMapping() {
    if(!permission||!selected)return;
    setBusy(true);setError("");setMessage("");
    try {
      const token=await csrf();
      await api.post("/api/admin/authentication/permissions/mappings",
        {permissionKey:permission,groupSID:selected.sid,groupName:selected.name},
        {headers:{"X-CSRF-Token":token}});
      await load();setMessage("AD group mapping saved.");setSelected(null);setGroups([]);setSearch("");
    } catch(e) {setError(e.response?.data?.message||"Unable to save mapping.");}
    finally {setBusy(false);}
  }
  async function removeMapping(id) {
    setBusy(true);setError("");setMessage("");
    try {
      const token=await csrf();
      await api.delete(`/api/admin/authentication/permissions/mappings/${id}`,{
        headers:{"X-CSRF-Token":token,"Content-Type":"application/json"},
        data:{}
      });
      await load();setMessage("Mapping removed.");
    } catch(e) {setError(e.response?.data?.message||"Unable to remove mapping.");}
    finally {setBusy(false);}
  }
  return <section className="settingsCard permissionMappings">
    <h2>Permission Management</h2>
    <p className="settingsFieldHint">Map application permissions to Active Directory security groups. No DMS access checks are changed at this stage.</p>
    <div className="permissionMappingsTable">
      {catalog.map(p=><div className="permissionMappingEntry" key={p.PermissionKey}>
        <div><strong>{p.DisplayName}</strong><small>{p.PermissionKey} · {p.PermissionType}</small></div>
        <div className="permissionMappingGroups">
          {mappings.filter(m=>m.PermissionKey===p.PermissionKey).map(m=><span className="permissionMappingChip" key={m.Id} title={m.ADGroupSID}>
            {m.ADGroupName}{isEditing&&<button type="button" disabled={busy} onClick={()=>removeMapping(m.Id)} aria-label={`Remove ${m.ADGroupName} from ${p.PermissionKey}`}>×</button>}
          </span>)}
          {!mappings.some(m=>m.PermissionKey===p.PermissionKey)&&<small>No AD groups assigned</small>}
        </div>
      </div>)}
    </div>
    {isEditing&&<div className="permissionMappingEditor">
      <h3>Assign AD Group</h3>
      <label htmlFor="permissionKeySelect">Application Permission</label>
      <select id="permissionKeySelect" value={permission} onChange={e=>setPermission(e.target.value)} disabled={busy}>
        {catalog.filter(p=>p.IsEnabled).map(p=><option key={p.PermissionKey} value={p.PermissionKey}>{p.DisplayName} ({p.PermissionKey})</option>)}
      </select>
      <label htmlFor="permissionGroupSearch">Search AD security groups</label>
      <div className="permissionMappingSearch">
        <input id="permissionGroupSearch" value={search} onChange={e=>{setSearch(e.target.value);setGroups([]);setSelected(null);}} placeholder="Enter a group name" disabled={busy}/>
        <button type="button" disabled={busy||search.trim().length<2} onClick={searchGroups}>Search</button>
      </div>
      {groups.length>0&&<div className="permissionMappingResults" role="radiogroup" aria-label="AD groups">
        {groups.map(g=><label key={g.sid}>
          <input type="radio" checked={selected?.sid===g.sid} onChange={()=>setSelected(g)} />
          <span>{g.name}<small>{g.sid}</small></span>
        </label>)}
      </div>}
      <button className="permissionMappingSave" type="button" onClick={addMapping} disabled={busy||!selected||!permission}>{busy?"Working...":"Add Mapping"}</button>
      <p className="settingsFieldHint">Mappings save when Add Mapping or Remove is clicked. The page's Save Settings button applies to the other settings.</p>
    </div>}
    {error&&<p className="settingsSyncError" role="alert">{error}</p>}
    {message&&<p className="settingsFieldHint" role="status">{message}</p>}
  </section>;
}
