export type StorageUploadInput = {
  key: string;
  body: Buffer;
  contentType: string;
};

export interface IStorageService {
  uploadObject(input: StorageUploadInput): Promise<string>;
  downloadToFile(key: string, filePath: string): Promise<void>;
  deleteObject(key: string): Promise<void>;
}
