import { Sequelize } from 'sequelize';
import { Invoice } from '../modules/invoices/models/invoice.model';
import { env } from './env';

export const sequelize = new Sequelize({
  dialect: 'postgres',
  host: env.DB_HOST,
  port: env.DB_PORT,
  database: env.DB_NAME,
  username: env.DB_USER,
  password: env.DB_PASSWORD,
  logging: env.NODE_ENV === 'development' ? console.log : false,
  pool: {
    max: 5,
    min: 0,
    acquire: 30000,
    idle: 10000,
  },
});

Invoice.initModel(sequelize);

export async function connectDatabase(): Promise<void> {
  try {
    await sequelize.authenticate();
    await sequelize.sync({ alter: env.NODE_ENV === 'development' });
    console.log('Database connected');
  } catch (error) {
    console.error('Unable to connect to the database:', error);
    throw error;
  }
}
