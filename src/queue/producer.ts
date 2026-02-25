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
  private readonly maxRetries = 3;
  private readonly retryDelay = 1000;

  async sendMessage(message: SqsMessage): Promise<void> {
    for (let attempt = 1; attempt <= this.maxRetries; attempt++) {
      try {
        const command = new SendMessageCommand({
          QueueUrl: env.SQS_QUEUE_URL,
          MessageBody: JSON.stringify(message),
        });

        await sqsClient.send(command);
        return;
      } catch (error: unknown) {
        logger.warn(
          { error, attempt, maxRetries: this.maxRetries },
          `SQS sendMessage attempt ${attempt}/${this.maxRetries} failed`,
        );

        if (attempt === this.maxRetries) {
          logger.error({ error }, 'All SQS sendMessage attempts failed');
          throw error;
        }

        const delay = this.retryDelay * attempt;
        logger.info(`Retrying SQS in ${delay}ms...`);
        await new Promise((resolve) => setTimeout(resolve, delay));
      }
    }
  }
}