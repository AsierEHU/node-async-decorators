import { Key, StorageResult } from "../../common";
import { BatchOutput, BatchStorage } from "../business/interfaces";

export class LocalBatchStorage implements BatchStorage {
  private readonly storage = new Map<Key, Promise<BatchOutput>>();

  get(key: Key): StorageResult<Promise<BatchOutput>> {
    const value = this.storage.get(key);
    if (value === undefined) return { value: undefined, found: false };
    return { value, found: true };
  }

  set(key: Key, value: Promise<BatchOutput>) {
    this.storage.set(key, value);
  }

  delete(key: Key) {
    this.storage.delete(key);
  }
}
