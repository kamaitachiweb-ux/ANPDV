"use client";

import { useEffect, useMemo, useState } from "react";
import useSWR from "swr";
import {
  Building2,
  Loader2,
  Mail,
  Pencil,
  Phone,
  Plus,
  RefreshCw,
  Search,
  Truck,
  UserX,
} from "lucide-react";
import { toast } from "sonner";
import { PageHeader } from "@/components/page-header";
import { SupplierFormDialog } from "@/components/suppliers/supplier-form-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { api, ApiError } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import { formatDocument } from "@/lib/format";
import { isStockRole } from "@/lib/permissions";
import { refreshSuppliers } from "@/lib/swr-helpers";
import type { Supplier } from "@/lib/types";

export default function SuppliersPage() {
  const { user } = useAuth();
  const canWrite = isStockRole(user?.role);

  const [query, setQuery] = useState("");
  const [debounced, setDebounced] = useState("");
  const [activeFilter, setActiveFilter] = useState("all");
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Supplier | null>(null);
  const [inactivating, setInactivating] = useState<Supplier | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => setDebounced(query.trim()), 250);
    return () => clearTimeout(timer);
  }, [query]);

  const key = useMemo(() => {
    const params = new URLSearchParams({ active: activeFilter, pageSize: "100" });
    if (debounced) params.set("q", debounced);
    return `/suppliers?${params.toString()}`;
  }, [debounced, activeFilter]);

  const { data, error, isLoading, mutate } = useSWR<Supplier[]>(key, (path: string) =>
    api.get<Supplier[]>(path),
  );

  function openCreate() {
    setEditing(null);
    setFormOpen(true);
  }

  function openEdit(supplier: Supplier) {
    setEditing(supplier);
    setFormOpen(true);
  }

  async function toggleActive(supplier: Supplier) {
    if (supplier.active) {
      setInactivating(supplier);
      return;
    }
    setBusy(true);
    try {
      await api.patch(`/suppliers/${supplier.id}`, { active: true });
      toast.success("Fornecedor reativado.");
      await Promise.all([mutate(), refreshSuppliers()]);
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Não foi possível reativar.");
    } finally {
      setBusy(false);
    }
  }

  async function confirmInactivate() {
    if (!inactivating) return;
    setBusy(true);
    try {
      await api.delete(`/suppliers/${inactivating.id}`);
      toast.success("Fornecedor inativado. As notas vinculadas foram preservadas.");
      setInactivating(null);
      await Promise.all([mutate(), refreshSuppliers()]);
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Não foi possível inativar.");
    } finally {
      setBusy(false);
    }
  }

  const suppliers = data ?? [];

  return (
    <div className="space-y-5">
      <PageHeader
        title="Fornecedores"
        description="Cadastro usado nas entradas de notas. Fornecedores nunca são apagados."
        actions={
          <>
            <Button variant="outline" onClick={() => void mutate()}>
              <RefreshCw className="size-4" /> Atualizar
            </Button>
            {canWrite ? (
              <Button onClick={openCreate}>
                <Plus className="size-4" /> Novo fornecedor
              </Button>
            ) : null}
          </>
        }
      />

      <Card>
        <CardHeader className="flex-row flex-wrap items-center justify-between gap-3">
          <div>
            <CardTitle>Fornecedores da empresa</CardTitle>
            <p className="text-sm text-muted-foreground">
              {suppliers.length} registro(s) nesta visão
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Nome, CNPJ/CPF ou e-mail"
                className="w-64 pl-9"
              />
            </div>
            <Select value={activeFilter} onValueChange={setActiveFilter}>
              <SelectTrigger className="w-36">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Todos</SelectItem>
                <SelectItem value="true">Ativos</SelectItem>
                <SelectItem value="false">Inativos</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </CardHeader>

        <CardContent className="px-0 pb-0">
          {error instanceof ApiError ? (
            <div className="px-5 pb-5 text-sm text-red-600">{error.message}</div>
          ) : null}

          {isLoading ? (
            <div className="flex items-center gap-2 px-5 py-10 text-sm text-muted-foreground">
              <Loader2 className="size-4 animate-spin" /> Carregando fornecedores...
            </div>
          ) : suppliers.length === 0 ? (
            <div className="flex flex-col items-center justify-center px-5 py-14 text-center">
              <Truck className="size-9 text-muted-foreground/40" />
              <p className="mt-3 font-medium">Nenhum fornecedor encontrado</p>
              <p className="text-sm text-muted-foreground">
                Cadastre o fornecedor para lançar notas de compra.
              </p>
              {canWrite ? (
                <Button className="mt-4" onClick={openCreate}>
                  <Plus className="size-4" /> Cadastrar fornecedor
                </Button>
              ) : null}
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="pl-5">Fornecedor</TableHead>
                  <TableHead>Documento</TableHead>
                  <TableHead>Contato</TableHead>
                  <TableHead className="text-right">Notas</TableHead>
                  <TableHead>Status</TableHead>
                  {canWrite ? <TableHead className="pr-5 text-right">Ações</TableHead> : null}
                </TableRow>
              </TableHeader>
              <TableBody>
                {suppliers.map((supplier) => (
                  <TableRow key={supplier.id}>
                    <TableCell className="pl-5">
                      <div className="flex items-center gap-3">
                        <div className="flex size-9 items-center justify-center rounded-lg bg-emerald-50 text-emerald-700">
                          <Building2 className="size-4" />
                        </div>
                        <div className="min-w-0">
                          <p className="max-w-[260px] truncate font-medium">{supplier.name}</p>
                          {supplier.notes ? (
                            <p className="max-w-[260px] truncate text-[11px] text-muted-foreground">
                              {supplier.notes}
                            </p>
                          ) : null}
                        </div>
                      </div>
                    </TableCell>
                    <TableCell className="font-mono text-xs text-muted-foreground">
                      {formatDocument(supplier.document)}
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground">
                      {supplier.email ? (
                        <p className="flex items-center gap-1.5">
                          <Mail className="size-3" /> {supplier.email}
                        </p>
                      ) : null}
                      {supplier.phone ? (
                        <p className="mt-0.5 flex items-center gap-1.5">
                          <Phone className="size-3" /> {supplier.phone}
                        </p>
                      ) : null}
                      {!supplier.email && !supplier.phone ? "—" : null}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {supplier._count?.purchases ?? 0}
                    </TableCell>
                    <TableCell>
                      <Badge variant={supplier.active ? "success" : "secondary"}>
                        {supplier.active ? "Ativo" : "Inativo"}
                      </Badge>
                    </TableCell>
                    {canWrite ? (
                      <TableCell className="pr-5">
                        <div className="flex justify-end gap-1">
                          <Button
                            variant="ghost"
                            size="icon-sm"
                            title="Editar fornecedor"
                            onClick={() => openEdit(supplier)}
                          >
                            <Pencil className="size-4" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon-sm"
                            className={
                              supplier.active
                                ? "text-red-600 hover:bg-red-50 hover:text-red-700"
                                : "text-emerald-600 hover:bg-emerald-50 hover:text-emerald-700"
                            }
                            title={supplier.active ? "Inativar fornecedor" : "Reativar fornecedor"}
                            disabled={busy}
                            onClick={() => void toggleActive(supplier)}
                          >
                            <UserX className="size-4" />
                          </Button>
                        </div>
                      </TableCell>
                    ) : null}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <SupplierFormDialog
        key={formOpen ? `supplier-${editing?.id ?? "new"}` : "supplier-closed"}
        open={formOpen}
        onOpenChange={setFormOpen}
        supplier={editing}
        onSaved={() => void mutate()}
      />

      <Dialog
        open={Boolean(inactivating)}
        onOpenChange={(open) => (!open ? setInactivating(null) : undefined)}
      >
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Inativar fornecedor?</DialogTitle>
            <DialogDescription>
              <strong>{inactivating?.name}</strong> deixará de aparecer nas novas notas. O
              histórico e as notas existentes são preservados; nenhum registro será apagado.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setInactivating(null)}>
              Cancelar
            </Button>
            <Button variant="destructive" disabled={busy} onClick={() => void confirmInactivate()}>
              {busy ? <Loader2 className="size-4 animate-spin" /> : <UserX className="size-4" />}
              Inativar fornecedor
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
