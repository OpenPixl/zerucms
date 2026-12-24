/**
 * Section « Membres » (accueil et pages enrichies) ajoutée au catalogue
 * `src/lib/home-modules.ts` ; rendu : `MembresSection.astro`. Module pur :
 * aussi utilisé par l'îlot d'admin.
 */
import type { HomeModuleDef } from '../../../lib/home-modules';
import { OPTIONS_FOND } from '../../../lib/section-fonds';
import { OPTIONS_AFFICHAGE, PAR_GROUPE } from '../lib/affichage.ts';

export const SECTIONS_MEMBRES = {
	membres: {
		label: 'Membres',
		description: 'Les cartes des membres : toutes, rangées par groupe, ou les premières.',
		icon: 'fa-address-card',
		plugin: 'membres',
		fields: [
			{ name: 'surtitre', label: 'Surtitre', type: 'text', default: '' },
			{ name: 'titre', label: 'Titre', type: 'text', default: 'Nos membres' },
			{ name: 'texte', label: 'Texte d’introduction', type: 'textarea', default: '' },
			{
				name: 'affichage',
				label: 'Membres affichés',
				type: 'select',
				default: '4',
				help: 'Pour cette section seulement ; la page des membres a son propre réglage (« Pages », page « Membres »).',
				options: OPTIONS_AFFICHAGE,
			},
			{ name: 'titres-groupes', label: 'Titres des groupes', type: 'titres-groupes', default: '', si: 'affichage', siVaut: PAR_GROUPE, help: 'Vide = nom du groupe. Pour changer ce nom partout : module « Membres ».' },
			{ name: 'intitule-groupe', label: 'Intitulé au-dessus du nom de chaque groupe', type: 'text', default: '', si: 'affichage', siVaut: PAR_GROUPE, help: 'Ex. « La sphère », « Le pôle ». Vide = aucun.' },
			{ name: 'lien-texte', label: 'Lien vers la page des membres', type: 'text', default: 'Voir tous les membres', help: 'Vide = pas de lien.' },
			{
				name: 'fond',
				label: 'Couleur du fond',
				type: 'select',
				default: 'fond',
				help: 'Teintes de la charte graphique : elles suivent ses couleurs et le mode sombre.',
				options: [...OPTIONS_FOND.filter((o) => o.value === 'fond'), ...OPTIONS_FOND.filter((o) => o.value !== 'fond')],
			},
		],
	},
} satisfies Record<string, HomeModuleDef>;
