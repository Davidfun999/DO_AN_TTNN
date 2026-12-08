import db from '../models';
const connectDB = async () => db.sequelize.authenticate();
export default connectDB;
