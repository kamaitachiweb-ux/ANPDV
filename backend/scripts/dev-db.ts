import path from "node:path";
import {
  backendRoot,
  clusterInitialized,
  createEmbeddedPostgres,
  ensureDatabase,
  isDatabaseUp,
  type EmbeddedDbConfig,
} from "./pg-utils.js";

const config: EmbeddedDbConfig = {
  databaseDir: path.join(backendRoot, ".pgdata"),
  port: 5433,
  databaseName: "erp_pos",
  persistent: true,
};

async function main() {
  const up = await isDatabaseUp(config.port);
  if (up) {
    console.log(
      `[postgres] Já existe um PostgreSQL escutando na porta ${config.port}. Usando a instância existente.`,
    );
    console.log("[postgres] Este processo pode ser encerrado (Ctrl+C).");
    // Mantém o processo vivo apenas para o caso de ter sido iniciado agora.
    setInterval(() => undefined, 60_000);
    return;
  }

  const pg = createEmbeddedPostgres(config);
  if (!clusterInitialized(config)) {
    console.log("[postgres] Inicializando cluster local...");
    await pg.initialise();
  }
  await pg.start();
  await ensureDatabase(pg, config.databaseName);

  console.log("");
  console.log("==============================================================");
  console.log(" PostgreSQL local pronto");
  console.log(` Porta:  ${config.port}`);
  console.log(` Banco:  ${config.databaseName}`);
  console.log(` Dados:  ${config.databaseDir}`);
  console.log(" Deixe este terminal aberto enquanto desenvolve.");
  console.log("==============================================================");
  console.log("");

  const stop = async () => {
    console.log("\n[postgres] Encerrando banco local...");
    await pg.stop().catch(() => undefined);
    process.exit(0);
  };
  process.on("SIGINT", () => void stop());
  process.on("SIGTERM", () => void stop());
  setInterval(() => undefined, 60_000);
}

main().catch((error) => {
  console.error("[postgres] Falha ao iniciar:", error);
  process.exit(1);
});
