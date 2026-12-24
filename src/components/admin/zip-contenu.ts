/**
 * « Télécharger le fichier » d'un contenu (page, actualité, activité) : le
 * `.md` construit depuis le formulaire (modifications en cours comprises),
 * et, si le contenu a des photos (blocs « Photos », « Carrousel »,
 * sections « L'équipe », « Bandeau défilant », couverture), un `.zip` qui les contient avec le `.md`. Les photos y sont
 * citées par leur nom dans le `.zip` (`photo_1.jpg`, `couverture.jpg`…) :
 * l'archive se redépose telle quelle (`depot.ts`), dans ce contenu ou pour en
 * créer un autre — c'est ce qu'un membre de l'association modifie chez lui.
 *
 * Photos déjà publiées : lues dans les sources (`GET /api/admin/photos-contenu`) ;
 * photos choisies dans le formulaire : celles du navigateur.
 */
import { zipSync } from 'fflate';
import { BLOC_PHOTO, BLOC_PHOTO_NOUVELLE, type Bloc } from '../../lib/blocs';
import { HOME_MODULES, type HomeModule } from '../../lib/home-modules';
import { remplacerPhotos } from '../../lib/blocs';
import { transformerPhotos } from './blocs-fichier';
import { downloadMarkdown } from './markdown-file';
import type { BlocPhotos } from './modules/pages/bloc-photos';

export interface Couverture {
	/** `cover:` actuel des sources (`./cover.jpg`), ou `null`. */
	actuelle: string | null;
	/** Photo choisie dans le formulaire (remplace l'actuelle), ou `null`. */
	nouvelle: File | null;
	/** Photo actuelle retirée dans le formulaire. */
	retiree: boolean;
}

const extension = (nom: string) => (nom.split('.').pop() ?? 'jpg').toLowerCase();

async function lireSource(dossier: string, fichier: string): Promise<Uint8Array> {
	const r = await fetch(`/api/admin/photos-contenu?${new URLSearchParams({ dossier, fichier })}`, { credentials: 'same-origin' });
	if (!r.ok) throw new Error(`Photo « ${fichier} » introuvable dans les sources : enregistrez le contenu, puis réessayez.`);
	return new Uint8Array(await r.arrayBuffer());
}

export async function telechargerContenu(options: {
	/** Nom du fichier sans extension (adresse du contenu). */
	nom: string;
	/** Dossier du contenu relatif à `src/content/` (`news/<slug>`…), `null` à la création. */
	dossier: string | null;
	blocs: Record<string, Bloc>;
	/** Sections d'une page enrichie (photos de leurs éléments comprises dans le `.zip`). */
	sections?: HomeModule[];
	photos: BlocPhotos | null;
	couverture?: Couverture;
	/** Logo (fiche d'un membre) : comme la couverture, `logo.<ext>` dans le `.zip`. */
	logo?: Couverture;
	/** `.md` du contenu avec ces blocs, ces sections et cette couverture (`cover:` = nom dans le `.zip`). */
	construire: (blocs: Record<string, Bloc>, cover?: string, sections?: HomeModule[], logo?: string) => string;
}): Promise<void> {
	const { nom, dossier, photos } = options;
	const fichiers: Record<string, Uint8Array> = {};
	const noms = new Map<string, string>();
	let nouvelles = 0;
	const attente: Promise<void>[] = [];

	const renommer = (valeur: unknown): unknown => {
		if (typeof valeur !== 'string' || !valeur) return valeur;
		const deja = noms.get(valeur);
		if (deja) return deja;
		if (BLOC_PHOTO.test(valeur) && dossier) {
			const fichier = valeur.replace(/^\.\//, '');
			noms.set(valeur, fichier);
			attente.push(lireSource(dossier, fichier).then((data) => void (fichiers[fichier] = data)));
			return fichier;
		}
		const blob = BLOC_PHOTO_NOUVELLE.test(valeur) ? photos?.fichier(valeur) : null;
		if (!blob) return valeur;
		const fichier = `nouvelle_${++nouvelles}.${blob.type === 'image/png' ? 'png' : blob.type === 'image/webp' ? 'webp' : blob.type === 'image/svg+xml' ? 'svg' : 'jpg'}`;
		noms.set(valeur, fichier);
		attente.push(blob.arrayBuffer().then((data) => void (fichiers[fichier] = new Uint8Array(data))));
		return fichier;
	};
	const blocs = Object.fromEntries(Object.entries(options.blocs).map(([id, bloc]) => [id, transformerPhotos(id, bloc, renommer) as Bloc]));
	const sections = (options.sections ?? []).map((m, i) => {
		const def = HOME_MODULES[m.type];
		return def ? (remplacerPhotos(def, m, `Section ${i + 1}`, renommer) as HomeModule) : m;
	});

	/** Couverture ou logo : ajouté au `.zip` sous `<base>.<ext>`, `undefined` sans image. */
	const joindre = (image: Couverture | undefined, base: string): string | undefined => {
		if (image?.nouvelle) {
			const file = image.nouvelle;
			const fichier = `${base}.${extension(file.name)}`;
			attente.push(file.arrayBuffer().then((data) => void (fichiers[fichier] = new Uint8Array(data))));
			return fichier;
		}
		if (image?.actuelle && !image.retiree && dossier) {
			const source = image.actuelle.replace(/^\.\//, '');
			const fichier = `${base}.${extension(source)}`;
			attente.push(lireSource(dossier, source).then((data) => void (fichiers[fichier] = data)));
			return fichier;
		}
		return undefined;
	};
	const cover = joindre(options.couverture, 'couverture');
	const logo = joindre(options.logo, 'logo');

	if (!attente.length) {
		downloadMarkdown(`${nom}.md`, options.construire(options.blocs, undefined, options.sections));
		return;
	}
	await Promise.all(attente);
	fichiers[`${nom}.md`] = new TextEncoder().encode(options.construire(blocs, cover, sections, logo));
	// Photos déjà compressées : stockées sans recompression.
	const zip = zipSync(Object.fromEntries(Object.entries(fichiers).map(([n, d]) => [n, [d, { level: n.endsWith('.md') ? 6 : 0 }]])));
	const url = URL.createObjectURL(new Blob([zip as BlobPart], { type: 'application/zip' }));
	const lien = document.createElement('a');
	lien.href = url;
	lien.download = `${nom}.zip`;
	lien.click();
	URL.revokeObjectURL(url);
}
