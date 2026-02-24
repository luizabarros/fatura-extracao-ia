# Spec 07 — Dashboard Service + Controller

> **Pré-requisito:** Specs 00–06 concluídos.  
> **Objetivo:** Implementar os endpoints de dashboard que retornam dados consolidados de energia e financeiros.

---

## 1. src/modules/dashboard/dashboard.dto.ts

```typescript
// Reutilizar os DTOs já definidos em invoice.dto.ts
// Apenas re-exportar para manter coesão do módulo dashboard

export type { EnergyResultsDto, FinancialResultsDto } from '../invoices/invoice.dto';
```

---

## 2. src/modules/dashboard/dashboard.service.ts

```typescript
import { InvoiceRepository } from '../invoices/invoice.repository';
import { EnergyResultsDto, FinancialResultsDto } from '../invoices/invoice.dto';

export class DashboardService {
  constructor(
    private readonly invoiceRepository: InvoiceRepository,
  ) {}

  async getEnergyResults(clientNumber?: string): Promise<EnergyResultsDto> {
    return this.invoiceRepository.getEnergyResults(clientNumber);
  }

  async getFinancialResults(clientNumber?: string): Promise<FinancialResultsDto> {
    return this.invoiceRepository.getFinancialResults(clientNumber);
  }
}
```

---

## 3. src/modules/dashboard/dashboard.controller.ts

```typescript
import { Router, Request, Response, NextFunction } from 'express';
import { DashboardService } from './dashboard.service';
import { InvoiceRepository } from '../invoices/invoice.repository';

const router = Router();

const dashboardService = new DashboardService(new InvoiceRepository());

// GET /api/dashboard/energy-results
// Query param opcional: ?clientNumber=
router.get('/energy-results', async (req: Request, res: Response, next: NextFunction) => {
  // Extrair clientNumber da query (undefined se não fornecido)
  // Chamar dashboardService.getEnergyResults(clientNumber)
  // Retornar 200 com EnergyResultsDto
});

// GET /api/dashboard/financial-results
// Query param opcional: ?clientNumber=
router.get('/financial-results', async (req: Request, res: Response, next: NextFunction) => {
  // Extrair clientNumber da query (undefined se não fornecido)
  // Chamar dashboardService.getFinancialResults(clientNumber)
  // Retornar 200 com FinancialResultsDto
});

export default router;
```

---

## Respostas HTTP Esperadas

### GET /api/dashboard/energy-results — Geral
```json
HTTP 200 OK
{
  "totalEnergyKwh": 3256.50,
  "totalCompensatedKwh": 2890.00
}
```

### GET /api/dashboard/energy-results?clientNumber=7202210726
```json
HTTP 200 OK
{
  "clientNumber": "7202210726",
  "totalEnergyKwh": 526.00,
  "totalCompensatedKwh": 476.00
}
```

### GET /api/dashboard/financial-results — Geral
```json
HTTP 200 OK
{
  "totalValueWithoutGd": 4521.30,
  "totalGdSavings": -3890.50
}
```

### GET /api/dashboard/financial-results?clientNumber=7202210726
```json
HTTP 200 OK
{
  "clientNumber": "7202210726",
  "totalValueWithoutGd": 750.23,
  "totalGdSavings": -680.00
}
```

---

## Critérios de Aceite

- [ ] `GET /api/dashboard/energy-results` retorna totais consolidados de todos os clientes
- [ ] `GET /api/dashboard/energy-results?clientNumber=X` retorna totais do cliente X
- [ ] `GET /api/dashboard/financial-results` retorna totais financeiros consolidados
- [ ] `GET /api/dashboard/financial-results?clientNumber=X` filtra por cliente
- [ ] Quando `clientNumber` é fornecido, o campo `clientNumber` aparece na resposta
- [ ] Quando não filtrado, `clientNumber` não aparece na resposta
- [ ] Banco vazio retorna zeros (não erro)
- [ ] Nenhum `any`
