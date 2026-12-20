import type { PaymentMethod } from "./types";

export interface PaymentAuthorizationRequest {
  method: PaymentMethod;
  amountCents: number;
  installments?: number;
  identification?: string;
}

export interface PaymentAuthorization {
  method: PaymentMethod;
  amountCents: number;
  status: "APROVADO" | "PENDENTE";
  /**
   * Referência do gateway (id de autorização/terminal).
   * Fica `null` enquanto não houver integração com adquirente.
   */
  gatewayReference: string | null;
}

export interface PaymentGateway {
  name: string;
  authorize(request: PaymentAuthorizationRequest): Promise<PaymentAuthorization>;
}

/**
 * Implementação vigente: **registro manual** pelo operador.
 *
 * Hoje o ANPDV não fala com nenhum adquirente: o PIX, o débito e o crédito são
 * lançados pelo operador, que informa o identificador do comprovante. Esta função
 * existe para fixar o ponto de encaixe — ao integrar um terminal/TEF ou um
 * gateway (Cielo, Stone, Mercado Pago, etc.), crie outra implementação de
 * `PaymentGateway` e troque-a em `resolvePaymentGateway()`.
 */
export const manualGateway: PaymentGateway = {
  name: "registro-manual",
  async authorize({ method, amountCents }) {
    return {
      method,
      amountCents,
      status: "APROVADO",
      gatewayReference: null,
    };
  },
};

let activeGateway: PaymentGateway = manualGateway;

/** Troca o gateway em tempo de execução (usado na configuração e nos testes). */
export function resolvePaymentGateway(): PaymentGateway {
  return activeGateway;
}

export function setPaymentGateway(gateway: PaymentGateway): void {
  activeGateway = gateway;
}

/** Autoriza um pagamento e devolve a referência do gateway, se existir. */
export async function authorizePayment(
  request: PaymentAuthorizationRequest,
): Promise<PaymentAuthorization> {
  return resolvePaymentGateway().authorize(request);
}
