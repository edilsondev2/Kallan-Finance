/**
 * Catalogue of third-party apps. Nothing here is connected: `status` says what is true today.
 * 'soon' = planned, not built. A connection may only be shown as available once its server-side flow exists and was verified.
 */
export type IntegrationStatus = 'soon' | 'unavailable';
export type Integration = { id: string; name: string; description: string; status: IntegrationStatus };

export const INTEGRATIONS: Integration[] = [
  { id: 'whatsapp', name: 'WhatsApp', description: 'Registrar gastos e receber avisos conversando.', status: 'soon' },
  { id: 'gmail', name: 'Gmail', description: 'Encontrar faturas e comprovantes nos seus e-mails.', status: 'soon' },
  { id: 'google-calendar', name: 'Google Calendar', description: 'Lembretes de vencimentos e prazos de metas na sua agenda.', status: 'soon' },
  { id: 'google-docs', name: 'Google Docs', description: 'Exportar relatórios e planos para um documento.', status: 'soon' },
  { id: 'canva', name: 'Canva', description: 'Transformar seus resultados em imagens para compartilhar.', status: 'soon' },
  { id: 'evernote', name: 'Evernote', description: 'Guardar anotações e planos financeiros.', status: 'soon' },
];

export const STATUS_LABEL: Record<IntegrationStatus, string> = { soon: 'Em breve', unavailable: 'Indisponível' };
