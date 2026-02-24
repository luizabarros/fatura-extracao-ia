import { EventEmitter } from 'events';
import { Response } from 'express';

export interface SseJobUpdate {
  jobId: string;
  status: 'processing' | 'completed' | 'error';
  fileName: string;
  data?: unknown;
  error?: string;
}

type SseListener = (update: SseJobUpdate) => void;

export class SseManager {
  private readonly eventBus: EventEmitter;

  constructor() {
    this.eventBus = new EventEmitter();
    this.eventBus.setMaxListeners(100);
  }

  subscribe(clientId: string, res: Response): SseListener {
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders();

    const listener: SseListener = (update) => {
      res.write(`data: ${JSON.stringify(update)}\n\n`);
    };

    this.eventBus.on(`update-${clientId}`, listener);
    return listener;
  }

  emit(clientId: string, update: SseJobUpdate): void {
    this.eventBus.emit(`update-${clientId}`, update);
  }

  unsubscribe(clientId: string, listener: SseListener): void {
    this.eventBus.off(`update-${clientId}`, listener);
  }
}

export const sseManager = new SseManager();
