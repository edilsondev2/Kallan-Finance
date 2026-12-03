/**
 * Deterministic category suggestion for imported (Open Finance) transactions, from the bank's own description.
 * Conservative: unknown merchants fall back to the generic "Outros ..." category. Never overrides a category the person chose.
 */
export type Suggestion = string; // category name (matches the default personal categories)

const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

const OUT: [Suggestion, RegExp][] = [
  ['Compras', /mercado ?livre|mercadolivre|mercado pago|shopee|amazon(?! prime)|magalu|magazine ?luiza|americanas|shein|renner|riachuelo|c ?& ?a\b|aliexpress|casas ?bahia|kabum|netshoes|zara|dafiti/],
  ['Assinaturas', /netflix|spotify|disney|hbo|max\.com|prime ?video|amazon ?prime|youtube|apple\.com|icloud|google ?(one|play|storage)|deezer|globoplay|paramount|crunchyroll|microsoft|adobe|chatgpt|openai/],
  ['Alimentação', /ifood|rappi|restaurante|lanchonete|padaria|pizzaria|hamburg|burger|mc ?donald|subway|supermercado|mercado|atacad|assai|carrefour|pao de acucar|extra\b|sorvet|acai|cafe|bar e |churrasc|a[cç]ougue|hortifruti/],
  ['Transporte', /\buber\b|\b99\b|99 ?app|cabify|posto|shell|ipiranga|combust|gasolina|estaciona|pedagio|sem ?parar|conectcar|metro\b|bilhete|onibus|passagem|latam|gol linhas|azul linhas/],
  ['Moradia', /aluguel|condominio|neoenergia|enel\b|cpfl|cemig|coelba|energia|light\b|sabesp|embasa|copasa|agua e esgoto|\bgas\b|iptu|imobiliaria/],
  ['Saúde', /farmacia|drogaria|drogasil|droga ?raia|pague menos|hospital|clinica|laboratorio|unimed|dentista|odonto|consulta|plano de saude/],
  ['Educação', /escola|faculdade|universidade|curso|udemy|alura|colegio|mensalidade esc/],
  ['Lazer', /cinema|ingresso|steam|playstation|xbox|nintendo|teatro|show\b|hotel|airbnb|decolar|booking|parque|boliche/],
  ['Serviços', /claro|vivo\b|\btim\b|\boi\b|telefon|internet|banda larga|seguro|cartorio|tarifa|anuidade|mensalidade|lavanderia|barbearia|salao/],
];

const IN: [Suggestion, RegExp][] = [
  ['Salário', /salario|folha de pag|proventos|pagamento de salario|remuneracao/],
  ['Rendimentos', /rendimento|rend pago|juros|dividendo|cdb|lci|lca|resgate|cashback/],
];

export function suggestCategory(description: string, direction: 'in' | 'out'): Suggestion {
  const d = norm(description);
  for (const [name, re] of direction === 'out' ? OUT : IN) if (re.test(d)) return name;
  return direction === 'out' ? 'Outros gastos' : 'Outros recebimentos';
}
