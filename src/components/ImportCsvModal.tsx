'use client';

import { useState } from 'react';
import { X, Upload, Check } from 'lucide-react';
import type { Category, Wallet } from '@/lib/types';
import { formatCurrency } from '@/lib/utils';

interface ParsedCsvRow {
  id: string;
  selected: boolean;
  date: string;
  description: string;
  amount: number;
  type: 'income' | 'expense';
  category_id: string;
}

interface ImportCsvModalProps {
  isOpen: boolean;
  onClose: () => void;
  onImported: () => void;
  categories: Category[];
  wallets: Wallet[];
}

function normalizeCsvDate(raw: string): string | null {
  const clean = raw.replace(/['"]/g, '').trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(clean)) return clean;
  const brMatch = clean.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (brMatch) {
    return `${brMatch[3]}-${brMatch[2]}-${brMatch[1]}`;
  }
  const dashBr = clean.match(/^(\d{2})-(\d{2})-(\d{4})$/);
  if (dashBr) {
    return `${dashBr[3]}-${dashBr[2]}-${dashBr[1]}`;
  }
  return null;
}

function normalizeCsvAmount(raw: string): number | null {
  let clean = raw.replace(/['"\sR$]/gi, '').trim();
  if (!clean) return null;
  if (clean.includes(',') && clean.includes('.')) {
    if (clean.lastIndexOf(',') > clean.lastIndexOf('.')) {
      clean = clean.replace(/\./g, '').replace(',', '.');
    } else {
      clean = clean.replace(/,/g, '');
    }
  } else if (clean.includes(',')) {
    clean = clean.replace(',', '.');
  }
  const num = parseFloat(clean);
  return Number.isFinite(num) && num !== 0 ? num : null;
}

function splitCsvLine(line: string, sep: string): string[] {
  const cells: string[] = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      inQuotes = !inQuotes;
    } else if (ch === sep && !inQuotes) {
      cells.push(cur.trim());
      cur = '';
    } else {
      cur += ch;
    }
  }
  cells.push(cur.trim());
  return cells;
}

export default function ImportCsvModal({
  isOpen,
  onClose,
  onImported,
  categories,
  wallets,
}: ImportCsvModalProps) {
  const [rows, setRows] = useState<ParsedCsvRow[]>([]);
  const [walletId, setWalletId] = useState(wallets[0]?.id || '');
  const [importing, setImporting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  if (!isOpen) return null;

  const defaultExpenseCat =
    categories.find((c) => c.type === 'expense' && c.name === 'Outros')?.id ||
    categories.find((c) => c.type === 'expense')?.id ||
    '';
  const defaultIncomeCat =
    categories.find((c) => c.type === 'income')?.id || defaultExpenseCat;

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    setErrorMsg(null);
    const file = e.target.files?.[0];
    if (!file) return;

    const text = await file.text();
    const lines = text
      .replace(/^\uFEFF/, '')
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);

    if (lines.length === 0) {
      setErrorMsg('Arquivo vazio.');
      return;
    }

    const sep = lines[0].includes(';') ? ';' : ',';
    const headerCells = splitCsvLine(lines[0], sep).map((h) => h.toLowerCase());
    const hasHeader = headerCells.some(
      (h) =>
        h.includes('data') ||
        h.includes('date') ||
        h.includes('valor') ||
        h.includes('amount') ||
        h.includes('descri') ||
        h.includes('title')
    );

    let dateIdx = headerCells.findIndex(
      (h) => h.includes('data') || h.includes('date')
    );
    let descIdx = headerCells.findIndex(
      (h) =>
        h.includes('descri') ||
        h.includes('title') ||
        h.includes('historico') ||
        h.includes('histórico') ||
        h.includes('estabelecimento')
    );
    let amountIdx = headerCells.findIndex(
      (h) => h.includes('valor') || h.includes('amount')
    );

    if (dateIdx === -1) dateIdx = 0;
    if (descIdx === -1) descIdx = headerCells.length >= 3 ? 1 : 1;
    if (amountIdx === -1) amountIdx = headerCells.length >= 3 ? 2 : 1;

    const dataLines = hasHeader ? lines.slice(1) : lines;
    const parsed: ParsedCsvRow[] = [];

    dataLines.forEach((line, i) => {
      const cells = splitCsvLine(line, sep);
      if (cells.length < 2) return;

      let foundDate: string | null = normalizeCsvDate(cells[dateIdx] || '');
      if (!foundDate) {
        for (const c of cells) {
          const d = normalizeCsvDate(c);
          if (d) {
            foundDate = d;
            break;
          }
        }
      }
      if (!foundDate) return;

      const amt = normalizeCsvAmount(cells[amountIdx] || '');
      if (amt === null) return;

      const rawDesc = (cells[descIdx] || cells.find((c, idx) => idx !== dateIdx && idx !== amountIdx) || 'Lançamento importado').replace(/^"|"$/g, '');
      const type: 'income' | 'expense' = amt > 0 && !line.toLowerCase().includes('saída') ? 'income' : 'expense';
      // Many Brazilian bank CSVs use positive numbers for expenses in credit card exports
      const resolvedType: 'income' | 'expense' =
        amt < 0 ? 'expense' : line.toLowerCase().includes('crédito') || line.toLowerCase().includes('entrada') ? 'income' : type;

      parsed.push({
        id: `csv-${i}`,
        selected: true,
        date: foundDate,
        description: rawDesc,
        amount: Math.abs(amt),
        type: resolvedType,
        category_id:
          resolvedType === 'income' ? defaultIncomeCat : defaultExpenseCat,
      });
    });

    if (parsed.length === 0) {
      setErrorMsg(
        'Não foi possível identificar linhas válidas (esperado: Data, Descrição e Valor).'
      );
      return;
    }

    setRows(parsed);
  };

  const handleImport = async () => {
    const selectedRows = rows.filter((r) => r.selected);
    if (selectedRows.length === 0) return;

    setImporting(true);
    setErrorMsg(null);
    try {
      const res = await fetch('/api/transactions/import', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          wallet_id: walletId || null,
          rows: selectedRows.map((r) => ({
            date: r.date,
            description: r.description,
            amount: r.amount,
            type: r.type,
            category_id: r.category_id || null,
          })),
        }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => null);
        setErrorMsg(data?.error || 'Erro ao importar arquivo.');
        return;
      }
      onImported();
      onClose();
      setRows([]);
    } catch {
      setErrorMsg('Erro de rede ao importar.');
    } finally {
      setImporting(false);
    }
  };

  const selectedCount = rows.filter((r) => r.selected).length;

  return (
    <div className="fixed inset-0 z-[60] flex items-end justify-center overflow-hidden">
      <div
        className="fixed inset-0 bg-dark-bark/80 backdrop-blur-md touch-none"
        onClick={onClose}
      />
      <div className="relative w-full max-w-lg bg-cream border-t border-pebble rounded-t-3xl shadow-2xl max-h-[88dvh] overflow-y-auto overflow-x-hidden p-5 sm:p-6 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold text-bark">Importar extrato (CSV)</h2>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 flex items-center justify-center rounded-lg bg-sand border border-pebble text-stone hover:text-bark"
            aria-label="Fechar"
          >
            <X size={16} />
          </button>
        </div>

        <label className="flex flex-col items-center justify-center gap-2 border border-dashed border-pebble bg-sand rounded-2xl p-5 cursor-pointer hover:border-bark transition-colors">
          <Upload size={20} className="text-bark" strokeWidth={1.8} />
          <span className="text-xs font-medium text-bark">
            Selecionar arquivo .csv do banco
          </span>
          <span className="text-[11px] text-stone text-center">
            Colunas esperadas: Data, Descrição e Valor (separado por vírgula ou ponto e vírgula)
          </span>
          <input
            type="file"
            accept=".csv,text/csv"
            onChange={handleFile}
            className="hidden"
          />
        </label>

        {wallets.length > 0 && (
          <div>
            <label className="text-[11px] font-medium text-stone mb-1 block">
              Conta de destino
            </label>
            <select
              value={walletId}
              onChange={(e) => setWalletId(e.target.value)}
              className="w-full bg-sand border border-pebble rounded-xl px-3.5 py-2.5 text-base sm:text-sm text-bark focus:outline-none focus:border-bark"
            >
              <option value="">Sem conta específica</option>
              {wallets.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.name}
                </option>
              ))}
            </select>
          </div>
        )}

        {errorMsg && (
          <p className="text-xs text-clay bg-clay/10 border border-clay/30 rounded-xl px-3 py-2">
            {errorMsg}
          </p>
        )}

        {rows.length > 0 && (
          <div className="space-y-2.5">
            <div className="flex items-center justify-between text-xs text-stone">
              <span>{selectedCount} de {rows.length} selecionados</span>
              <button
                type="button"
                onClick={() =>
                  setRows((prev) =>
                    prev.map((r) => ({ ...r, selected: selectedCount < prev.length }))
                  )
                }
                className="font-medium text-bark hover:underline"
              >
                {selectedCount < rows.length ? 'Marcar todos' : 'Desmarcar todos'}
              </button>
            </div>

            <div className="bg-sand border border-pebble rounded-2xl divide-y divide-pebble max-h-60 overflow-y-auto">
              {rows.map((row) => (
                <div key={row.id} className="p-3 flex items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() =>
                      setRows((prev) =>
                        prev.map((r) =>
                          r.id === row.id ? { ...r, selected: !r.selected } : r
                        )
                      )
                    }
                    className={`w-5 h-5 rounded-md flex items-center justify-center shrink-0 border ${
                      row.selected
                        ? 'bg-moss border-moss text-white'
                        : 'bg-cream border-pebble'
                    }`}
                  >
                    {row.selected && <Check size={12} strokeWidth={2.5} />}
                  </button>
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-medium text-bark truncate">
                      {row.description}
                    </p>
                    <p className="text-[11px] text-stone tabular-nums">{row.date}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      setRows((prev) =>
                        prev.map((r) =>
                          r.id === row.id
                            ? {
                                ...r,
                                type: r.type === 'expense' ? 'income' : 'expense',
                                category_id:
                                  r.type === 'expense'
                                    ? defaultIncomeCat
                                    : defaultExpenseCat,
                              }
                            : r
                        )
                      )
                    }
                    className={`text-xs font-semibold tabular-nums shrink-0 px-2 py-1 rounded-lg ${
                      row.type === 'income'
                        ? 'text-moss bg-moss/10'
                        : 'text-clay bg-clay/10'
                    }`}
                    title="Clique para alternar Entrada/Saída"
                  >
                    {row.type === 'income' ? '+' : '-'}
                    {formatCurrency(row.amount, true)}
                  </button>
                </div>
              ))}
            </div>

            <button
              type="button"
              onClick={handleImport}
              disabled={importing || selectedCount === 0}
              className="w-full py-3 rounded-xl bg-bark hover:bg-soil text-cream text-xs font-medium transition-colors disabled:opacity-50"
            >
              {importing
                ? 'Importando...'
                : `Importar ${selectedCount} lançamento(s)`}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
