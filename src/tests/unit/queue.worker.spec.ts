import fs from 'fs';
import { SqsWorker } from '../../queue/worker';
import { ILLMService } from '../../shared/interfaces/llm.interface';
import { IStorageService } from '../../shared/interfaces/storage.interface';
import { InvoiceRepository } from '../../modules/invoices/repositories/invoice.repository';
import { sseManager } from '../../sse/sse.manager';
import { sqsClient } from '../../config/sqs';

jest.mock('../../config/sqs', () => ({
  sqsClient: {
    send: jest.fn(),
  },
}));

describe('SqsWorker', () => {
  const geminiService: ILLMService = {
    extractInvoiceData: jest.fn(),
  };

  const storageService: IStorageService = {
    uploadObject: jest.fn(),
    downloadToFile: jest.fn(async (_key: string, filePath: string) => {
      await fs.promises.writeFile(filePath, 'pdf');
    }),
    deleteObject: jest.fn(),
  };

  const invoiceRepository = {
    create: jest.fn(),
  } as unknown as InvoiceRepository;

  const message = {
    jobId: 'job-1',
    s3Key: 'invoices/client-1/job-1-file.pdf',
    fileName: 'file.pdf',
    clientId: 'client-1',
  };

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('processes message and emits completed event', async () => {
    const worker = new SqsWorker(geminiService, invoiceRepository, storageService);
    (geminiService.extractInvoiceData as jest.Mock).mockResolvedValue({
      clientNumber: '123',
      referenceMonth: 'JAN/2024',
      electricEnergyKwh: 1,
      electricEnergyValue: 2,
      sceeeEnergyKwh: 3,
      sceeeEnergyValue: 4,
      compensatedEnergyKwh: 5,
      compensatedEnergyValue: 6,
      publicLightingContribution: 7,
    });

    (invoiceRepository.create as jest.Mock).mockResolvedValue({
      id: 'inv-1',
      clientNumber: '123',
      referenceMonth: 'JAN/2024',
      electricEnergyKwh: 1,
      electricEnergyValue: 2,
      sceeeEnergyKwh: 3,
      sceeeEnergyValue: 4,
      compensatedEnergyKwh: 5,
      compensatedEnergyValue: 6,
      publicLightingContribution: 7,
      totalEnergyKwh: 4,
      totalValueWithoutGd: 13,
      gdSavings: 6,
      fileName: 'file.pdf',
      createdAt: new Date(),
    });

    const sendMock = sqsClient.send as jest.Mock;
    let receiveCount = 0;
    sendMock.mockImplementation(async (command) => {
      if (command.constructor.name === 'ReceiveMessageCommand') {
        receiveCount += 1;
        if (receiveCount === 1) {
          return {
            Messages: [
              {
                Body: JSON.stringify(message),
                ReceiptHandle: 'receipt-1',
              },
            ],
          };
        }
        worker.stop();
        return { Messages: [] };
      }
      return {};
    });

    const emitSpy = jest.spyOn(sseManager, 'emit');
    worker.start();

    await new Promise((resolve) => setTimeout(resolve, 200));

    expect(storageService.downloadToFile).toHaveBeenCalledWith(
      message.s3Key,
      expect.any(String),
    );
    expect(geminiService.extractInvoiceData).toHaveBeenCalledWith(
      expect.any(String),
      message.fileName,
    );
    expect(invoiceRepository.create).toHaveBeenCalledTimes(1);
    expect(emitSpy).toHaveBeenCalledWith(message.clientId, {
      jobId: message.jobId,
      status: 'processing',
      fileName: message.fileName,
    });
    expect(emitSpy).toHaveBeenCalledWith(message.clientId, {
      jobId: message.jobId,
      status: 'completed',
      fileName: message.fileName,
      data: expect.any(Object),
    });
    expect(sqsClient.send).toHaveBeenCalledTimes(3);
  });

  it('emits error event and does not delete SQS message on failure', async () => {
    const worker = new SqsWorker(geminiService, invoiceRepository, storageService);
    (geminiService.extractInvoiceData as jest.Mock).mockRejectedValue(
      new Error('LLM error'),
    );

    const sendMock = sqsClient.send as jest.Mock;
    let receiveCount = 0;
    sendMock.mockImplementation(async (command) => {
      if (command.constructor.name === 'ReceiveMessageCommand') {
        receiveCount += 1;
        if (receiveCount === 1) {
          return {
            Messages: [
              {
                Body: JSON.stringify(message),
                ReceiptHandle: 'receipt-2',
              },
            ],
          };
        }
        worker.stop();
        return { Messages: [] };
      }
      return {};
    });

    const emitSpy = jest.spyOn(sseManager, 'emit');
    worker.start();

    await new Promise((resolve) => setTimeout(resolve, 200));

    expect(invoiceRepository.create).not.toHaveBeenCalled();
    expect(emitSpy).toHaveBeenCalledWith(message.clientId, {
      jobId: message.jobId,
      status: 'error',
      fileName: message.fileName,
      error: 'Failed to process document.',
    });
    expect(sqsClient.send).toHaveBeenCalledTimes(2);
  });
});
