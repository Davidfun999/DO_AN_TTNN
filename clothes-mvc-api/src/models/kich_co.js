module.exports = (sequelize, D) => sequelize.define('KichCo', {
  MaKichCo: { type: D.INTEGER, primaryKey: true, autoIncrement: true },
  TenKichCo: { type: D.STRING(30), allowNull: false },
  ThuTu: { type: D.INTEGER, allowNull: false, defaultValue: 0 },
}, { tableName: 'kich_co', timestamps: false });
