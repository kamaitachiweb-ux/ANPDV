import { redirect } from "next/navigation";

/** Rota antiga mantida para links e favoritos: o módulo vive em /contas-a-receber. */
export default function ReceivablesRedirect() {
  redirect("/contas-a-receber");
}
