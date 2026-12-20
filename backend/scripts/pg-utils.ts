import path from "node:path";
import { fileURLToPath } from "node:url";
import fs from "node:fs";
import EmbeddedPostgres from "embedded-postgres";

export const backendRoot = path.resolve(fileURLToPath(new URL("..", import.meta.url)));

export interface EmbeddedDbConfig {
  databaseDir: string;
  port: number;
  databaseName: string;
  persistent: boolean;
}

export function createEmbeddedPostgres(config: EmbeddedDbConfig) {
  return new EmbeddedPostgres({
    databaseDir: config.databaseDir,
    port: config.port,
    user: "postgres",
    password: "postgres",
    persistent: config.persistent,
    autoRehydrateSymlinks: true,
    onLog: (message) => {
      if (/ready to accept connections|database system is/i.test(message)) {
        console.log(`[postgres] ${message}`);
      }
    },
    onError: (error) => {
      const message = error instanceof Error ? error.message : String(error);
      if (!/already exists/i.test(message)) console.error(`[postgres] ${message}`);
    },
  });
}

export async function isDatabaseUp(port: number, database = "postgres"): Promise<boolean> {
  const { Client } = await import("pg");
  const client = new Client({
    host: "127.0.0.1",
    port,
    user: "postgres",
    password: "postgres",
    database,
    connectionTimeoutMillis: 1000,
  });
  try {
    await client.connect();
    await client.query("SELECT 1");
    return true;
  } catch {
    return false;
  } finally {
    await client.end().catch(() => undefined);
  }
}

export async function ensureDatabase(
  pg: EmbeddedPostgres,
  databaseName: string,
): Promise<void> {
  const client = pg.getPgClient();
  await client.connect();
  try {
    const result = await client.query("SELECT 1 FROM pg_database WHERE datname = $1", [
      databaseName,
    ]);
    if (result.rowCount === 0) {
      await client.query(`CREATE DATABASE "${databaseName}"`);
      console.log(`[postgres] banco "${databaseName}" criado.`);
    }
  } finally {
    await client.end();
  }
}

export function clusterInitialized(config: EmbeddedDbConfig): boolean {
  return fs.existsSync(path.join(config.databaseDir, "PG_VERSION"));
}
