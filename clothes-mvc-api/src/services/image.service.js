import path from 'node:path';
import fs from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import sharp from 'sharp';
import db from '../database/models';
import { ApiError, fail } from '../utils/apiError';
import {
  imageFormats,
  maxImageBytes,
  maxImageFiles,
  maxImagePixels,
  parseMultipart,
} from '../middlewares/upload.middleware';

const root = process.cwd();
export const uploadDir = path.resolve(root, process.env.UPLOAD_DIR || 'public/uploads/products');
const stagingDir = path.resolve(root, '.tmp/products');
if (stagingDir === uploadDir || stagingDir.startsWith(uploadDir + path.sep)) {
  throw new Error('Upload directory must not contain the private staging directory');
}

export { maxImageBytes, maxImageFiles, maxImagePixels, parseMultipart };

export async function initUploads() {
  await fs.mkdir(uploadDir, { recursive: true });
  await fs.mkdir(stagingDir, { recursive: true });
  await fs.access(uploadDir, fs.constants.W_OK);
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
      if (!imageFormats[file.mimetype]) fail(415, 'UNSUPPORTED_IMAGE_TYPE', 'Chỉ nhận JPEG, PNG hoặc WebP');
      if (file.buffer.length > maxImageBytes) fail(413, 'UPLOAD_LIMIT_EXCEEDED', 'Ảnh vượt dung lượng cho phép');
      const filename = `${randomUUID()}.${imageFormats[file.mimetype] === 'jpeg' ? 'jpg' : imageFormats[file.mimetype]}`;
      const entry = {
        filename,
        staged: path.join(stagingDir, filename),
        final: path.join(uploadDir, filename),
        url: `/uploads/products/${filename}`,
      };
      prepared.push(entry);
      try {
        const decoder = sharp(file.buffer, { limitInputPixels: maxImagePixels, failOn: 'warning' });
        const metadata = await decoder.metadata();
        if (metadata.format !== imageFormats[file.mimetype] || (metadata.pages || 1) !== 1) {
          fail(422, 'INVALID_IMAGE', 'Nội dung ảnh không khớp MIME hoặc ảnh có nhiều khung');
        }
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

export default {
  uploadDir,
  initUploads,
  parseMultipart,
  prepareImages,
  publishImages,
  cleanupNew,
  managedFile,
  cleanupOld,
  fileTransaction,
};
