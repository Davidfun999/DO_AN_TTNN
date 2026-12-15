import authService from '../services/authService';
import { errorResponse } from '../utils/response.util';
import { fail } from '../utils/apiError';

export function requireAuth(req, res, next) {
  authService.authenticateRequest(req)
    .then(account => {
      req.account = account;
      next();
    })
    .catch(error => errorResponse(res, error));
}

export function requireRoles(...allowedRoles) {
  return (req, res, next) => {
    authService.authenticateRequest(req)
      .then(account => {
        const roleCode = account?.VaiTro?.TenMa;
        if (!allowedRoles.includes(roleCode)) {
          fail(403, 'FORBIDDEN', 'Bạn không có quyền thực hiện thao tác này');
        }
        req.account = account;
        next();
      })
      .catch(error => errorResponse(res, error));
  };
}

export default { requireAuth, requireRoles };
