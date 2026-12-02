import type { Transaction } from './types';

function escapeCsvCell(value: string): string {
  const safe = value.replace(/"/g, '""');
  return `"${safe}"`;
}

export function downloadTransactionsCsv(
  transactions: Transaction[],
  filenamePrefix: string = 'peteca-extrato'
): void {
  const header = [
    'Data',
    'Hora',
    'Tipo',
    'Descrição',
    'Categoria',
    'Conta',
    'Valor',
    'Parcela',
    'Dividido',
    'Origem',
    'Observações',
  ];

  const rows = transactions.map((t) => [
    t.date,
    t.time || '',
    t.type === 'income' ? 'Entrada' : 'Saída',
    t.description,
    t.category?.name || '',
    t.wallet?.name || '',
    (t.type === 'income' ? t.amount : -t.amount).toFixed(2).replace('.', ','),
    t.installment_total && t.installment_total > 1
      ? `${t.installment_number || 1}/${t.installment_total}`
      : '',
    t.is_shared ? 'Sim' : 'Não',
    t.source,
    t.notes || '',
  ]);

  const csvContent =
    '\uFEFF' +
    [header, ...rows]
      .map((row) => row.map((cell) => escapeCsvCell(String(cell))).join(';'))
      .join('\r\n');

  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  const stamp = new Date().toISOString().slice(0, 10);
  link.href = url;
  link.download = `${filenamePrefix}-${stamp}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
