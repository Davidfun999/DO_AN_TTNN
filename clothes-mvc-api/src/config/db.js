import db from '../database/models';

export const connectDB = async () => db.sequelize.authenticate();
export { db };
export default connectDB;
