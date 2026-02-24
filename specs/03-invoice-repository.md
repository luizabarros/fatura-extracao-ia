# Spec 03 — Invoice Repository

> **Pré-requisito:** Specs 00, 01 e 02 concluídos.  
> **Objetivo:** Implementar a camada de acesso ao banco de dados. Toda query ao banco passa por aqui.

---

## Contexto

O Repository isola a camada de persistência. `InvoiceService` nunca chama o Sequelize diretamente — sempre usa `InvoiceRepository`. Isso permite mockar o banco nos testes unitários do Service.

---

## 1. src/modules/invoices/invoice.dto.ts

Definir os DTOs de entrada e saída da API. Sem lógica — apenas tipos.

```typescript
// DTO de filtro para listagem
export interface ListInvoicesFilterDto {
  clientNumber?: string;
  referenceMonth?: string;  // formato: MMM/YYYY ex: SET/2024
}

// DTO de resposta de uma fatura (camelCase, enviado ao cliente)
export interface InvoiceResponseDto {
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
  createdAt: Date;
}

// DTO de resposta do dashboard de energia
export interface EnergyResultsDto {
  clientNumber?: string;        // presente se filtrado por cliente
  totalEnergyKwh: number;       // soma de all totalEnergyKwh
  totalCompensatedKwh: number;  // soma de all compensatedEnergyKwh
}

// DTO de resposta do dashboard financeiro
export interface FinancialResultsDto {
  clientNumber?: string;
  totalValueWithoutGd: number;  // soma de all totalValueWithoutGd
  totalGdSavings: number;       // soma de all gdSavings
}
```

---

## 2. src/modules/invoices/invoice.repository.ts

```typescript
import { Invoice } from './invoice.model';
import { ProcessedInvoiceData } from '../../shared/interfaces/llm.interface';
import { ListInvoicesFilterDto, InvoiceResponseDto, EnergyResultsDto, FinancialResultsDto } from './invoice.dto';

export class InvoiceRepository {

  // Persiste uma fatura processada no banco
  // Retorna o registro criado como InvoiceResponseDto
  async create(data: ProcessedInvoiceData & { fileName: string }): Promise<InvoiceResponseDto> {
    // Usar Invoice.create(data)
    // Converter o resultado para InvoiceResponseDto antes de retornar
  }

  // Lista faturas com filtros opcionais
  // Se nenhum filtro for passado, retorna todas
  async findAll(filters: ListInvoicesFilterDto): Promise<InvoiceResponseDto[]> {
    // Construir cláusula WHERE dinamicamente com Op.eq para cada filtro presente
    // Ordenar por created_at DESC
  }

  // Agrega dados de energia para o dashboard
  // Se clientNumber for passado, filtra por cliente
  async getEnergyResults(clientNumber?: string): Promise<EnergyResultsDto> {
    // Usar sequelize.fn('SUM', ...) para somar totalEnergyKwh e compensatedEnergyKwh
    // Retornar EnergyResultsDto
  }

  // Agrega dados financeiros para o dashboard
  // Se clientNumber for passado, filtra por cliente
  async getFinancialResults(clientNumber?: string): Promise<FinancialResultsDto> {
    // Usar sequelize.fn('SUM', ...) para somar totalValueWithoutGd e gdSavings
    // Retornar FinancialResultsDto
  }
}
```

### Regras de implementação:

- **Nunca expor o model Sequelize fora do repository** — sempre converter para DTO antes de retornar
- Filtros são opcionais: construir o objeto `where` dinamicamente
- Queries de agregação devem usar `attributes` com `sequelize.fn` e `sequelize.col`
- Sem `any` — usar `Op` do Sequelize tipado

### Exemplo de query de agregação esperada:

```typescript
// O resultado do Sequelize para agregações vem como objeto plano
// Deve ser convertido para o DTO correspondente
const result = await Invoice.findOne({
  attributes: [
    [sequelize.fn('SUM', sequelize.col('total_energy_kwh')), 'totalEnergyKwh'],
    [sequelize.fn('SUM', sequelize.col('compensated_energy_kwh')), 'totalCompensatedKwh'],
  ],
  where: clientNumber ? { clientNumber } : {},
  raw: true,
});
```

---

## Critérios de Aceite

- [ ] `create()` persiste e retorna um `InvoiceResponseDto` com todos os campos
- [ ] `findAll({})` retorna todas as faturas
- [ ] `findAll({ clientNumber: 'X' })` retorna apenas faturas do cliente X
- [ ] `findAll({ referenceMonth: 'SET/2024' })` filtra pelo mês
- [ ] `findAll({ clientNumber: 'X', referenceMonth: 'SET/2024' })` combina os filtros
- [ ] `getEnergyResults()` retorna a soma de todos os registros
- [ ] `getEnergyResults('X')` retorna a soma filtrada pelo cliente
- [ ] `getFinancialResults()` e `getFinancialResults('X')` idem para financeiro
- [ ] Nenhum `any`
