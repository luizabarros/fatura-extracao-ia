import { Sequelize } from 'sequelize';
import { Invoice } from '../modules/invoices/models/invoice.model';
import { env } from './env';
import { logger } from '../shared/logger';
import { Umzug, SequelizeStorage } from 'umzug';
import path from 'path';

export const sequelize = new Sequelize({
  dialect: 'postgres',
  host: env.DB_HOST,
  port: env.DB_PORT,
  database: env.DB_NAME,
  username: env.DB_USER,
  password: env.DB_PASSWORD,
  logging: env.NODE_ENV === 'development' ? (msg) => logger.debug(msg) : false,
  pool: {
    max: 5,
    min: 0,
    acquire: 30000,
    idle: 10000,
  },
});

Invoice.initModel(sequelize);

const umzug = new Umzug({
  migrations: {
    glob: path.join(__dirname, '../database/migrations/*.{js,ts}'),
  },
  context: sequelize.getQueryInterface(),
  storage: new SequelizeStorage({ sequelize }),
  logger,
});

export async function connectDatabase(): Promise<void> {
  try {
    await sequelize.authenticate();
    await umzug.up();
    logger.info('Database connected');
  } catch (error) {
    logger.error({ error }, 'Unable to connect to the database');
    throw error;
  }
}
