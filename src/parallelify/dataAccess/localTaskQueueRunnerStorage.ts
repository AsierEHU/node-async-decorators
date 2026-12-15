import { TaskQueueRunner } from "../business/taskQueueRunner";
import { TaskQueueRunnerStorage } from "../business/interfaces";

import { Key, StorageResult } from "../../common";

export class LocalTaskQueueRunnerStorage implements TaskQueueRunnerStorage {
  private readonly storage: Record<Key, TaskQueueRunner>;

  constructor() {
    this.storage = {};
  }

  getOrCreate(
    key: Key,
    constructorParams: ConstructorParameters<typeof TaskQueueRunner>
  ) {
    const result = this.get(key);
    if (result.found) return result.value;
    const taskQueueRunner = new TaskQueueRunner(...constructorParams);
    this.set(key, taskQueueRunner);
    return taskQueueRunner;
  }

  get(key: Key): StorageResult<TaskQueueRunner> {
    if (!(key in this.storage)) return { value: undefined, found: false };
    return { value: this.storage[key], found: true };
  }

  set(key: Key, value: TaskQueueRunner) {
    this.storage[key] = value;
  }

  delete(key: Key) {
    delete this.storage[key];
  }
}
