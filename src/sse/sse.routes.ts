import { Router } from 'express';
import { subscribeEventsHandler } from './sse.controller';

const router = Router();

router.get('/:clientId', subscribeEventsHandler);

export default router;
