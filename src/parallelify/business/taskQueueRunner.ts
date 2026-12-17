import { callAsync } from "../../common";
import { Task } from "./interfaces";

export class TaskQueueRunner {
  // FIFO queue: `Array.shift()` is O(n) on large arrays, so tasks are read
  // from `queueHead` and the consumed ones are dropped in batches.
  private taskQueue: Task[] = [];
  private queueHead = 0;
  private runningPromises = 0;
  private readonly concurrency: number;
  private readonly onFinished: () => void;

  constructor({
    concurrency,
    onFinished,
  }: {
    concurrency: number;
    onFinished: () => void;
  }) {
    this.concurrency = concurrency;
    this.onFinished = onFinished;
  }

  push(task: Task) {
    this.taskQueue.push(task);
    this.runNextTasks();
  }

  private get pendingTasks() {
    return this.taskQueue.length - this.queueHead;
  }

  private nextTask(): Task {
    const task = this.taskQueue[this.queueHead] as Task;
    this.queueHead++;
    // Drops the consumed tasks once they are half of the array (amortized O(1)).
    if (this.queueHead * 2 >= this.taskQueue.length) {
      this.taskQueue = this.taskQueue.slice(this.queueHead);
      this.queueHead = 0;
    }
    return task;
  }

  private runNextTasks() {
    while (this.runningPromises < this.concurrency && this.pendingTasks) {
      const task = this.nextTask();
      this.runningPromises++;
      callAsync(task)
        .finally(() => {
          this.runningPromises--;
          if (this.pendingTasks) this.runNextTasks();
          // Only when nothing is running: the runner can be discarded safely.
          else if (this.runningPromises === 0) this.onFinished();
        })
        .catch(() => {
          return;
        });
    }
  }
}
