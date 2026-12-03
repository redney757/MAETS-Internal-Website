/** Portable native DMS export: readable hierarchy, current documents, .maets snapshots,
 * optional original OpenKM .okm, and manifest. Does not alter the live repository.
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { getDatabase } from '../Core/Database/connection.js';
import { folderSidecarPath, documentSidecarPath, assertItemName } from '../Core/DMS/metadata.js';
const ROOT='/home/admin/MAETS-DMS';
const folderName='maets-'+new Date().toISOString().replace(/[:.]/g,'-');
const exportPath=path.join(ROOT,'exports',folderName);
const pool=await getDatabase();
const manifest={format:'MAETS DMS Portable Export',formatVersion:'2026.1',createdAt:new Date().toISOString(),items:[]};
function segments(logical){
  if (logical === '/') return [];
  if (!logical?.startsWith('/')) throw new Error('Invalid stored logical path');
  const chunks=logical.slice(1).split('/');
  chunks.forEach(assertItemName);
  return chunks;
}
async function copy(source,dest) {
  await fs.mkdir(path.dirname(dest),{recursive:true});
  await fs.copyFile(source,dest,fs.constants.COPYFILE_EXCL);
  const contents=await fs.readFile(dest);
  return createHash('sha256').update(contents).digest('hex');
}
async function provenance(uuid,relative) {
  const src=path.join(ROOT,'provenance','openkm',String(uuid).toLowerCase()+'.okm');
  try { await copy(src,path.join(exportPath,relative+'.okm')); }
  catch(e) { if(e.code !== 'ENOENT') throw e; }
}
try {
  const folders=(await pool.request().query('SELECT * FROM dbo.DMS_Folders WHERE IsDeleted=0')).recordset;
  const docs=(await pool.request().query('SELECT * FROM dbo.DMS_Documents WHERE IsDeleted=0')).recordset;
  await fs.mkdir(exportPath,{recursive:true});
  // Folder sidecar is stored *beside* the folder, as in OpenKM's folder exports.
  for (const folder of folders) {
    const parts=segments(folder.LogicalPath);
    const rel=parts.length ? path.join(...parts) : '__root__';
    await fs.mkdir(path.join(exportPath,...parts),{recursive:true});
    await copy(folderSidecarPath(folder),path.join(exportPath,rel+'.maets'));
    await provenance(folder.FolderUuid,rel);
    manifest.items.push({type:'folder',uuid:folder.FolderUuid,logicalPath:folder.LogicalPath});
  }
  for (const doc of docs) {
    const parts=segments(doc.FolderPath);
    assertItemName(doc.OriginalName);
    const relative=path.join(...parts,doc.OriginalName);
    const checksum=await copy(doc.StoredPath,path.join(exportPath,relative));
    await copy(documentSidecarPath(doc),path.join(exportPath,relative+'.maets'));
    await provenance(doc.DocumentUuid,relative);
    const historyDir=path.join(ROOT,'storage','versions',String(doc.DocumentUuid));
    const archived=[];
    try {
      for (const v of (await fs.readdir(historyDir)).sort()) {
        if (!/^version-\d+\.[a-z0-9]+$/i.test(v)) continue;
        const hash=await copy(path.join(historyDir,v),path.join(exportPath,'versions',String(doc.DocumentUuid),v));
        archived.push({file:v,sha256:hash});
      }
    } catch(e) { if(e.code!=='ENOENT') throw e; }
    manifest.items.push({type:'document',uuid:doc.DocumentUuid,logicalPath:doc.FolderPath,
      name:doc.OriginalName,sha256:checksum,archivedVersions:archived});
  }
  await fs.writeFile(path.join(exportPath,'manifest.json'),JSON.stringify(manifest,null,2)+'\n',{flag:'wx'});
  console.log('Export created:',exportPath,'Folders:',folders.length,'Files:',docs.length);
} catch(e) {
  console.error('Export incomplete; inspect before use:',exportPath,e);
  process.exitCode=1;
} finally { await pool.close(); }
