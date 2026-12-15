// Read-only reconciliation report. Run after stopping uploads and resolving in-flight transactions.
const fs = require('node:fs/promises');
const path = require('node:path');
const db = require('../src/database/models');
const { uploadDir, managedFile } = require('../src/services/image.service');

async function list(directory) {
  try { return await fs.readdir(directory, { withFileTypes: true }); }
  catch (error) { if (error.code === 'ENOENT') return []; throw error; }
}
async function main() {
  await db.sequelize.authenticate();
  const rows = await db.AnhSanPham.findAll({ attributes: ['MaAnhSanPham', 'DuongDan'], raw: true });
  const referenced = new Set(rows.map(row => row.DuongDan));
  const files = (await list(uploadDir)).filter(entry => entry.isFile());
  const candidates = files.filter(entry => !referenced.has(`/uploads/products/${entry.name}`)).map(entry => entry.name);
  const missing = [], unmanaged = [];
  for (const row of rows) {
    const filename = managedFile(row.DuongDan);
    if (!filename) { unmanaged.push(row); continue; }
    try { await fs.access(filename); } catch (error) {
      if (error.code === 'ENOENT') missing.push(row); else throw error;
    }
  }
  const staged = (await list(path.resolve(__dirname, '../.tmp/products'))).filter(entry => entry.isFile()).map(entry => entry.name);
  console.log(JSON.stringify({ orphanCandidates: candidates, missingFiles: missing, unmanagedPaths: unmanaged, stagedFiles: staged,
    note: 'Report only. Reconcile logs and wait for all previous transactions to finish before manually removing any candidate.' }, null, 2));
}
main().catch(error => { console.error('Reconciliation failed:', error.original?.code || error.code || error.name); process.exitCode = 1; }).finally(() => db.sequelize.close());
