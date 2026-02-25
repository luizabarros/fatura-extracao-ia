import {
  DeleteObjectCommand,
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { createWriteStream } from 'fs';
import { pipeline } from 'stream/promises';
import { Readable } from 'stream';
import { env } from '../../config/env';
import {
  IStorageService,
  StorageUploadInput,
} from '../interfaces/storage.interface';
import { logger } from '../logger';

export class S3StorageService implements IStorageService {
  private readonly maxRetries = 3;
  private readonly retryDelay = 1000;

  constructor(
    private readonly client: S3Client,
    private readonly bucket: string = env.S3_BUCKET,
  ) {}

  async uploadObject(input: StorageUploadInput): Promise<string> {
    for (let attempt = 1; attempt <= this.maxRetries; attempt++) {
      try {
        const command = new PutObjectCommand({
          Bucket: this.bucket,
          Key: input.key,
          Body: input.body,
          ContentType: input.contentType,
        });

        await this.client.send(command);
        return input.key;
      } catch (error: unknown) {
        logger.warn(
          { error, attempt, maxRetries: this.maxRetries },
          `S3 uploadObject attempt ${attempt}/${this.maxRetries} failed`,
        );

        if (attempt === this.maxRetries) {
          logger.error({ error }, 'All S3 uploadObject attempts failed');
          throw error;
        }

        const delay = this.retryDelay * attempt;
        logger.info(`Retrying S3 upload in ${delay}ms...`);
        await new Promise((resolve) => setTimeout(resolve, delay));
      }
    }

    throw new Error('Unreachable: exhausted all retries');
  }

  async downloadToFile(key: string, filePath: string): Promise<void> {
    for (let attempt = 1; attempt <= this.maxRetries; attempt++) {
      try {
        const command = new GetObjectCommand({
          Bucket: this.bucket,
          Key: key,
        });

        const response = await this.client.send(command);
        const body = response.Body;

        if (!body) {
          throw new Error('S3 object body is empty.');
        }

        if (body instanceof Readable) {
          await pipeline(body, createWriteStream(filePath));
          return;
        }

        if (
          typeof (body as { transformToByteArray?: () => Promise<Uint8Array> })
            .transformToByteArray === 'function'
        ) {
          const bytes = await (
            body as { transformToByteArray: () => Promise<Uint8Array> }
          ).transformToByteArray();
          await pipeline(Readable.from(bytes), createWriteStream(filePath));
          return;
        }

        throw new Error('Unsupported S3 response body type.');
      } catch (error: unknown) {
        logger.warn(
          { error, attempt, maxRetries: this.maxRetries },
          `S3 downloadToFile attempt ${attempt}/${this.maxRetries} failed`,
        );

        if (attempt === this.maxRetries) {
          logger.error({ error }, 'All S3 downloadToFile attempts failed');
          throw error;
        }

        const delay = this.retryDelay * attempt;
        logger.info(`Retrying S3 download in ${delay}ms...`);
        await new Promise((resolve) => setTimeout(resolve, delay));
      }
    }

    throw new Error('Unreachable: exhausted all retries');
  }

  async deleteObject(key: string): Promise<void> {
    try {
      const command = new DeleteObjectCommand({
        Bucket: this.bucket,
        Key: key,
      });

      await this.client.send(command);
    } catch (error: unknown) {
      // Delete failures são logados mas não lançam erro
      // O objeto será limpo manualmente ou por lifecycle policy
      logger.error({ error, key }, 'Failed to delete S3 object');
    }
  }
}