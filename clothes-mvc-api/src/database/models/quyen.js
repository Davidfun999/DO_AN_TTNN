module.exports = (sequelize, D) => sequelize.define('Quyen', {
  MaQuyen: { type: D.INTEGER, primaryKey: true, autoIncrement: true },
  TenMa: { type: D.STRING(60), allowNull: false, unique: true },
  TenQuyen: { type: D.STRING(120), allowNull: false },
}, { tableName: 'quyen', timestamps: false });
