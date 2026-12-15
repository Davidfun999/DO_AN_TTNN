import express from 'express';
import categories from '../controllers/danhMucController';
import sizes from '../controllers/kichCoController';
import colors from '../controllers/mauSacController';
import products from '../controllers/sanPhamController';
import images from '../controllers/anhSanPhamController';
import variants from '../controllers/bienTheController';

const router = express.Router();

router.get('/categories/tree', categories.tree);
router.patch('/categories/:id/visibility', categories.visibility);
router.patch('/sizes/order', sizes.order);

for (const [url, controller] of [['categories', categories], ['sizes', sizes], ['colors', colors]]) {
  router.get(`/${url}`, controller.list);
  router.get(`/${url}/:id`, controller.get);
  router.post(`/${url}`, controller.create);
  router.patch(`/${url}/:id`, controller.update);
  router.delete(`/${url}/:id`, controller.remove);
}

router.get('/products', products.list);
router.get('/products/next-code', products.nextCode);
router.get('/products/:productId', products.get);
router.post('/products', products.create);
router.patch('/products/:productId', products.update);
router.patch('/products/:productId/status', products.status);
router.delete('/products/:productId', products.remove);

const imageUrl = '/products/:productId/images';
router.get(imageUrl, images.list);
router.get(`${imageUrl}/:imageId`, images.get);
router.post(imageUrl, images.create);
router.patch(`${imageUrl}/:imageId/file`, images.replace);
router.patch(`${imageUrl}/:imageId/status`, images.status);
router.delete(`${imageUrl}/:imageId`, images.remove);

const variantUrl = '/products/:productId/variants';
router.get(variantUrl, variants.list);
router.get(`${variantUrl}/:variantId`, variants.get);
router.post(variantUrl, variants.create);
router.patch(`${variantUrl}/:variantId`, variants.update);
router.patch(`${variantUrl}/:variantId/image`, variants.image);
router.patch(`${variantUrl}/:variantId/status`, variants.status);
router.patch(`${variantUrl}/:variantId/threshold`, variants.threshold);
router.patch(`${variantUrl}/:variantId/stock`, variants.stock);
router.delete(`${variantUrl}/:variantId`, variants.remove);

export default router;
