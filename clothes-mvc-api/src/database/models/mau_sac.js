module.exports = (sequelize, D) => sequelize.define('MauSac', {
  MaMau: { type: D.INTEGER, primaryKey: true, autoIncrement: true },
  TenMau: { type: D.STRING(60), allowNull: false },
  MaHex: { type: D.CHAR(7), allowNull: true },
}, { tableName: 'mau_sac', timestamps: false });
