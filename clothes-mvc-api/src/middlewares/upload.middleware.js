import multer from 'multer';
import { ApiError, fail } from '../utils/apiError';
import { integer } from '../utils/validation.util';

export const maxImageBytes = integer(process.env.MAX_IMAGE_BYTES || '5242880', 'MAX_IMAGE_BYTES', { min: 1 });
export const maxImageFiles = integer(process.env.MAX_IMAGE_FILES || '10', 'MAX_IMAGE_FILES', { min: 1, max: 100 });
export const maxImagePixels = integer(process.env.MAX_IMAGE_PIXELS || '40000000', 'MAX_IMAGE_PIXELS', { min: 1 });
export const imageFormats = { 'image/jpeg': 'jpeg', 'image/png': 'png', 'image/webp': 'webp' };

export function parseMultipart(req, res, single = false) {
  if (!req.is('multipart/form-data')) fail(415, 'UNSUPPORTED_CONTENT_TYPE', 'Yêu cầu multipart/form-data');
  const parser = multer({
    storage: multer.memoryStorage(),
    limits: {
      fileSize: maxImageBytes,
      files: single ? 1 : maxImageFiles,
      fields: 10,
      fieldSize: 256 * 1024,
      parts: (single ? 1 : maxImageFiles) + 10,
    },
    fileFilter: (_req, file, callback) => callback(
      imageFormats[file.mimetype] ? null : new ApiError(415, 'UNSUPPORTED_IMAGE_TYPE', 'Chỉ nhận JPEG, PNG hoặc WebP'),
      Boolean(imageFormats[file.mimetype]),
    ),
  }).array(single ? 'image' : 'images', single ? 1 : maxImageFiles);

  return new Promise((resolve, reject) => parser(req, res, error => {
    if (!error) return resolve(req.files || []);
    if (error instanceof ApiError) return reject(error);
    const oversized = ['LIMIT_FILE_SIZE', 'LIMIT_FILE_COUNT', 'LIMIT_PART_COUNT', 'LIMIT_FIELD_VALUE'].includes(error.code);
    return reject(new ApiError(
      oversized ? 413 : 400,
      oversized ? 'UPLOAD_LIMIT_EXCEEDED' : 'INVALID_MULTIPART',
      oversized ? 'Vượt giới hạn upload' : 'Multipart không hợp lệ hoặc sai tên trường file',
    ));
  }));
}

export default { parseMultipart, maxImageBytes, maxImageFiles, maxImagePixels, imageFormats };
