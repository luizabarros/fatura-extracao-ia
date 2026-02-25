import { SendMessageCommand } from '@aws-sdk/client-sqs';
import { env } from '../config/env';
import { sqsClient } from '../config/sqs';
import { logger } from '../shared/logger';

export interface SqsMessage {
  jobId: string;
  s3Key: string;
  fileName: string;
  clientId: string;
}

export class SqsProducer {
  async sendMessage(message: SqsMessage): Promise<void> {
    try {
      const command = new SendMessageCommand({
        QueueUrl: env.SQS_QUEUE_URL,
        MessageBody: JSON.stringify(message),
      });

      await sqsClient.send(command);
    } catch (error: unknown) {
      logger.error({ error }, 'Failed to send SQS message');
      throw error;
    }
  }
}
