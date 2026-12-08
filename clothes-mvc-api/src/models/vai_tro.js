module.exports = (sequelize, D) => sequelize.define('VaiTro', {
  MaVaiTro: { type: D.INTEGER, primaryKey: true, autoIncrement: true },
  TenMa: { type: D.STRING(40), allowNull: false, unique: true },
  TenVaiTro: { type: D.STRING(100), allowNull: false },
}, { tableName: 'vai_tro', timestamps: false });
