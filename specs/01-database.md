# Spec 01 — Database: Model + Migration

> **Pré-requisito:** Spec 00 concluído.  
> **Objetivo:** Criar o model Sequelize da tabela `invoices` e a migration correspondente.

---

## Contexto

Todas as colunas do banco usam `snake_case`. O código TypeScript usa `camelCase`. O Sequelize faz o mapeamento via `field` em cada coluna.

---

## 1. src/config/database.ts

Inicializar a instância do Sequelize com as variáveis de ambiente validadas em `env.ts`.

```typescript
// Deve:
// - Importar env de '../config/env'
// - Criar instância Sequelize com dialect: 'postgres'
// - Configurar pool: { max: 5, min: 0, acquire: 30000, idle: 10000 }
// - Exportar a instância como `sequelize`
// - Exportar função `connectDatabase(): Promise<void>` que chama sequelize.authenticate()
//   e loga 'Database connected' ou lança erro com mensagem clara
```

---

## 2. src/modules/invoices/invoice.model.ts

### Interface dos atributos

```typescript
export interface InvoiceAttributes {
  id: string;                          // UUID
  clientNumber: string;
  referenceMonth: string;              // formato: MMM/YYYY ex: SET/2024
  electricEnergyKwh: number;
  electricEnergyValue: number;
  sceeeEnergyKwh: number;
  sceeeEnergyValue: number;
  compensatedEnergyKwh: number;
  compensatedEnergyValue: number;
  publicLightingContribution: number;
  totalEnergyKwh: number;             // calculado
  totalValueWithoutGd: number;        // calculado
  gdSavings: number;                  // calculado
  fileName: string;
  createdAt?: Date;
  updatedAt?: Date;
}

// Para criação (id é gerado automaticamente)
export type InvoiceCreationAttributes = Omit<InvoiceAttributes, 'id' | 'createdAt' | 'updatedAt'>;
```

### Model Sequelize

```typescript
// Deve estender Model<InvoiceAttributes, InvoiceCreationAttributes>
// Cada campo deve ter `field: 'snake_case_name'` para o mapeamento banco ↔ código

// Mapeamento de campos:
// clientNumber          → client_number
// referenceMonth        → reference_month
// electricEnergyKwh     → electric_energy_kwh
// electricEnergyValue   → electric_energy_value
// sceeeEnergyKwh        → sceee_energy_kwh
// sceeeEnergyValue      → sceee_energy_value
// compensatedEnergyKwh  → compensated_energy_kwh
// compensatedEnergyValue→ compensated_energy_value
// publicLightingContribution → public_lighting_contribution
// totalEnergyKwh        → total_energy_kwh
// totalValueWithoutGd   → total_value_without_gd
// gdSavings             → gd_savings
// fileName              → file_name

// Configurações do model:
// - tableName: 'invoices'
// - underscored: true
// - timestamps: true

// UUID gerado automaticamente via DataTypes.UUIDV4 como defaultValue do id

// Índices:
// - { fields: ['client_number'] }
// - { fields: ['reference_month'] }
// - { fields: ['client_number', 'reference_month'] } (índice composto para filtros combinados)
```

---

## 3. src/database/migrations/001-create-invoices.ts

```typescript
// Migration Sequelize (QueryInterface)
// up: criar tabela `invoices` com todas as colunas em snake_case
// down: dropar tabela `invoices`

// Colunas:
// id                          UUID PRIMARY KEY DEFAULT gen_random_uuid()
// client_number               VARCHAR(20) NOT NULL
// reference_month             VARCHAR(10) NOT NULL
// electric_energy_kwh         DECIMAL(10,2) NOT NULL DEFAULT 0
// electric_energy_value       DECIMAL(10,2) NOT NULL DEFAULT 0
// sceee_energy_kwh            DECIMAL(10,2) NOT NULL DEFAULT 0
// sceee_energy_value          DECIMAL(10,2) NOT NULL DEFAULT 0
// compensated_energy_kwh      DECIMAL(10,2) NOT NULL DEFAULT 0
// compensated_energy_value    DECIMAL(10,2) NOT NULL DEFAULT 0
// public_lighting_contribution DECIMAL(10,2) NOT NULL DEFAULT 0
// total_energy_kwh            DECIMAL(10,2) NOT NULL DEFAULT 0
// total_value_without_gd      DECIMAL(10,2) NOT NULL DEFAULT 0
// gd_savings                  DECIMAL(10,2) NOT NULL DEFAULT 0
// file_name                   VARCHAR(255) NOT NULL
// created_at                  TIMESTAMP WITH TIME ZONE NOT NULL
// updated_at                  TIMESTAMP WITH TIME ZONE NOT NULL

// Após criar a tabela, criar os índices:
// CREATE INDEX idx_invoices_client_number ON invoices(client_number)
// CREATE INDEX idx_invoices_reference_month ON invoices(reference_month)
// CREATE INDEX idx_invoices_client_month ON invoices(client_number, reference_month)
```

---

## 4. Inicialização do Model

No arquivo `src/config/database.ts`, após criar a instância Sequelize, chamar `Invoice.initModel(sequelize)` (ou equivalente) para associar o model à conexão.

O model deve exportar um método estático `initModel(sequelize: Sequelize): void`.

---

## Critérios de Aceite

- [ ] `Invoice.create({ ... })` persiste um registro com todos os campos
- [ ] `Invoice.findAll({ where: { clientNumber: 'X' } })` retorna apenas registros daquele cliente
- [ ] `Invoice.findAll({ where: { referenceMonth: 'SET/2024' } })` filtra corretamente
- [ ] Os nomes das colunas no banco estão em `snake_case`
- [ ] Os atributos no código TypeScript estão em `camelCase`
- [ ] Nenhum `any` no código
