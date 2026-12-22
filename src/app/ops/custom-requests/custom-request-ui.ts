import type { QuoteStatus } from '@luvngift/shared';

/** Where the request stands, in the Head of Partner Network's words. */
export const QUOTE_STATUS_LABELS: Record<QuoteStatus, string> = {
  AWAITING_QUOTE: 'Needs a cost',
  QUOTED: 'Quoted, waiting for the customer',
  CHANGES_REQUESTED: 'Customer asked for changes',
  ACCEPTED: 'Accepted',
  DECLINED: 'Customer declined',
};

/** A one-line title from the request text: its occasion and gift type when given. */
export function requestTitle(request: string): string {
  const field = (name: string) => request.match(new RegExp(`^\\s*${name}\\s*:\\s*(.+)$`, 'im'))?.[1]?.trim();
  return [field('Occasion'), field('Gift Type')].filter(Boolean).join(' · ') || 'Custom gift';
}
