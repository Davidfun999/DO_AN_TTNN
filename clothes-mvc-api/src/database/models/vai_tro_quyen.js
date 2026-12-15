module.exports = (sequelize, D) => sequelize.define('VaiTroQuyen', {
  MaVaiTro: { type: D.INTEGER, primaryKey: true },
  MaQuyen: { type: D.INTEGER, primaryKey: true },
}, { tableName: 'vai_tro_quyen', timestamps: false });
