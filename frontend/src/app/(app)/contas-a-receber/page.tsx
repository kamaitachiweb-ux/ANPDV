import { redirect } from "next/navigation";

/** Rota antiga mantida para links e favoritos: o módulo vive em /contas-a-prazo. */
export default function ReceivablesRedirect() {
  redirect("/contas-a-prazo");
}
