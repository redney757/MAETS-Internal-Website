/** MAETS DMS sidecars. SQL is authoritative; .maets is a portable, regenerable snapshot.
 * Every sidecar is named using the *logical* filename, not the UUID storage filename.
 * OpenKM .okm source snapshots are archived untouched under provenance/openkm/<uuid>.okm.
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import { createHash, randomUUID } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { sql } from '../Database/connection.js';

const DMS_ROOT = '/home/admin/MAETS-DMS';
const META_ROOT = path.join(DMS_ROOT, 'storage', 'metadata');
const SOURCE_ROOT = path.join(DMS_ROOT, 'provenance', 'openkm');
const RECYCLE_META = path.join(DMS_ROOT, 'storage', 'recycle', 'metadata');
export const FORMAT_VERSION = '2026.1';

function validSegment(s) {
  return typeof s === 'string' && s.length > 0 && s !== '.' && s !== '..' &&
    !/[\\/:*?"<>|\x00-\x1f]/.test(s) && !s.endsWith('.') && !s.endsWith(' ') &&
    !/\.(?:maets|okm)$/i.test(s);
}
export function assertItemName(name) {
  if (!validSegment(name) || name.length > 255) throw new Error('Invalid or reserved item name.');
  return name;
}
function relativeFolder(logicalPath) {
  if (logicalPath === '/') return '';
  if (!logicalPath?.startsWith('/')) throw new Error('Invalid logical path.');
  const segments = logicalPath.slice(1).split('/');
  if (!segments.every(validSegment)) throw new Error('Invalid logical path segment.');
  return path.join(...segments);
}
export function folderSidecarPath(folder) {
  if (folder.LogicalPath === '/') return path.join(META_ROOT, '__root__.maets');
  return path.join(META_ROOT, relativeFolder(folder.LogicalPath) + '.maets');
}
export function documentSidecarPath(doc) {
  assertItemName(doc.OriginalName);
  return path.join(META_ROOT, relativeFolder(doc.FolderPath), doc.OriginalName + '.maets');
}
async function atomicJSON(file, data) {
  await fs.mkdir(path.dirname(file), { recursive: true });
  const temp = path.join(path.dirname(file), `.${path.basename(file)}.${randomUUID()}.tmp`);
  try {
    await fs.writeFile(temp, JSON.stringify(data, null, 2) + '\n', { flag: 'wx', mode: 0o640 });
    await fs.rename(temp, file);
  } finally { await fs.rm(temp, { force: true }); }
}
function toISO(date) { return date ? new Date(date).toISOString() : null; }
async function sourceInfo(uuid) {
  if (!uuid) return null;
  const archive = path.join(SOURCE_ROOT, String(uuid).toLowerCase() + '.okm');
  try {
    const contents = await fs.readFile(archive);
    return { system: 'OpenKM', archive: `provenance/openkm/${path.basename(archive)}`, sha256: createHash('sha256').update(contents).digest('hex') };
  } catch (e) { if (e.code === 'ENOENT') return null; throw e; }
}
export async function archiveOpenKM(uuid, sourceOkmPath) {
  if (!uuid || !sourceOkmPath) return false;
  let content;
  try { content = await fs.readFile(sourceOkmPath); }
  catch(e) { if (e.code === 'ENOENT') return false; throw e; }
  JSON.parse(content.toString('utf8')); // Reject malformed source metadata rather than storing it.
  await fs.mkdir(SOURCE_ROOT, { recursive: true });
  const dest = path.join(SOURCE_ROOT, String(uuid).toLowerCase() + '.okm');
  try { await fs.writeFile(dest, content, { flag:'wx', mode:0o440 }); }
  catch(e) {
    if (e.code !== 'EEXIST') throw e;
    const saved = await fs.readFile(dest);
    if (!saved.equals(content)) throw new Error(`OpenKM UUID ${uuid} already has different archived metadata; refusing overwrite`);
  }
  return true;
}
function identity(uuid, type, source) { return { uuid: String(uuid), type, origin: source?.system || 'MAETS', originalOpenKMMetadata: source }; }
export function deletedSidecarPath(uuid) {
  if (!/^[0-9a-f-]{36}$/i.test(String(uuid))) throw new Error('Invalid UUID for deleted metadata');
  return path.join(RECYCLE_META, `${String(uuid).toLowerCase()}.maets`);
}
async function removeActiveSidecarIfOwned(file, uuid) {
  try {
    const data = JSON.parse(await fs.readFile(file, 'utf8'));
    if (String(data?.identity?.uuid).toLowerCase() === String(uuid).toLowerCase()) {
      await fs.rm(file, { force: true });
    }
  } catch(e) { if (e.code !== 'ENOENT') throw e; }
}
export async function removeDeletedSidecar(uuid) { await fs.rm(deletedSidecarPath(uuid), {force:true}); }
export async function syncFolderMetadata(folder, parentUuid = null) {
  if (!folder.FolderUuid) throw new Error(`Folder ${folder.Id} has no UUID`);
  const source = await sourceInfo(folder.FolderUuid);
  const meta = {
    format: 'MAETS DMS Metadata', formatVersion: FORMAT_VERSION,
    identity: identity(folder.FolderUuid, 'folder', source),
    folder: { name: folder.Name, parentUuid, logicalPath: folder.LogicalPath, isDeleted: Boolean(folder.IsDeleted) },
    ownership: { createdBy: folder.CreatedBy || null, updatedBy: folder.UpdatedBy || null },
    timestamps: { created: toISO(folder.CreatedAt), updated: toISO(folder.UpdatedAt) }
  };
  const active = folderSidecarPath(folder);
  const target = folder.IsDeleted ? deletedSidecarPath(folder.FolderUuid) : active;
  await atomicJSON(target, meta);
  if (folder.IsDeleted) await removeActiveSidecarIfOwned(active,folder.FolderUuid);
  return target;
}
export async function syncDocumentMetadata(doc, parentUuid = null) {
  if (!doc.DocumentUuid) throw new Error(`Document ${doc.Id} has no UUID`);
  const source = await sourceInfo(doc.DocumentUuid);
  let integrity = null;
  if (!doc.IsDeleted) {
    const stat = await fs.stat(doc.StoredPath);
    const hash = createHash('sha256');
    for await (const chunk of createReadStream(doc.StoredPath)) hash.update(chunk);
    integrity = { algorithm: 'SHA-256', checksum: hash.digest('hex'), sizeBytes: stat.size };
  }
  const historyRoot = path.join(DMS_ROOT,'storage','versions',String(doc.DocumentUuid));
  let archivedVersions = [];
  let versionDetails = [];
  try {
    archivedVersions = (await fs.readdir(historyRoot)).filter(n => /^version-\d+\.[a-z0-9]+$/i.test(n) && !n.endsWith('.json')).sort();
  } catch(e) { if(e.code !== 'ENOENT') throw e; }
  for (const file of archivedVersions) {
    const info = file.replace(/\.[a-z0-9]+$/i,'.json');
    try { versionDetails.push(JSON.parse(await fs.readFile(path.join(historyRoot,info),'utf8'))); }
    catch(e) { if(e.code !== 'ENOENT') throw e; }
  }
  const meta = {
    format: 'MAETS DMS Metadata', formatVersion: FORMAT_VERSION,
    identity: identity(doc.DocumentUuid, 'document', source),
    document: { name: doc.OriginalName, extension: doc.Extension, mimeType: doc.MimeType,
      sizeBytes: Number(doc.SizeBytes), version: Number(doc.VersionNumber || 1),
      author: doc.Author || null,
      isDeleted: Boolean(doc.IsDeleted), archivedVersions, versionDetails },
    location: { parentFolderUuid: parentUuid, folderPath: doc.FolderPath, logicalPath: `${doc.FolderPath === '/' ? '' : doc.FolderPath}/${doc.OriginalName}` },
    ownership: { createdBy: doc.CreatedBy || null, updatedBy: doc.UpdatedBy || null },
    timestamps: { created: toISO(doc.CreatedAt), updated: toISO(doc.UpdatedAt) },
    integrity
  };
  const active = documentSidecarPath(doc);
  const target = doc.IsDeleted ? deletedSidecarPath(doc.DocumentUuid) : active;
  await atomicJSON(target, meta);
  if (doc.IsDeleted) await removeActiveSidecarIfOwned(active,doc.DocumentUuid);
  return target;
}
export async function syncFolderWithDB(pool, folder) {
  const parent = folder.ParentId ? (await pool.request().input('id', sql.Int, folder.ParentId)
    .query('SELECT FolderUuid FROM dbo.DMS_Folders WHERE Id=@id')).recordset[0] : null;
  return syncFolderMetadata(folder, parent?.FolderUuid ?? null);
}
export async function syncDocumentWithDB(pool, doc) {
  const folder = (await pool.request().input('id', sql.Int, doc.FolderId)
    .query('SELECT FolderUuid FROM dbo.DMS_Folders WHERE Id=@id')).recordset[0];
  if (!folder) throw new Error('Document parent folder missing');
  return syncDocumentMetadata(doc, folder.FolderUuid);
}
export async function syncSubtreeWithDB(pool, logicalPath) {
  if (!logicalPath || !logicalPath.startsWith('/')) throw new Error('Invalid subtree path');
  const folderRows = await pool.request().input('path',sql.NVarChar(1000),logicalPath)
    .query(`SELECT * FROM dbo.DMS_Folders WHERE IsDeleted=0 AND
      (LogicalPath=@path OR LEFT(LogicalPath,LEN(@path)+1)=@path+'/')`);
  const docRows = await pool.request().input('path',sql.NVarChar(1000),logicalPath)
    .query(`SELECT * FROM dbo.DMS_Documents WHERE IsDeleted=0 AND
      (FolderPath=@path OR LEFT(FolderPath,LEN(@path)+1)=@path+'/')`);
  for (const f of folderRows.recordset) await syncFolderWithDB(pool,f);
  for (const d of docRows.recordset) await syncDocumentWithDB(pool,d);
  return {folders:folderRows.recordset.length,documents:docRows.recordset.length};
}

export async function syncTreeWithDB(pool) {
  const folders = (await pool.request().query('SELECT * FROM dbo.DMS_Folders WHERE IsDeleted=0')).recordset;
  const docs = (await pool.request().query('SELECT * FROM dbo.DMS_Documents WHERE IsDeleted=0')).recordset;
  const folderById = new Map(folders.map(x => [x.Id, x]));
  for (const f of folders) await syncFolderMetadata(f, folderById.get(f.ParentId)?.FolderUuid ?? null);
  for (const d of docs) await syncDocumentMetadata(d, folderById.get(d.FolderId)?.FolderUuid ?? null);
  return { folders: folders.length, documents: docs.length };
}
/** Remove sidecar for an *old* logical name once replacement has been written. */
export async function removeOldSidecar(oldPath, newPath) {
  if (oldPath !== newPath) await fs.rm(oldPath, { force:true });
}
export async function moveMetadataSubtree(oldLogical, newLogical) {
  if (oldLogical === '/' || newLogical === '/') throw new Error('Cannot relocate metadata root');
  const oldFile = path.join(META_ROOT, relativeFolder(oldLogical) + '.maets');
  const newFile = path.join(META_ROOT, relativeFolder(newLogical) + '.maets');
  const oldDir = path.join(META_ROOT, relativeFolder(oldLogical));
  const newDir = path.join(META_ROOT, relativeFolder(newLogical));
  await fs.mkdir(path.dirname(newFile), { recursive: true });
  try { await fs.rename(oldFile, newFile); } catch(e) { if(e.code!=='ENOENT') throw e; }
  try { await fs.rename(oldDir, newDir); } catch(e) { if(e.code!=='ENOENT') throw e; }
}
