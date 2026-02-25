import { Request, Response } from 'express';
import { sseManager } from './sse.manager';

export const subscribeEventsHandler = (req: Request, res: Response): void => {
  const rawClientId = req.params.clientId;
  const clientId =
    typeof rawClientId === 'string' ? rawClientId : rawClientId[0];
  const listener = sseManager.subscribe(clientId, res);

  req.on('close', () => {
    sseManager.unsubscribe(clientId, listener);
  });
};
