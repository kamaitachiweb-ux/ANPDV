import { parseMoneyToCents } from "./format";

export interface CsvProductRow {
  name: string;
  sku: string;
  barcode: string | null;
  category: string | null;
  unit: string;
  priceCents: number;
  costCents: number;
  stock: number;
  minStock: number;
  line: number;
}

export interface CsvError {
  line: number;
  message: string;
}

export interface ParsedProductCsv {
  rows: CsvProductRow[];
  errors: CsvError[];
  totalLines: number;
}

function normalizeHeader(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim()
    .replace(/\s+/g, " ")
    .replace(/[-_]/g, " ");
}

function detectDelimiter(firstLine: string): string {
  const candidates = [";", ",", "\t"];
  return candidates.reduce((best, candidate) =>
    (firstLine.match(new RegExp(`\\${candidate}`, "g"))?.length ?? 0) >
    (firstLine.match(new RegExp(`\\${best}`, "g"))?.length ?? 0)
      ? candidate
      : best,
  );
}

function parseDelimited(text: string, delimiter: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;

  for (let index = 0; index < text.length; index += 1) {
    const char = text[index];
    const next = text[index + 1];

    if (quoted) {
      if (char === '"' && next === '"') {
        cell += '"';
        index += 1;
      } else if (char === '"') {
        quoted = false;
      } else {
        cell += char;
      }
    } else if (char === '"') {
      quoted = true;
    } else if (char === delimiter) {
      row.push(cell.trim());
      cell = "";
    } else if (char === "\n") {
      row.push(cell.trim());
      if (row.some((value) => value.length > 0)) rows.push(row);
      row = [];
      cell = "";
    } else if (char !== "\r") {
      cell += char;
    }
  }

  row.push(cell.trim());
  if (row.some((value) => value.length > 0)) rows.push(row);
  return rows;
}

function parseInteger(value: string): number | null {
  if (!value.trim()) return 0;
  const cleaned = value.replace(/[^\d,.-]/g, "").replace(",", ".");
  const parsed = Number(cleaned);
  if (!Number.isFinite(parsed) || parsed < 0) return null;
  if (Math.abs(parsed * 1000 - Math.round(parsed * 1000)) > 1e-6) return null;
  return Math.round(parsed * 1000) / 1000;
}

const aliases = {
  name: ["nome", "produto", "name", "descricao"],
  sku: ["codigo", "codigo interno", "sku", "code"],
  barcode: ["codigo de barras", "codigo barras", "barcode", "ean"],
  category: ["categoria", "category", "grupo"],
  price: ["preco", "preco de venda", "valor", "price", "preco venda"],
  cost: ["custo", "custo unitario", "cost", "custo de compra"],
  stock: ["estoque", "estoque inicial", "quantidade", "stock", "qtd"],
  unit: ["unidade", "unit", "un"],
  minStock: ["estoque minimo", "minimo", "min stock", "minstock"],
} as const;

function findColumn(
  headers: string[],
  names: readonly string[],
): number {
  return headers.findIndex((header) => names.includes(header));
}

