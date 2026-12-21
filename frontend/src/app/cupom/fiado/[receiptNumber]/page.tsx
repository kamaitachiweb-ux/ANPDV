import { ReceiptClient } from "./receipt-client";

export default async function CreditReceiptPage({
  params,
}: {
  params: Promise<{ receiptNumber: string }>;
}) {
  const { receiptNumber } = await params;
  return <ReceiptClient receiptNumber={receiptNumber} />;
}
