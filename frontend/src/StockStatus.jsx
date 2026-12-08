export default function StockStatus({ quantity, threshold }) {
  if (quantity === 0) return <span className="stock-status stock-empty">0 · Hết hàng</span>;
  if (quantity > 0 && quantity <= threshold) return <span className="stock-status stock-warning">{quantity} · Sắp hết</span>;
  return <span>{quantity}</span>;
}
