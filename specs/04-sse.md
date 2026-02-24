# Spec 04 — SSE Manager

> **Pré-requisito:** Spec 00 concluído.  
> **Objetivo:** Implementar o gerenciador de Server-Sent Events (SSE) para notificações em tempo real.

---

## Contexto

O SSE permite que o frontend receba atualizações do processamento sem fazer polling. O Worker emite eventos via `SseManager` após processar cada fatura. A API expõe o endpoint `/events/:clientId` que mantém a conexão aberta.

**Importante:** O `SseManager` usa um `EventEmitter` interno. É um singleton — uma única instância compartilhada entre a API e o Worker (mesmo processo EC2).

---

## 1. src/sse/sse.manager.ts

```typescript
import { EventEmitter } from 'events';
import { Response } from 'express';

// Tipos dos eventos SSE
export interface SseJobUpdate {
  jobId: string;
  status: 'processing' | 'completed' | 'error';
  fileName: string;
  data?: unknown;        // dados da fatura em caso de sucesso
  error?: string;        // mensagem de erro em caso de falha
}

export class SseManager {
  private readonly eventBus: EventEmitter;

  constructor() {
    this.eventBus = new EventEmitter();
    // Aumentar limite de listeners para suportar múltiplos clientes simultâneos
    this.eventBus.setMaxListeners(100);
  }

  // Registra um cliente SSE e mantém a conexão aberta
  // Deve configurar os headers corretos e fazer cleanup ao desconectar
  subscribe(clientId: string, res: Response): void {
    // Headers obrigatórios:
    // Content-Type: text/event-stream
    // Cache-Control: no-cache
    // Connection: keep-alive
    // X-Accel-Buffering: no  (importante para Nginx no EC2)

    // res.flushHeaders() após configurar headers

    // Listener que escreve no stream
    // res.write(`data: ${JSON.stringify(update)}\n\n`)

    // Cleanup: remover listener quando cliente desconectar
    // req.on('close', ...) é feito no controller — aqui apenas registrar o listener
  }

  // Emite atualização para um clientId específico
  emit(clientId: string, update: SseJobUpdate): void {
    this.eventBus.emit(`update-${clientId}`, update);
  }

  // Remove todos os listeners de um cliente (chamado no cleanup do controller)
  unsubscribe(clientId: string, listener: (update: SseJobUpdate) => void): void {
    this.eventBus.off(`update-${clientId}`, listener);
  }
}

// Exportar singleton
export const sseManager = new SseManager();
```

---

## 2. Endpoint SSE no Router (implementar no invoice.controller.ts — Spec 06)

O controller deve expor:

```
GET /events/:clientId
```

Fluxo:
1. Configurar headers SSE
2. Chamar `sseManager.subscribe(clientId, res)`
3. No evento `req.on('close')`, chamar `sseManager.unsubscribe()` para limpeza

---

## Critérios de Aceite

- [ ] Conectar em `/events/cliente123` mantém a conexão aberta
- [ ] Chamar `sseManager.emit('cliente123', update)` envia o evento para o cliente conectado
- [ ] Desconectar o cliente remove o listener (sem memory leak)
- [ ] Múltiplos clientes com IDs diferentes não interferem entre si
- [ ] Nenhum `any`
