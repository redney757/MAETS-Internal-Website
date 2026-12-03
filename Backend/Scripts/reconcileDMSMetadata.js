/** Backfill UUID-keyed recycle-bin metadata from previously soft-deleted DMS records.
 * Run from project root: node Backend/Scripts/reconcileDMSRecycle.js [--apply]
 * Does not restore, delete or relocate document content, or modify SQL.
 */
import { getDatabase } from '../Core/Database/connection.js';
import { syncFolderWithDB, syncDocumentWithDB, deletedSidecarPath } from '../Core/DMS/metadata.js';
import { access } from 'node:fs/promises';

const apply = process.argv.includes('--apply');
const pool = await getDatabase();
const folders=(await pool.request().query('SELECT * FROM dbo.DMS_Folders WHERE IsDeleted=1')).recordset;
const documents=(await pool.request().query('SELECT * FROM dbo.DMS_Documents WHERE IsDeleted=1')).recordset;
let missing=0, written=0, failed=0;
for(const [kind,items,sync] of [['folder',folders,syncFolderWithDB],['document',documents,syncDocumentWithDB]]){
  for(const item of items){
    const uuid=kind==='folder'?item.FolderUuid:item.DocumentUuid;
    try{
      await access(deletedSidecarPath(uuid));
    }catch(error){
      if(error.code!=='ENOENT'){failed++;console.error('ERROR',kind,item.Id,error.message);continue;}
      missing++;
      if(apply){
        try{ await sync(pool,item);written++; }
        catch(e){failed++;console.error('ERROR',kind,item.Id,e.message);}
      }
    }
  }
}
console.log(JSON.stringify({mode:apply?'APPLY':'AUDIT ONLY',deletedFolders:folders.length,deletedDocuments:documents.length,missingSidecars:missing,written,failures:failed},null,2));
if(failed)process.exitCode=1;
