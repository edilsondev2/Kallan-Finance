/** Card colours by institution (fallback: stable colour from the name). Only styling, no data. */
const BRANDS: [RegExp, [string, string]][] = [
  [/nubank|nu pagamentos/i, ['#8a05be', '#4b0082']],
  [/ita[uú]/i, ['#ff7a00', '#b34700']],
  [/bradesco/i, ['#cc092f', '#7a0519']],
  [/santander/i, ['#ec0000', '#8a0000']],
  [/inter\b/i, ['#ff7a00', '#c2410c']],
  [/c6/i, ['#3a3a3a', '#0d0d0d']],
  [/banco do brasil|\bbb\b/i, ['#f8d117', '#1d4ed8']],
  [/caixa/i, ['#0070af', '#003e63']],
  [/mercado ?pago|mercado ?livre/i, ['#00b1ea', '#0069a0']],
  [/xp\b/i, ['#222222', '#000000']],
  [/btg/i, ['#0b2a4a', '#04111f']],
];
const FALLBACK: [string, string][] = [['#2dd4bf', '#0f766e'], ['#60a5fa', '#1d4ed8'], ['#a78bfa', '#6d28d9'], ['#f472b6', '#be185d'], ['#fbbf24', '#b45309']];
export function cardGradient(name: string | null | undefined): string {
  const n = name ?? '';
  const hit = BRANDS.find(([re]) => re.test(n));
  let c: [string, string];
  if (hit) c = hit[1];
  else { let h = 0; for (const ch of n) h = (h * 31 + ch.charCodeAt(0)) >>> 0; c = FALLBACK[h % FALLBACK.length]!; }
  return `linear-gradient(135deg, ${c[0]}, ${c[1]})`;
}
