import db from '../database/models';
import resources from '../config/resources';
import { managedFile } from '../services/image.service';
import { ApiError, errorResponse, success, fail } from '../services/serviceSupport';

async function index(_req, res) {
  try { return res.render('index', { resources }, (error, html) => error ? errorResponse(res, error) : res.send(html)); }
  catch (error) { return errorResponse(res, error); }
}
async function health(_req, res) {
  try { await db.sequelize.authenticate(); return success(res, { status: 'ok', database: 'connected' }); }
  catch (error) { return errorResponse(res, error); }
}
function schema(_req, res) { return success(res, { baseUrl: '/api/admin', resources }); }
async function image(req, res) {
  try {
    const url = `/uploads/products/${req.params.filename}`;
    const filename = managedFile(url);
    if (!filename) fail(404, 'IMAGE_NOT_FOUND', 'Không tìm thấy file ảnh');
    // Gate static delivery on a committed DB record, so pending/failed uploads are never public.
    if (!await db.AnhSanPham.findOne({ where: { DuongDan: url }, attributes: ['MaAnhSanPham'] })) fail(404, 'IMAGE_NOT_FOUND', 'Không tìm thấy file ảnh');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    return res.sendFile(filename, error => {
      if (!error) return;
      if (res.headersSent) { res.destroy(); return; }
      errorResponse(res, new ApiError(error.status === 404 || error.code === 'ENOENT' ? 404 : 500, 'IMAGE_FILE_UNAVAILABLE', 'Không đọc được file ảnh'));
    });
  } catch (error) { return errorResponse(res, error); }
}
export default { index, health, schema, image };
