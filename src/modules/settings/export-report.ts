/** Turns the raw export into a readable, printable page (save as PDF from the browser). All values are escaped. */
type Row = Record<string, unknown>;
const esc = (v: unknown) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] ?? c);
const brl = (v: unknown) => (typeof v === 'number' || (typeof v === 'string' && v !== '' && !Number.isNaN(Number(v))) ? Number(v).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }) : '');
const day = (v: unknown) => (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}/.test(v) ? v.slice(8, 10) + '/' + v.slice(5, 7) + '/' + v.slice(0, 4) : '');
const rows = (d: Record<string, unknown>, k: string): Row[] => (Array.isArray(d[k]) ? (d[k] as Row[]) : []);

type Col = [string, (r: Row) => unknown];
function table(title: string, data: Row[], cols: Col[]) {
  if (!data.length) return '';
  const head = cols.map(([h]) => `<th>${esc(h)}</th>`).join('');
  const body = data.map((r) => `<tr>${cols.map(([, f]) => `<td>${esc(f(r))}</td>`).join('')}</tr>`).join('');
  return `<h2>${esc(title)} <small>(${data.length})</small></h2><table><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table>`;
}

export function buildReportHtml(d: Record<string, unknown>): string {
  const profile = rows(d, 'profiles')[0] ?? {};
  const when = new Date(String(d['exported_at'] ?? Date.now())).toLocaleString('pt-BR');
  const sections = [
    table('Contas', rows(d, 'accounts'), [['Conta', (r) => r['name']], ['Instituição', (r) => r['institution_name']], ['Tipo', (r) => r['type']], ['Saldo', (r) => brl(r['balance'])]]),
    table('Cartões de crédito', rows(d, 'credit_cards'), [['Cartão', (r) => r['name']], ['Instituição', (r) => r['institution_name']], ['Final', (r) => r['last_four']], ['Limite', (r) => brl(r['credit_limit'])], ['Disponível', (r) => brl(r['available_limit'])]]),
    table('Faturas', rows(d, 'card_invoices'), [['Vencimento', (r) => day(r['due_date'])], ['Valor', (r) => brl(r['amount'])], ['Situação', (r) => r['status']]]),
    table('Investimentos', rows(d, 'investments'), [['Nome', (r) => r['name']], ['Instituição', (r) => r['institution_name']], ['Valor', (r) => brl(r['amount'])]]),
    table('Metas', rows(d, 'goals'), [['Meta', (r) => r['name'] ?? r['title']], ['Alvo', (r) => brl(r['target_amount'])], ['Guardado', (r) => brl(r['current_amount'])], ['Prazo', (r) => day(r['target_date'] ?? r['deadline'])]]),
    table('Transações', rows(d, 'transactions').sort((a, b) => String(b['occurred_on']).localeCompare(String(a['occurred_on']))), [['Data', (r) => day(r['occurred_on'])], ['Descrição', (r) => r['description']], ['Instituição', (r) => r['institution_name']], ['Tipo', (r) => (r['direction'] === 'in' ? 'Entrada' : 'Saída')], ['Valor', (r) => brl(r['amount'])]]),
    table('Conexões bancárias', rows(d, 'of_connections'), [['Instituição', (r) => r['institution_name']], ['Situação', (r) => r['status']], ['Última atualização', (r) => day(r['last_sync_at'])]]),
  ].join('');
  return `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Meus dados — Kallan Finance</title>
<style>body{font:14px/1.5 -apple-system,Segoe UI,Roboto,sans-serif;color:#18181b;max-width:900px;margin:0 auto;padding:32px 20px}h1{font-size:24px;margin:0}h2{font-size:17px;margin:32px 0 8px;color:#5b2fd1}small{color:#71717a;font-weight:400}.m{color:#71717a;margin:4px 0 0}table{width:100%;border-collapse:collapse;font-size:13px}th,td{text-align:left;padding:7px 8px;border-bottom:1px solid #e4e4e7}th{background:#f4f4f5}@media print{h2{break-after:avoid}tr{break-inside:avoid}}</style></head><body>
<h1>Meus dados no Kallan Finance</h1><p class="m">${esc(profile['display_name'])} · gerado em ${esc(when)}</p>${sections || '<p>Ainda não há dados financeiros.</p>'}
<p class="m" style="margin-top:32px">Para ter uma cópia em PDF, use Imprimir → Salvar como PDF. A versão completa em formato técnico (JSON) também está disponível nas configurações.</p></body></html>`;
}
