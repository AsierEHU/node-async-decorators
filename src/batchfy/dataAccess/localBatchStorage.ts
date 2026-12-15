import { Key, StorageResult } from "../../common";
import { BatchOutput, BatchStorage } from "../business/interfaces";

export class LocalBatchStorage implements BatchStorage {
  private readonly storage: Record<Key, Promise<BatchOutput>>;

  constructor() {
    this.storage = {};
  }

  get(key: Key): StorageResult<Promise<BatchOutput>> {
    if (!(key in this.storage)) return { value: undefined, found: false };
    return { value: this.storage[key], found: true };
  }

  set(key: Key, value: Promise<BatchOutput>) {
    this.storage[key] = value;
  }

  delete(key: Key) {
    delete this.storage[key];
  }
}
