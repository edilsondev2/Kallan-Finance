import { createServerFn } from '@tanstack/react-start';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import { maskDoc } from '@/modules/billing/asaas.logic';

/** What the connect card shows: the account holder's name and the linked document, masked. */
export const getIdentity = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { readDoc, accountName } = await import('./doc.server');
    const [doc, name] = await Promise.all([readDoc(context.userId).catch(() => null), accountName(context.userId).catch(() => '')]);
    return { name, docMasked: doc ? maskDoc(doc) : null, cpfReady: !!doc && doc.length === 11 };
  });
