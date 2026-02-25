import { DataTypes, Model, Sequelize } from 'sequelize';

export interface InvoiceAttributes {
  id: string;
  clientNumber: string;
  referenceMonth: string;
  electricEnergyKwh: number;
  electricEnergyValue: number;
  sceeeEnergyKwh: number;
  sceeeEnergyValue: number;
  compensatedEnergyKwh: number;
  compensatedEnergyValue: number;
  publicLightingContribution: number;
  totalEnergyKwh: number;
  totalValueWithoutGd: number;
  gdSavings: number;
  fileName: string;
  createdAt?: Date;
  updatedAt?: Date;
}

export type InvoiceCreationAttributes = Omit<
  InvoiceAttributes,
  'id' | 'createdAt' | 'updatedAt'
>;

export class Invoice extends Model<
  InvoiceAttributes,
  InvoiceCreationAttributes
> {
  declare id: string;
  declare clientNumber: string;
  declare referenceMonth: string;
  declare electricEnergyKwh: number;
  declare electricEnergyValue: number;
  declare sceeeEnergyKwh: number;
  declare sceeeEnergyValue: number;
  declare compensatedEnergyKwh: number;
  declare compensatedEnergyValue: number;
  declare publicLightingContribution: number;
  declare totalEnergyKwh: number;
  declare totalValueWithoutGd: number;
  declare gdSavings: number;
  declare fileName: string;
  declare createdAt?: Date;
  declare updatedAt?: Date;

  static initModel(sequelize: Sequelize): void {
    Invoice.init(
      {
        id: {
          type: DataTypes.UUID,
          allowNull: false,
          primaryKey: true,
          defaultValue: DataTypes.UUIDV4,
        },
        clientNumber: {
          type: DataTypes.STRING(20),
          allowNull: false,
          field: 'client_number',
        },
        referenceMonth: {
          type: DataTypes.STRING(10),
          allowNull: false,
          field: 'reference_month',
        },
        electricEnergyKwh: {
          type: DataTypes.DECIMAL(10, 2),
          allowNull: false,
          defaultValue: 0,
          field: 'electric_energy_kwh',
        },
        electricEnergyValue: {
          type: DataTypes.DECIMAL(10, 2),
          allowNull: false,
          defaultValue: 0,
          field: 'electric_energy_value',
        },
        sceeeEnergyKwh: {
          type: DataTypes.DECIMAL(10, 2),
          allowNull: false,
          defaultValue: 0,
          field: 'sceee_energy_kwh',
        },
        sceeeEnergyValue: {
          type: DataTypes.DECIMAL(10, 2),
          allowNull: false,
          defaultValue: 0,
          field: 'sceee_energy_value',
        },
        compensatedEnergyKwh: {
          type: DataTypes.DECIMAL(10, 2),
          allowNull: false,
          defaultValue: 0,
          field: 'compensated_energy_kwh',
        },
        compensatedEnergyValue: {
          type: DataTypes.DECIMAL(10, 2),
          allowNull: false,
          defaultValue: 0,
          field: 'compensated_energy_value',
        },
        publicLightingContribution: {
          type: DataTypes.DECIMAL(10, 2),
          allowNull: false,
          defaultValue: 0,
          field: 'public_lighting_contribution',
        },
        totalEnergyKwh: {
          type: DataTypes.DECIMAL(10, 2),
          allowNull: false,
          defaultValue: 0,
          field: 'total_energy_kwh',
        },
        totalValueWithoutGd: {
          type: DataTypes.DECIMAL(10, 2),
          allowNull: false,
          defaultValue: 0,
          field: 'total_value_without_gd',
        },
        gdSavings: {
          type: DataTypes.DECIMAL(10, 2),
          allowNull: false,
          defaultValue: 0,
          field: 'gd_savings',
        },
        fileName: {
          type: DataTypes.STRING(255),
          allowNull: false,
          field: 'file_name',
        },
      },
      {
        sequelize,
        tableName: 'invoices',
        underscored: true,
        timestamps: true,
        indexes: [
          { fields: ['client_number'] },
          { fields: ['reference_month'] },
          { fields: ['client_number', 'reference_month'] },
        ],
      },
    );
  }
}
