import { TaskQueueRunner } from "../business/taskQueueRunner";
import { TaskQueueRunnerStorage } from "../business/interfaces";

import { Key, StorageResult } from "../../common";

export class LocalTaskQueueRunnerStorage implements TaskQueueRunnerStorage {
  private readonly storage = new Map<Key, TaskQueueRunner>();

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
    const value = this.storage.get(key);
    if (value === undefined) return { value: undefined, found: false };
    return { value, found: true };
  }

  set(key: Key, value: TaskQueueRunner) {
    this.storage.set(key, value);
  }

  delete(key: Key) {
    this.storage.delete(key);
  }
}
