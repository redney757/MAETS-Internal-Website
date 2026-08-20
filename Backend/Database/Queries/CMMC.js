import {sql, pool, poolConnect} from '../Client.js'
import { CMMCQueries } from './QueryVariables.js'

const n = v => v=== undefined || v===null || v===""? null:v

export async function listFrameworks(){
    await poolConnect

    const result = await pool.request().query(CMMCQueries.listFrameworks)
        
        return result.recordset || []
}

export async function listLevels(FrameworkId){
    await poolConnect

    const result = await pool.request().input("id", sql.Int, FrameworkId).query(CMMCQueries.listLevels)

        return result.recordset || []

}

export async function listControls(levelId, status, search){
    await poolConnect

    const result = await pool.request()
    .input("levelId", sql.Int, levelId)
    .input("status", sql.NVarChar(30), n(status))
    .input("search", sql.NVarChar(MAX), n(search))
    .query(CMMCQueries.listControls)
    
        return result.recordset || []
}

export async function getControl(controlId) {
    await poolConnect
    const c=(await pool.request()
    .input("controlId", sql.Int, controlId)
    .query(CMMCQueries.getControl)).recordset[0];

    if (!c) return null;
    c.references=(await pool.request()
    .input("id", sql.Int, controlId)
    .query(CMMCQueries.getControlReferences)).recordset
    
    return c;    
    
}


export async function updateImplementation(id,body,username) {
    await poolConnect

    const result = await pool.request().input("id", sql.Int, id)
    .input("status", sql.NVarChar(30), body.status)
    .input("meet", sql.NVarChar(MAX), n(body.howWeMeet))
    .input("notes", sql.NVarChar(MAX), n(body.implementationNotes))
    .input("user", sql.NVarChar(256), n(username))
    .query(CMMCQueries.updateImplementation)


    return result.recordset[0].UpdatedCount===1

}


export async function listDocuments() {
    await poolConnect

    const result = await pool.request.query(CMMCQueries.listDocuments)

    return result.recordset
}

export async function getDocument(id) {
    await poolConnect

    const result = await pool.request().input("id", sql.Int, id).query(CMMCQueries.getDocument)
    return result.recordset[0]
}

export async function insertReferenceDocument(x) {
    await poolConnect

    const result = await pool.request()
    .input("title", sql.NVarChar(300),x.documentTitle)
    .input("version", sql.NVarChar(100),n(x.documentVersion))
    .input("original", sql.NVarChar(260), x.originalFileName)
    .input("stored", sql.NVarChar(260), x.storedFileName)
    .input("path", sql.NVarChar(MAX), x.storagePath)
    .input("mime", sql.NVarChar(100), x.mimeType)
    .input("size", sql.Int, x.fileSizeBytes)
    .input("hash", sql.NVarChar(64), x.hash)
    .input("pages", sql.Int, n(x.pageCount))
    .input("user", sql.NVarChar(256), n(x.username))
    .query(CMMCQueries.insertReferenceDocument)

    return result.recordset[0].DocumentId
}

export async function linkReference(id, documentId, page) {

    await poolConnect

    const result = await pool.request()
    .input("id", sql.Int, id)
    .input("documentId", sql.Int, n(documentId))
    .input("page", sql.Int, n(page))
    .query(CMMCQueries.LinkReference)


    return result.recordset[0].UpdatedCount===1
}

























































































/// you lost the game