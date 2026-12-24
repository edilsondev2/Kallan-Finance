/**
 * Decides, from the question alone and with no model call, how much the assistant needs to send to the model.
 * Goal: Kallan answers like a general assistant (trips, purchases, plans, doubts) tied to the user's budget, while paying
 * only for what the question needs: a short context for general questions, the app guide only when the person asks where something is.
 */
const norm = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ').trim();

const APP_HELP = /\b(onde (fica|eu|esta|ta|acho|vejo)|em qual (tela|aba)|qual (tela|aba)|aba|tela|menu|como (eu )?(faco|vejo|conecto|cadastro|registro|mudo|altero|exporto|cancelo|assino)|nao (acho|encontro|consigo)|atalho|abrir)\b/;
const DETAIL = /\b(movimentac|extrato|transac|ultim[ao]s?|gastei|paguei|recebi|conta(s)?|saldo|cartao|cartoes|fatura|invest|categoria|assinatura|recorrente|debito|pix|boleto|desejo|projeto|meta(s)?)\b/;
const PURCHASE = /\b(comprar|compra|vale a pena|cabe|caber|parcel|financi|quero (um|uma|trocar|comprar|viajar)|trocar (de|o|a)|presente|orcamento|posso (gastar|comprar)|consigo (comprar|pagar|viajar))\b/;

export type AskPlan = { guide: boolean; detail: boolean; purchase: boolean; maxTokens: number };

/** `detail`: send accounts/cards/recent movements. `purchase`: add the deterministic budget line. `guide`: send the app map. */
export function planAsk(text: string, baseMax: number): AskPlan {
  const t = norm(text).slice(0, 500);
  const guide = APP_HELP.test(t);
  const detail = DETAIL.test(t);
  const purchase = PURCHASE.test(t);
  // Short, general answers need less room (the model's reasoning also counts against this limit).
  const maxTokens = detail || purchase ? baseMax : Math.min(baseMax, 900);
  return { guide, detail, purchase, maxTokens };
}

export type Turn = { role: 'user' | 'assistant'; text: string };

/** Only the recent turns go to the model (older ones are the biggest hidden cost of a long chat); the newest message is kept whole. */
export function trimHistory(messages: Turn[], keep = 6, maxChars = 700): Turn[] {
  const tail = messages.slice(-keep);
  return tail.map((m, i) => (i === tail.length - 1 ? m : { ...m, text: m.text.slice(0, maxChars) }));
}
