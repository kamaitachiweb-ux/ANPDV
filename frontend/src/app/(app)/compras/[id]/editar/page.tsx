import { EditPurchaseClient } from "./edit-purchase-client";

export default async function EditPurchasePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <EditPurchaseClient id={id} />;
}
