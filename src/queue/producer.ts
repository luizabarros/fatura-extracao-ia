import { SendMessageCommand } from '@aws-sdk/client-sqs';
import { env } from '../config/env';
import { sqsClient } from '../config/sqs';

export interface SqsMessage {
  jobId: string;
  filePath: string;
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
      console.error('Failed to send SQS message:', error);
      throw error;
    }
  }
}
