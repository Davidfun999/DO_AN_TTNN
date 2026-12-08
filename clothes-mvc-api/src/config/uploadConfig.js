import path from 'node:path';
import fs from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import multer from 'multer';
import sharp from 'sharp';
import db from '../models';
import { ApiError, fail, integer } from '../services/serviceSupport';

const root = path.resolve(__dirname, '../..');
export const uploadDir = path.resolve(root, process.env.UPLOAD_DIR || 'uploads/products');
const stagingDir = path.resolve(root, '.tmp/products');
if (stagingDir === uploadDir || stagingDir.startsWith(uploadDir + path.sep)) throw new Error('Upload directory must not contain the private staging directory');
export const maxImageBytes = integer(process.env.MAX_IMAGE_BYTES || '5242880', 'MAX_IMAGE_BYTES', { min: 1 });
export const maxImageFiles = integer(process.env.MAX_IMAGE_FILES || '10', 'MAX_IMAGE_FILES', { min: 1, max: 100 });
export const maxImagePixels = integer(process.env.MAX_IMAGE_PIXELS || '40000000', 'MAX_IMAGE_PIXELS', { min: 1 });
const formats = { 'image/jpeg': 'jpeg', 'image/png': 'png', 'image/webp': 'webp' };

export async function initUploads() {
  await fs.mkdir(uploadDir, { recursive: true });
  await fs.mkdir(stagingDir, { recursive: true });
  await fs.access(uploadDir, fs.constants.W_OK);
}
export function parseMultipart(req, res, single = false) {
  if (!req.is('multipart/form-data')) fail(415, 'UNSUPPORTED_CONTENT_TYPE', 'Yêu cầu multipart/form-data');
  const parser = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: maxImageBytes, files: single ? 1 : maxImageFiles, fields: 10, fieldSize: 256 * 1024, parts: (single ? 1 : maxImageFiles) + 10 },
    fileFilter: (_req, file, callback) => callback(formats[file.mimetype] ? null : new ApiError(415, 'UNSUPPORTED_IMAGE_TYPE', 'Chỉ nhận JPEG, PNG hoặc WebP'), Boolean(formats[file.mimetype])),
  }).array(single ? 'image' : 'images', single ? 1 : maxImageFiles);
  return new Promise((resolve, reject) => parser(req, res, error => {
    if (!error) return resolve(req.files || []);
    if (error instanceof ApiError) return reject(error);
    const oversized = ['LIMIT_FILE_SIZE', 'LIMIT_FILE_COUNT', 'LIMIT_PART_COUNT', 'LIMIT_FIELD_VALUE'].includes(error.code);
    reject(new ApiError(oversized ? 413 : 400, oversized ? 'UPLOAD_LIMIT_EXCEEDED' : 'INVALID_MULTIPART', oversized ? 'Vượt giới hạn upload' : 'Multipart không hợp lệ hoặc sai tên trường file'));
  }));
}
async function unlinkSafe(file) {
  try { await fs.unlink(file); } catch (error) {
    if (error.code !== 'ENOENT') console.error('Upload cleanup failed; retry after reconciliation:', file, error.code);
  }
}
export async function prepareImages(files) {
  if (!files?.length) fail(422, 'IMAGE_REQUIRED', 'Phải có ít nhất một ảnh hợp lệ', 'images');
  if (files.length > maxImageFiles) fail(413, 'UPLOAD_LIMIT_EXCEEDED', 'Quá nhiều ảnh');
  await initUploads();
  const prepared = [];
  try {
    for (const file of files) {
      if (!formats[file.mimetype]) fail(415, 'UNSUPPORTED_IMAGE_TYPE', 'Chỉ nhận JPEG, PNG hoặc WebP');
      if (file.buffer.length > maxImageBytes) fail(413, 'UPLOAD_LIMIT_EXCEEDED', 'Ảnh vượt dung lượng cho phép');
      const filename = `${randomUUID()}.${formats[file.mimetype] === 'jpeg' ? 'jpg' : formats[file.mimetype]}`;
      const entry = { filename, staged: path.join(stagingDir, filename), final: path.join(uploadDir, filename), url: `/uploads/products/${filename}` };
      prepared.push(entry);
      try {
        const decoder = sharp(file.buffer, { limitInputPixels: maxImagePixels, failOn: 'warning' });
        const metadata = await decoder.metadata();
        if (metadata.format !== formats[file.mimetype] || (metadata.pages || 1) !== 1) fail(422, 'INVALID_IMAGE', 'Nội dung ảnh không khớp MIME hoặc ảnh có nhiều khung');
        // Decode all pixels and re-encode; metadata alone would accept truncated/forged images.
        await decoder.rotate().toFormat(metadata.format).toFile(entry.staged);
      } catch (error) {
        if (error instanceof ApiError || error.code === 'ENOSPC' || error.code === 'EACCES') throw error;
        fail(422, 'INVALID_IMAGE', 'Ảnh hỏng, không hợp lệ hoặc vượt giới hạn pixel', 'images');
      }
    }
    return prepared;
  } catch (error) {
    await cleanupNew(prepared);
    throw error;
  }
}
export async function publishImages(prepared) {
  for (const file of prepared) {
    // copyFile works even when UPLOAD_DIR is on a different volume; exclusive UUID destination.
    await fs.copyFile(file.staged, file.final, fs.constants.COPYFILE_EXCL);
    await fs.unlink(file.staged);
  }
}
export async function cleanupNew(prepared) {
  for (const file of prepared) {
    await unlinkSafe(file.staged);
    await unlinkSafe(file.final);
  }
}
export function managedFile(url) {
  const match = /^\/uploads\/products\/([a-zA-Z0-9_-]+\.(?:jpg|jpeg|png|webp))$/.exec(url || '');
  return match ? path.join(uploadDir, match[1]) : null;
}
export async function cleanupOld(urls) {
  for (const url of new Set(urls)) {
    const filename = managedFile(url);
    if (!filename) { console.error('Unmanaged image path retained:', url); continue; }
    try {
      if (!await db.AnhSanPham.count({ where: { DuongDan: url } })) await unlinkSafe(filename);
    } catch (error) { console.error('Image cleanup deferred until database reconciliation:', url, error.name); }
  }
}
export async function fileTransaction(prepared, work) {
  let transaction;
  let committing = false;
  let result;
  const oldUrls = [];
  try {
    transaction = await db.sequelize.transaction();
    result = await work(transaction, oldUrls);
    committing = true;
    await transaction.commit();
  } catch (error) {
    if (!committing) {
      let rolledBack = !transaction;
      if (transaction) {
        try { await transaction.rollback(); rolledBack = true; }
        catch (rollbackError) { console.error('Rollback could not be confirmed:', rollbackError.name); }
      }
      if (rolledBack) await cleanupNew(prepared);
      else console.error('Retained request files pending reconciliation:', prepared.map(file => file.url));
    } else {
      // A lost COMMIT acknowledgement is not proof of rollback. Never delete possibly committed images.
      console.error('Commit outcome uncertain. Reconcile DB paths before removing files:', prepared.map(file => file.url));
    }
    throw error;
  }
  // Once committed, filesystem cleanup errors must not turn success into a false rollback.
  await cleanupOld(oldUrls);
  return result;
}
export default { parseMultipart, prepareImages, publishImages, fileTransaction };
