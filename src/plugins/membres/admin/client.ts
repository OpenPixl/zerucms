/** Appels du module « Membres » (routes `/api/admin/membres*`, `../api/`). */
import { request, type CoverUpdate, type PublishStatus, type SaveOptions, type SaveResult } from '../../../components/admin/client';
import type { Groupe } from '../lib/groupes';
import type { Adherent, AdherentCoordonnees, MembreSaisie, MembreSource } from '../lib/types';

/** Ligne de la liste du module. */
export interface MembreLigne {
	slug: string;
	nom: string;
	isPublish: boolean;
	groupe: string;
	adherent: number | null;
	href: string;
	thumbnail: string | null;
}

/** Fiche des sources avec les aperçus des images publiées (formulaire). */
export interface MembreFiche extends MembreSource {
	coverUrl: string | null;
	logoUrl: string | null;
	blocPhotoUrls: Record<string, string>;
}

export interface MembreImages {
	cover: CoverUpdate;
	logo: CoverUpdate;
}

const URL = '/api/admin/membres';
/** Enregistrement sans publier : `?publier=non` (cf. `src/components/admin/lot.ts`). */
const url = (chemin: string, options?: SaveOptions) => `${URL}${chemin}${options?.deferred ? '?publier=non' : ''}`;

export const membresApi = {
	list: () =>
		request<{ membres: MembreLigne[]; groupes: Groupe[]; status: PublishStatus; availability: { ok: boolean; reason?: string } }>('GET', URL),
	get: (slug: string) => request<MembreFiche>('GET', `${URL}/${slug}`),
	/** Adhérent·e·s à jour de cotisation (Grist) ; `disponible` faux si le document n'est pas configuré. */
	adherents: () => request<{ disponible: boolean; adherents: Adherent[] }>('GET', `${URL}/adherents`),
	adherent: (id: number) => request<AdherentCoordonnees>('GET', `${URL}/adherents?id=${id}`),
	create: (membre: MembreSaisie, images: MembreImages, options?: SaveOptions) => request<SaveResult>('POST', url('', options), { membre, ...images }),
	update: (slug: string, membre: MembreSaisie, images: MembreImages, options?: SaveOptions) =>
		request<SaveResult>('PUT', url(`/${slug}`, options), { membre, ...images }),
	remove: (slug: string, options?: SaveOptions) => request<SaveResult>('DELETE', url(`/${slug}`, options), { confirm: slug }),
	saveOrder: (niveaux: Record<string, string[]>, groupes: string[] | null, options?: SaveOptions) =>
		request<SaveResult>('PUT', url('/ordre', options), { niveaux, groupes: groupes ?? undefined }),
	saveGroupe: (slug: string | null, label: string, options?: SaveOptions) =>
		request<SaveResult>(slug ? 'PUT' : 'POST', url(`/groupes${slug ? `/${slug}` : ''}`, options), { label }),
	removeGroupe: (slug: string, options?: SaveOptions) => request<SaveResult>('DELETE', url(`/groupes/${slug}`, options), { confirm: slug }),
};
