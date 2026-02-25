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
  dialectOptions: env.DB_SSL
    ? {
        ssl: {
          require: true,
          rejectUnauthorized: false,
        },
      }
    : undefined,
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

export async function connectDatabase(runMigrations = true): Promise<void> {
  const maxRetries = 10;
  const retryDelay = 3000;

  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      await sequelize.authenticate();
      if (runMigrations) {
        await umzug.up();
      }
      logger.info('Database connected');
      return;
    } catch (error) {
      logger.error(error);
      logger.warn(`Database connection attempt ${attempt}/${maxRetries} failed`);
      if (attempt === maxRetries) {
        logger.error({ error }, 'Unable to connect to the database');
        throw error;
      }
      await new Promise((resolve) => setTimeout(resolve, retryDelay));
    }
  }
}
