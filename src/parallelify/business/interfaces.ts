import { AsyncFunction, Key, StorageResult } from "../../common";
import { TaskQueueRunner } from "./taskQueueRunner";

export type ParallelOutput = unknown;
export type ParallelFunc = AsyncFunction;
export interface TaskQueueRunnerStorage {
  getOrCreate(
    key: Key,
    constructorParams: ConstructorParameters<typeof TaskQueueRunner>
  ): TaskQueueRunner;
  get(key: Key): StorageResult<TaskQueueRunner>;
  set(key: Key, value: TaskQueueRunner): void;
  delete(key: Key): void;
}
export interface ParallelConfiguration<
  P extends unknown[] = unknown[],
  C = unknown,
> {
  storage(): TaskQueueRunnerStorage;
  onError(error: unknown): void;
  context(params: P): C;
  contextKey(context: C): Key;
  concurrency: number;
}
export type Task = () => Promise<ParallelOutput>;
