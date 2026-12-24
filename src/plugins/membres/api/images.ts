/** Image envoyée par le formulaire : `{ action: keep|remove|replace, type?, data? (base64) }`, absente = inchangée. */
import { readCover } from '../../../lib/admin-cover';
import type { CoverChange } from '../../../lib/news-writer';

export function lireImage(raw: unknown, quoi: string): { change: CoverChange } | { error: string } {
	const action = (raw as { action?: unknown } | undefined)?.action;
	if (action === 'remove') return { change: { action: 'remove' } };
	if (action !== 'replace') return { change: { action: 'keep' } };
	const { data, error } = readCover(raw);
	return data ? { change: { action: 'replace', data } } : { error: `${quoi} : ${error ?? 'image manquante.'}` };
}
