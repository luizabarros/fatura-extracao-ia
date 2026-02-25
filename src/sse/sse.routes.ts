import { Router } from 'express';
import { subscribeEventsHandler } from './sse.controller';

const router = Router();

/**
 * @swagger
 * /events/{clientId}:
 *   get:
 *     summary: SSE — Notificações em tempo real
 *     description: >
 *       Abre uma conexão Server-Sent Events (SSE) para receber atualizações
 *       do processamento de faturas em tempo real. A conexão fica aberta até
 *       o cliente desconectar.
 *
 *
 *       Eventos emitidos:
 *
 *       - `processing`: o Worker começou a processar a fatura
 *
 *       - `completed`: fatura processada e salva no banco com sucesso
 *
 *       - `error`: falha no processamento (a mensagem volta para o SQS para retry)
 *
 *
 *       Exemplo de uso no browser:
 *
 *       ```javascript
 *
 *       const es = new EventSource('http://localhost:3000/events/cliente123');
 *
 *       es.onmessage = (e) => console.log(JSON.parse(e.data));
 *
 *       ```
 *     tags: [SSE]
 *     parameters:
 *       - in: path
 *         name: clientId
 *         required: true
 *         schema:
 *           type: string
 *         description: ID do cliente (deve ser o mesmo enviado no upload)
 *         example: cliente123
 *     responses:
 *       200:
 *         description: Stream SSE aberto
 *         content:
 *           text/event-stream:
 *             schema:
 *               $ref: '#/components/schemas/SseEvent'
 *             example: |
 *               data: {"jobId":"uuid","status":"processing","fileName":"fatura.pdf"}
 *
 *               data: {"jobId":"uuid","status":"completed","fileName":"fatura.pdf","data":{...}}
 */
router.get('/:clientId', subscribeEventsHandler);

export default router;