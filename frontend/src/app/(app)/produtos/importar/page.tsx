"use client";

import { useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Loader2,
  ShieldAlert,
  Upload,
} from "lucide-react";
import { toast } from "sonner";
import { PageHeader } from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { api, ApiError } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import { csvTemplate, parseProductCsv, type CsvProductRow } from "@/lib/csv";
import { formatBRL } from "@/lib/format";
import { isStockRole } from "@/lib/permissions";
import { refreshDashboard, refreshProducts } from "@/lib/swr-helpers";
import type { Product } from "@/lib/types";

interface ImportError {
  row: number;
  sku?: string;
  message: string;
}

interface ImportResult {
  created: Product[];
  errors: ImportError[];
}

export default function ImportProductsPage() {
  const { user } = useAuth();
  const canImport = isStockRole(user?.role);

  const [fileName, setFileName] = useState("");
  const [rows, setRows] = useState<CsvProductRow[]>([]);
  const [errors, setErrors] = useState<ImportError[]>([]);
  const [totalLines, setTotalLines] = useState(0);
  const [importing, setImporting] = useState(false);
  const [result, setResult] = useState<ImportResult | null>(null);

  if (!canImport) {
    return (
      <Card className="mx-auto mt-10 max-w-md p-8 text-center">
        <ShieldAlert className="mx-auto size-10 text-muted-foreground/50" />
        <h1 className="mt-3 text-lg font-bold">Acesso restrito</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Apenas ADMIN, GERENTE e ESTOQUE podem importar produtos.
        </p>
        <Button asChild variant="outline" className="mt-4">
          <Link href="/produtos">Voltar para produtos</Link>
        </Button>
      </Card>
    );
  }

  async function handleFile(file: File | undefined) {
    if (!file) return;
    setFileName(file.name);
    setResult(null);
    try {
      const text = await file.text();
      const parsed = parseProductCsv(text);
      setRows(parsed.rows);
      setErrors(parsed.errors.map((error) => ({ row: error.line, message: error.message })));
      setTotalLines(parsed.totalLines);
      if (parsed.rows.length === 0 && parsed.errors.length === 0) {
        toast.warning("Nenhuma linha válida encontrada no arquivo.");
      }
    } catch {
      toast.error("Não foi possível ler o arquivo CSV.");
    }
  }

  function downloadTemplate() {
    const blob = new Blob([csvTemplate()], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "modelo-produtos.csv";
    link.click();
    URL.revokeObjectURL(url);
  }

  async function importProducts() {
    if (rows.length === 0) {
      toast.error("Não há linhas válidas para importar.");
      return;
    }
    setImporting(true);
    try {
      const response = await api.post<ImportResult>("/products/import", {
        rows: rows.map((row) => ({
          name: row.name,
          sku: row.sku,
          barcode: row.barcode,
          category: row.category,
          unit: row.unit,
          priceCents: row.priceCents,
          costCents: row.costCents,
          stock: row.stock,
          minStock: row.minStock,
        })),
      });
      setResult(response);
      toast.success(
        `${response.created.length} produto(s) importado(s). ${response.errors.length} erro(s).`,
      );
      await Promise.all([refreshProducts(), refreshDashboard()]);
      setRows([]);
      setErrors(response.errors);
    } catch (error) {
      toast.error(error instanceof ApiError ? error.message : "Não foi possível importar.");
    } finally {
      setImporting(false);
    }
  }

  return (
    <div className="space-y-5">
      <div>
        <Button asChild variant="ghost" size="sm" className="-ml-2 mb-1 text-muted-foreground">
          <Link href="/produtos">
            <ArrowLeft className="size-4" /> Produtos
          </Link>
        </Button>
        <PageHeader
          title="Importar produtos por CSV"
          description="Pré-visualize os dados e importe apenas linhas válidas."
          actions={
            <Button variant="outline" onClick={downloadTemplate}>
              <Download className="size-4" /> Baixar modelo
            </Button>
          }
        />
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <FileSpreadsheet className="size-4 text-emerald-600" /> Arquivo CSV
          </CardTitle>
          <p className="text-sm text-muted-foreground">
            Colunas obrigatórias: <strong>nome, codigo, preco, custo, estoque</strong>. Opcionais:
            codigo_barras, categoria, unidade, estoque_minimo. Aceita separador vírgula ou ponto
            e vírgula. Quantidades aceitam até 3 casas decimais.
          </p>
        </CardHeader>
        <CardContent>
          <label className="flex cursor-pointer flex-col items-center justify-center rounded-2xl border border-dashed border-border bg-muted/30 px-6 py-10 text-center transition hover:border-emerald-300 hover:bg-emerald-50/30">
            <Upload className="size-8 text-muted-foreground/50" />
            <p className="mt-2 text-sm font-semibold">
              {fileName || "Clique para selecionar o arquivo .csv"}
            </p>
            <p className="text-xs text-muted-foreground">
              O arquivo é processado na prévia antes de qualquer gravação.
            </p>
            <input
              type="file"
              accept=".csv,text/csv"
              className="hidden"
              onChange={(event) => void handleFile(event.target.files?.[0])}
            />
          </label>
        </CardContent>
      </Card>

      {result ? (
        <Card className="border-emerald-200">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <CheckCircle2 className="size-5 text-emerald-600" /> Resultado da importação
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <p className="text-sm">
              <strong>{result.created.length}</strong> produto(s) criado(s) e{" "}
              <strong>{result.errors.length}</strong> linha(s) com erro.
            </p>
            {result.errors.length > 0 ? (
              <div className="space-y-1.5 rounded-xl border border-amber-200 bg-amber-50 p-3">
                {result.errors.map((error, index) => (
                  <p key={`${error.row}-${index}`} className="text-xs text-amber-900">
                    Linha {error.row}
                    {error.sku ? ` (${error.sku})` : ""}: {error.message}
                  </p>
                ))}
              </div>
            ) : null}
            <Button asChild variant="outline">
              <Link href="/produtos">Ver produtos cadastrados</Link>
            </Button>
          </CardContent>
        </Card>
      ) : null}

      {fileName ? (
        <Card>
          <CardHeader className="flex-row flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle>Pré-visualização</CardTitle>
              <p className="text-sm text-muted-foreground">
                {totalLines} linha(s) no arquivo · {rows.length} válida(s) · {errors.length}{" "}
                erro(s)
              </p>
            </div>
            <Button
              onClick={() => void importProducts()}
              disabled={importing || rows.length === 0}
            >
              {importing ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <Upload className="size-4" />
              )}
              Importar {rows.length} produto(s)
            </Button>
          </CardHeader>
          <CardContent className="space-y-4 px-0">
            {errors.length > 0 ? (
              <div className="mx-5 space-y-1.5 rounded-xl border border-red-200 bg-red-50 p-3">
                <p className="flex items-center gap-2 text-xs font-semibold text-red-800">
                  <AlertTriangle className="size-3.5" /> Linhas que serão ignoradas
                </p>
                {errors.map((error, index) => (
                  <p key={`${error.row}-${index}`} className="text-xs text-red-700">
                    Linha {error.row}: {error.message}
                  </p>
                ))}
              </div>
            ) : null}

            {rows.length > 0 ? (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="pl-5">Linha</TableHead>
                    <TableHead>Produto</TableHead>
                    <TableHead>Código</TableHead>
                    <TableHead className="text-right">Custo</TableHead>
                    <TableHead className="text-right">Preço</TableHead>
                    <TableHead className="pr-5 text-right">Estoque</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {rows.slice(0, 50).map((row) => (
                    <TableRow key={`${row.line}-${row.sku}`}>
                      <TableCell className="pl-5 text-muted-foreground">{row.line}</TableCell>
                      <TableCell className="font-medium">{row.name}</TableCell>
                      <TableCell>
                        <p className="font-mono text-xs">{row.sku}</p>
                        {row.barcode ? (
                          <p className="font-mono text-[10px] text-muted-foreground">
                            {row.barcode}
                          </p>
                        ) : null}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {formatBRL(row.costCents)}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {formatBRL(row.priceCents)}
                      </TableCell>
                      <TableCell className="pr-5 text-right">
                        <Badge variant="secondary">{row.stock}</Badge>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            ) : null}
            {rows.length > 50 ? (
              <p className="px-5 text-xs text-muted-foreground">
                Exibindo os primeiros 50 produtos da prévia.
              </p>
            ) : null}
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}