/** Lê CSV de produtos com cabeçalho e devolve prévia + erros por linha. */
export function parseProductCsv(text: string): ParsedProductCsv {
  const clean = text.replace(/^\uFEFF/, "");
  const lines = clean.split(/\r?\n/).filter((line) => line.trim().length > 0);
  if (lines.length === 0) {
    return { rows: [], errors: [{ line: 1, message: "Arquivo vazio." }], totalLines: 0 };
  }

  const delimiter = detectDelimiter(lines[0]);
  const table = parseDelimited(clean, delimiter);
  if (table.length < 2) {
    return {
      rows: [],
      errors: [{ line: 1, message: "O arquivo precisa de cabeçalho e ao menos uma linha." }],
      totalLines: Math.max(0, table.length - 1),
    };
  }

  const headers = (table[0] ?? []).map(normalizeHeader);
  const index = {
    name: findColumn(headers, aliases.name),
    sku: findColumn(headers, aliases.sku),
    barcode: findColumn(headers, aliases.barcode),
    category: findColumn(headers, aliases.category),
    price: findColumn(headers, aliases.price),
    cost: findColumn(headers, aliases.cost),
    stock: findColumn(headers, aliases.stock),
    unit: findColumn(headers, aliases.unit),
    minStock: findColumn(headers, aliases.minStock),
  };

  const requiredColumns: Array<[string, number]> = [
    ["nome", index.name],
    ["codigo", index.sku],
    ["preco", index.price],
    ["custo", index.cost],
    ["estoque", index.stock],
  ];

  const missing = requiredColumns
    .filter(([, column]) => column < 0)
    .map(([name]) => name);

  if (missing.length > 0) {
    return {
      rows: [],
      errors: [
        {
          line: 1,
          message: `Colunas obrigatórias ausentes: ${missing.join(", ")}.`,
        },
      ],
      totalLines: table.length - 1,
    };
  }

  const rows: CsvProductRow[] = [];
  const errors: CsvError[] = [];
  const seenSkus = new Set<string>();

  for (let rowIndex = 1; rowIndex < table.length; rowIndex += 1) {
    const line = rowIndex + 1;
    const cells = table[rowIndex] ?? [];
    const rawName = cells[index.name]?.trim() ?? "";
    const rawSku = cells[index.sku]?.trim() ?? "";
    const rawPrice = cells[index.price]?.trim() ?? "";
    const rawCost = cells[index.cost]?.trim() ?? "";
    const rawStock = cells[index.stock]?.trim() ?? "";
    const rawBarcode = index.barcode >= 0 ? cells[index.barcode]?.trim() ?? "" : "";
    const rawCategory = index.category >= 0 ? cells[index.category]?.trim() ?? "" : "";
    const rawUnit = index.unit >= 0 ? cells[index.unit]?.trim() ?? "" : "";
    const rawMinStock = index.minStock >= 0 ? cells[index.minStock]?.trim() ?? "" : "";

    if (!rawName && !rawSku && !rawPrice) continue;

    if (rawName.length < 2) {
      errors.push({ line, message: "Nome do produto ausente ou muito curto." });
      continue;
    }
    if (!rawSku) {
      errors.push({ line, message: "Código interno (SKU) obrigatório." });
      continue;
    }
    if (seenSkus.has(rawSku.toLowerCase())) {
      errors.push({ line, message: `SKU "${rawSku}" repetido no arquivo.` });
      continue;
    }
    seenSkus.add(rawSku.toLowerCase());
    if (!rawPrice) {
      errors.push({ line, message: "Preço de venda obrigatório." });
      continue;
    }

    const priceCents = parseMoneyToCents(rawPrice);
    const costCents = parseMoneyToCents(rawCost);
    const stock = parseInteger(rawStock);
    const minStock = parseInteger(rawMinStock);

    if (priceCents < 0) {
      errors.push({ line, message: "Preço inválido." });
      continue;
    }
    if (costCents < 0) {
      errors.push({ line, message: "Custo inválido." });
      continue;
    }
    if (stock === null) {
      errors.push({ line, message: "Estoque inicial inválido." });
      continue;
    }
    if (minStock === null) {
      errors.push({ line, message: "Estoque mínimo inválido." });
      continue;
    }

    rows.push({
      name: rawName,
      sku: rawSku,
      barcode: rawBarcode || null,
      category: rawCategory || null,
      unit: rawUnit || "UN",
      priceCents,
      costCents,
      stock,
      minStock,
      line,
    });
  }

  return { rows, errors, totalLines: table.length - 1 };
}

export function csvTemplate(): string {
  return [
    "nome;codigo;codigo_barras;categoria;custo;preco;estoque;unidade;estoque_minimo",
    "Produto Exemplo;EX001;7890000000000;Mercearia;10,50;19,90;20;UN;5",
  ].join("\n");
}
