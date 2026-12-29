/**
 * Réglage « Confidentialité » du module « Site » : `confidentialite:` de
 * `src/content/reglages.yaml`, modifié en place (`yaml` Document :
 * commentaires et autres réglages gardés) et revalidé par
 * `parseReglages()`. Seules les valeurs qui s'écartent du défaut sont écrites.
 * Appliqué par `coordonnees-masquees.ts` après reconstruction du site.
 *
 * Code serveur uniquement.
 */
import { readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { parseDocument, YAMLMap } from 'yaml';
import { parseReglages } from '../config/site';
import type { Applied } from './content-transaction';
import { DEFAULT_CONFIDENTIALITE, type ReglageConfidentialite } from './coordonnees-masquees';
import { siteRoot } from './news-writer';

const fichier = () => join(siteRoot(), 'src', 'content', 'reglages.yaml');
const lire = () => readFile(fichier(), 'utf8').catch(() => null);

/** Réglage écrit dans les sources (peut attendre une publication). */
export async function readConfidentialite(): Promise<ReglageConfidentialite> {
	return parseReglages((await lire()) ?? '').confidentialite;
}

export async function saveConfidentialite(reglage: ReglageConfidentialite): Promise<{ applied: Applied } | { error: string }> {
	const avant = await lire();
	const actuel = parseReglages(avant ?? '').confidentialite;
	if (actuel.masquer === reglage.masquer && actuel.clic === reglage.clic) return { error: "Rien n'a changé." };

	const doc = parseDocument(avant ?? '');
	if (doc.errors.length) return { error: `reglages.yaml illisible : ${doc.errors[0].message}` };
	if (doc.contents === null) doc.contents = new YAMLMap() as never;
	const ecarts = (['masquer', 'clic'] as const).filter((k) => reglage[k] !== DEFAULT_CONFIDENTIALITE[k]);
	if (!ecarts.length) doc.delete('confidentialite');
	else doc.set('confidentialite', doc.createNode(Object.fromEntries(ecarts.map((k) => [k, reglage[k]]))));
	const texte = doc.toString({ lineWidth: 0, flowCollectionPadding: false });
	parseReglages(texte);
	await writeFile(fichier(), texte, 'utf8');
	return {
		applied: {
			restore: () => (avant === null ? rm(fichier(), { force: true }) : writeFile(fichier(), avant, 'utf8')),
			purge: async () => {},
		},
	};
}
