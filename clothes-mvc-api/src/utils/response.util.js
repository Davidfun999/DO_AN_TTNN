import { ApiError, fail } from './apiError';

export function errorResponse(res, error) {
  let normalized = error;
  if (!(error instanceof ApiError)) {
    const code = error.original?.code || error.parent?.code || error.code;
    if (error.name === 'SequelizeUniqueConstraintError') {
      const constraint = error.original?.sqlMessage || '';
      const key = constraint.includes('uq_product_code') ? 'DUPLICATE_PRODUCT_CODE'
        : constraint.includes('uq_variant_sku') ? 'DUPLICATE_SKU'
        : constraint.includes('uq_tai_khoan_ten_dang_nhap') ? 'DUPLICATE_USERNAME'
        : constraint.includes('uq_tai_khoan_email') ? 'DUPLICATE_EMAIL'
        : 'DUPLICATE_VARIANT_OPTIONS';
      const message = key === 'DUPLICATE_USERNAME' ? 'TenDangNhap đã tồn tại'
        : key === 'DUPLICATE_EMAIL' ? 'Email đã tồn tại'
        : 'Mã hàng, SKU hoặc tổ hợp màu–kích cỡ đã tồn tại';
      normalized = new ApiError(409, key, message);
    } else if (error.name === 'SequelizeForeignKeyConstraintError') {
      normalized = new ApiError(409, 'RESOURCE_IN_USE', 'Dữ liệu đang được liên kết hoặc liên kết vừa thay đổi; hãy tải lại');
    } else if (['ER_LOCK_DEADLOCK', 'ER_LOCK_WAIT_TIMEOUT'].includes(code)) {
      normalized = new ApiError(409, 'CONCURRENT_MODIFICATION', 'Có thao tác đồng thời; hãy thử lại');
    } else if (error.name?.includes('Connection') || ['ECONNREFUSED', 'ECONNRESET', 'ETIMEDOUT', 'PROTOCOL_CONNECTION_LOST'].includes(code)) {
      normalized = new ApiError(503, 'DATABASE_UNAVAILABLE', 'Tạm thời không kết nối được database');
    } else {
      console.error('Unexpected API error:', error);
      normalized = new ApiError(500, 'INTERNAL_ERROR', 'Có lỗi máy chủ');
    }
  }
  return res.status(normalized.status).json({
    errCode: normalized.status,
    errMessage: normalized.message,
    errorKey: normalized.errorKey,
    ...(normalized.errors ? { errors: normalized.errors } : {}),
    ...(normalized.details ? { details: normalized.details } : {}),
    data: null,
  });
}

export const success = (res, data, status = 200) => res.status(status).json({ errCode: 0, errMessage: 'Thành công', data });
export const listSuccess = (res, result) => res.json({ errCode: 0, errMessage: 'Thành công', ...result });

export function jsonBody(req) {
  if (!req.is('application/json')) fail(415, 'UNSUPPORTED_CONTENT_TYPE', 'Yêu cầu Content-Type: application/json');
  return req.body;
}
