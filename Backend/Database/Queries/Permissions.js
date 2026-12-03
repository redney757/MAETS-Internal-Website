import {getDatabase, sql} from "../../Core/Database/connection.js";
import {APPLICATION_PERMISSIONS} from "../../Auth/permissions.js";

// Ensure the database catalog stays in sync as permission names are introduced in code.
async function syncPermissionRegistry(pool) {
    for (const permission of APPLICATION_PERMISSIONS) {
        await pool.request()
            .input("key", sql.NVarChar(128), permission.key)
            .input("name", sql.NVarChar(160), permission.name)
            .input("type", sql.NVarChar(20), permission.type)
            .query(`
              MERGE dbo.ApplicationPermissions WITH (HOLDLOCK) AS target
              USING (SELECT @key AS PermissionKey, @name AS DisplayName, @type AS PermissionType) AS source
              ON target.PermissionKey = source.PermissionKey
              WHEN MATCHED AND (target.DisplayName <> source.DisplayName OR target.PermissionType <> source.PermissionType)
                THEN UPDATE SET DisplayName=source.DisplayName, PermissionType=source.PermissionType, UpdatedAt=SYSUTCDATETIME()
              WHEN NOT MATCHED THEN INSERT (PermissionKey,DisplayName,PermissionType)
                VALUES (source.PermissionKey,source.DisplayName,source.PermissionType);
            `);
    }
}

export async function listPermissionMappings() {
    const pool = await getDatabase();
    await syncPermissionRegistry(pool);
    const [permissions, mappings] = await Promise.all([
        pool.request().query(`SELECT PermissionKey, DisplayName, PermissionType, IsEnabled
                              FROM dbo.ApplicationPermissions ORDER BY PermissionKey`),
        pool.request().query(`SELECT m.Id, m.PermissionKey, m.ADGroupSID, m.ADGroupName,
                                    m.IsEnabled, p.DisplayName AS PermissionName
                              FROM dbo.PermissionADGroupMappings m
                              JOIN dbo.ApplicationPermissions p ON p.PermissionKey=m.PermissionKey
                              ORDER BY m.PermissionKey,m.ADGroupName`)
    ]);
    return {permissions: permissions.recordset, mappings: mappings.recordset};
}

export async function createPermissionMapping(key,sid,name) {
    const pool=await getDatabase();
    const result=await pool.request().input("key",sql.NVarChar(128),key)
        .query(`SELECT IsEnabled FROM dbo.ApplicationPermissions WHERE PermissionKey=@key`);
    if(!result.recordset[0]?.IsEnabled) {
        const error = new Error("Permission is not registered or is disabled.");
        error.code="PERMISSION_NOT_FOUND";throw error;
    }
    const inserted=await pool.request()
      .input("key",sql.NVarChar(128),key)
      .input("sid",sql.NVarChar(184),sid)
      .input("name",sql.NVarChar(256),name)
      .query(`INSERT INTO dbo.PermissionADGroupMappings(PermissionKey,ADGroupSID,ADGroupName)
              OUTPUT INSERTED.Id,INSERTED.PermissionKey,INSERTED.ADGroupSID,INSERTED.ADGroupName
              VALUES(@key,@sid,@name)`);
    return inserted.recordset[0];
}

export async function deletePermissionMapping(id) {
    const pool=await getDatabase();
    const result=await pool.request().input("id",sql.Int,id)
      .query(`DELETE FROM dbo.PermissionADGroupMappings WHERE Id=@id`);
    return result.rowsAffected[0]>0;
}

// Only enabled mappings to enabled, code-registered permissions can be granted.
export async function getEnabledPermissionGroupMappings() {
    const pool = await getDatabase();
    const registeredKeys = new Set(APPLICATION_PERMISSIONS.map(permission => permission.key));
    const result = await pool.request().query(`
        SELECT m.ADGroupSID, m.PermissionKey
        FROM dbo.PermissionADGroupMappings AS m
        INNER JOIN dbo.ApplicationPermissions AS p
            ON p.PermissionKey = m.PermissionKey
        WHERE m.IsEnabled = 1 AND p.IsEnabled = 1
    `);
    return result.recordset.filter(mapping => registeredKeys.has(mapping.PermissionKey));
}
