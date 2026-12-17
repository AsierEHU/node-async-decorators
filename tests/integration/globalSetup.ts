import * as dotenv from "dotenv";
import { execFileSync } from "node:child_process";
import { Socket } from "node:net";

/**
 * Jest global setup for the integration tests: makes sure a Redis instance is
 * running before any test file starts.
 *
 * - If Redis already answers on REDIS_HOST:REDIS_PORT (your own instance, the
 *   CI service or a container from a previous run), it does nothing.
 * - Otherwise, if the host is local, it starts the Docker container
 *   CONTAINER_NAME (creating it the first time) and waits until Redis answers.
 *
 * The container is left running after the tests, so the next runs start
 * faster. Stop it with `docker stop node-async-decorators-redis`.
 */

const CONTAINER_NAME = "node-async-decorators-redis";
// Same version as the Redis service in .github/workflows/ci.yml.
const REDIS_IMAGE = "redis:8";
const READY_TIMEOUT_MS = 30_000;
const LOCAL_HOSTS = ["127.0.0.1", "localhost", "::1"];

export default async function globalSetup(): Promise<void> {
  dotenv.config({ quiet: true });
  const host = process.env.REDIS_HOST || "127.0.0.1";
  const port = Number(process.env.REDIS_PORT) || 6379;
  const password = process.env.REDIS_PASSWORD || "";

  if (await isRedisUp(host, port, password)) return;

  if (!LOCAL_HOSTS.includes(host)) {
    throw new Error(
      `Redis is not reachable at ${host}:${port}. ` +
        "It is not a local host, so it cannot be started with Docker: start it yourself."
    );
  }

  startContainer(port, password);
  await waitForRedis(host, port, password);
}

function startContainer(port: number, password: string): void {
  const docker = (...args: string[]) =>
    execFileSync("docker", args, { encoding: "utf8", stdio: "pipe" }).trim();

  try {
    docker("version");
  } catch {
    throw new Error(
      `Redis is not reachable at 127.0.0.1:${port} and Docker is not available ` +
        "to start it. Install and start Docker, or start Redis yourself (see CONTRIBUTING.md)."
    );
  }

  let exists = true;
  try {
    docker("container", "inspect", CONTAINER_NAME);
  } catch {
    exists = false;
  }

  if (exists) {
    console.log(
      `\nStarting the existing Docker container ${CONTAINER_NAME}...`
    );
    docker("start", CONTAINER_NAME);
    return;
  }

  console.log(
    `\nRedis is not running: starting it in the Docker container ${CONTAINER_NAME} (${REDIS_IMAGE}, port ${port})...`
  );
  docker(
    "run",
    "--detach",
    "--name",
    CONTAINER_NAME,
    "--publish",
    `${port}:6379`,
    REDIS_IMAGE,
    // Same password as the tests use (see .env.example), if any.
    ...(password ? ["redis-server", "--requirepass", password] : [])
  );
}

async function waitForRedis(
  host: string,
  port: number,
  password: string
): Promise<void> {
  const deadline = Date.now() + READY_TIMEOUT_MS;
  while (Date.now() < deadline) {
    if (await isRedisUp(host, port, password)) return;
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  throw new Error(
    `Redis did not answer at ${host}:${port} after ${READY_TIMEOUT_MS / 1000} s. ` +
      `Check the container with \`docker logs ${CONTAINER_NAME}\`.`
  );
}

/**
 * Sends PING (after AUTH, if there is a password) with the plain Redis
 * protocol and resolves true if Redis answers PONG. Any other answer (e.g.
 * LOADING while Redis starts), a refused connection or a timeout is false.
 */
function isRedisUp(
  host: string,
  port: number,
  password: string
): Promise<boolean> {
  return new Promise((resolve) => {
    const socket = new Socket();
    let received = "";
    const done = (up: boolean) => {
      socket.destroy();
      resolve(up);
    };
    socket.setTimeout(1000, () => done(false));
    socket.once("error", () => done(false));
    socket.on("data", (data) => {
      received += data.toString();
      if (received.includes("+PONG")) done(true);
      else if (received.includes("-")) done(false);
    });
    socket.connect(port, host, () => {
      const commands = password ? [["AUTH", password], ["PING"]] : [["PING"]];
      socket.write(commands.map(toRespCommand).join(""));
    });
  });
}

/** Encodes a command as a RESP array of bulk strings. */
function toRespCommand(args: string[]): string {
  return (
    `*${args.length}\r\n` +
    args.map((arg) => `$${Buffer.byteLength(arg)}\r\n${arg}\r\n`).join("")
  );
}
