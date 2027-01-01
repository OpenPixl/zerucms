<script setup lang="ts">
/**
 * Onglet « Créneaux » d'une fiche d'activité (module « Activités », plugin
 * activités) : créneaux Grist de la saison vers lesquels mène la fiche, et
 * bouton « Créer le créneau dans Grist » (une ligne de la table `Activite`).
 *
 * Placé dans le `<form>` de la fiche : boutons `type="button"`, touche Entrée
 * retenue et aucun champ `required`, pour ne jamais enregistrer la fiche ni
 * bloquer son envoi. Règles communes avec le serveur : `../lib/creneau.ts`.
 */
import { computed, inject, onMounted, reactive, ref, watch } from 'vue';
import { ApiError } from '../../../components/admin/client';
import { ADMIN_CONTEXT, inputClass } from '../../../components/admin/context';
import { TYPES_ACTIVITE_INSCRIPTION } from '../../../lib/grist-asso/choices';
import { outilActif } from '../..';
import { creneauDeLaFiche, FAMILLES_CRENEAU, HEURES_CRENEAU, jourDe, JOURS_CRENEAU, lireCreneau, nomPropose, PLACES_MAX, SEANCES_MAX, type CibleFiche } from '../lib/creneau';
import type { EtatCreneaux } from '../lib/creneaux-grist';
import { creneauxApi } from './client';

/** La fiche telle qu'elle est dans le formulaire. */
const props = defineProps<{ fiche: CibleFiche }>();
const { sessionExpired } = inject(ADMIN_CONTEXT)!;

const planning = outilActif('activites', 'planning');
const inscription = outilActif('activites', 'inscription');

const etat = ref<EtatCreneaux | null>(null);
const erreurEtat = ref('');
const erreurs = ref<string[]>([]);
const succes = ref('');
const envoi = ref(false);

const saisie = reactive({
	nom: nomPropose(props.fiche),
	type: props.fiche.typeGrist,
	famille: '',
	jour: '',
	debut: '',
	fin: '',
	lieu: '',
	encadrants: [] as number[],
	ouverture: '',
	seances: '' as string | number,
	tarif: '',
	tarifNonAdherent: '',
	adhesionRequise: false,
	places: '' as string | number,
	publiee: false,
});

/** Le jour suit la date de la première séance. */
watch(
	() => saisie.ouverture,
	(date) => {
		const jour = jourDe(date);
		if ((JOURS_CRENEAU as readonly string[]).includes(jour)) saisie.jour = jour;
	},
);

const rang = (jour: string) => (JOURS_CRENEAU as readonly string[]).indexOf(jour);
const creneaux = computed(() =>
	(etat.value?.creneaux ?? [])
		.filter((c) => creneauDeLaFiche(props.fiche, c.nom, c.type))
		.sort((a, b) => rang(a.jour) - rang(b.jour) || a.debut.localeCompare(b.debut)),
);
/** Nom ou type que le bouton « S'inscrire » de la fiche ne retrouverait pas. */
const horsFiche = computed(() => inscription && Boolean(saisie.nom.trim() && saisie.type) && !creneauDeLaFiche(props.fiche, saisie.nom, saisie.type));

const dateFr = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });

async function charger() {
	erreurEtat.value = '';
	try {
		etat.value = await creneauxApi.etat();
	} catch (err) {
		if (err instanceof ApiError && err.status === 401) return sessionExpired();
		erreurEtat.value = (err as Error).message;
	}
}
onMounted(charger);

async function creer() {
	succes.value = '';
	erreurs.value = lireCreneau({ ...saisie }, { placesObligatoires: inscription }).erreurs;
	if (erreurs.value.length) return;
	envoi.value = true;
	try {
		const r = await creneauxApi.creer({ ...saisie });
		succes.value = `Créneau créé dans Grist : ${saisie.jour.toLowerCase()}, ${saisie.debut} – ${saisie.fin}.`;
		if (r.calculees.length) succes.value += ` Calculé par votre document, donc non repris du formulaire : ${r.calculees.join(', ')}.`;
		// Prêt pour un autre créneau de la même activité : seul l'horaire est à refaire.
		Object.assign(saisie, { jour: '', debut: '', fin: '', ouverture: '' });
		if (r.etat) etat.value = r.etat;
		else await charger();
	} catch (err) {
		if (err instanceof ApiError && err.status === 401) return sessionExpired();
		erreurs.value = [(err as Error).message];
	} finally {
		envoi.value = false;
	}
}

/** Entrée dans un champ : n'envoie pas le formulaire de la fiche. */
function retenirEntree(event: KeyboardEvent) {
	if (event.target instanceof HTMLInputElement || event.target instanceof HTMLSelectElement) event.preventDefault();
}
</script>

<template>
	<div class="space-y-4 text-sm" @keydown.enter="retenirEntree">
		<div v-if="erreurEtat" class="alerte-erreur" role="alert">
			{{ erreurEtat }}
			<button type="button" class="ml-1 font-semibold underline" @click="charger">Réessayer</button>
		</div>
		<p v-else-if="!etat" class="text-gray-500">Chargement…</p>
		<p v-else-if="!etat.configure" class="text-gray-500">
			Grist n'est pas encore relié au site : le bureau peut le faire dans Paramètres → Site, onglet Grist.
		</p>

		<template v-else>
			<section>
				<h3 class="text-sm font-semibold text-gray-700">Créneaux de cette activité, saison en cours</h3>
				<p v-if="!creneaux.length" class="champ-aide">Aucun pour l'instant.</p>
				<ul v-else class="mt-2 divide-y divide-gray-100 rounded-xl border border-gray-100">
					<li v-for="c in creneaux" :key="c.id" class="flex items-center gap-3 px-4 py-2.5">
						<span class="min-w-0 flex-1">
							<span class="block truncate font-medium" :class="c.publiee ? 'text-gray-900' : 'text-gray-500'">{{ c.nom }}</span>
							<span class="block text-xs font-light text-gray-500">
								{{ c.jour || 'Jour à préciser' }}<template v-if="c.debut">, {{ c.debut }} – {{ c.fin }}</template><template v-if="c.lieu"> · {{ c.lieu }}</template><template v-if="c.ouverture"> · à partir du {{ dateFr(c.ouverture) }}</template><template v-if="c.places"> · {{ c.places }} place{{ c.places > 1 ? 's' : '' }}</template>
							</span>
						</span>
						<span v-if="!c.publiee" class="shrink-0 rounded-full bg-gray-100 px-2 py-0.5 text-xs text-gray-600">Non publié</span>
					</li>
				</ul>
				<p class="champ-aide">Modifier ou supprimer un créneau : table « Activite » de votre document Grist.</p>
			</section>

			<fieldset class="space-y-3 rounded-xl bg-gray-100 p-4" :disabled="envoi">
				<legend class="sr-only">Nouveau créneau</legend>
				<h3 class="flex items-center gap-2 text-sm font-semibold text-gray-700">
					<i class="fa-solid fa-calendar-plus text-primary" aria-hidden="true"></i>
					Nouveau créneau
				</h3>
				<div>
					<label for="cr-nom" class="champ-libelle">Nom</label>
					<input id="cr-nom" v-model="saisie.nom" type="text" maxlength="150" :class="inputClass" />
					<p v-if="horsFiche" class="mt-1 text-xs text-amber-800" role="status">
						Avec ce nom et ce type, le bouton « S'inscrire » de la fiche ne mènera pas à ce créneau : reprenez ceux indiqués
						dans « Informations », ou complétez-les.
					</p>
				</div>
				<div class="grid gap-3 sm:grid-cols-2">
					<div>
						<label for="cr-type" class="champ-libelle">Type d'activité</label>
						<select id="cr-type" v-model="saisie.type" :class="inputClass">
							<option value="" disabled>Choisir…</option>
							<option v-for="t in TYPES_ACTIVITE_INSCRIPTION" :key="t" :value="t">{{ t }}</option>
						</select>
					</div>
					<div v-if="planning">
						<label for="cr-famille" class="champ-libelle">Couleur dans le planning</label>
						<select id="cr-famille" v-model="saisie.famille" :class="inputClass">
							<option value="">Absent du planning</option>
							<option v-for="f in FAMILLES_CRENEAU" :key="f.id" :value="f.id">{{ f.label }}</option>
						</select>
					</div>
				</div>
				<div class="grid gap-3 sm:grid-cols-2">
					<div>
						<label for="cr-ouverture" class="champ-libelle">Première séance <span class="font-light text-gray-500">(facultatif)</span></label>
						<input id="cr-ouverture" v-model="saisie.ouverture" type="date" :class="inputClass" />
						<p class="champ-aide">Vide : chaque semaine.</p>
					</div>
					<div>
						<label for="cr-seances" class="champ-libelle">Nombre de séances <span class="font-light text-gray-500">(facultatif)</span></label>
						<input id="cr-seances" v-model="saisie.seances" type="number" min="1" :max="SEANCES_MAX" :class="inputClass" />
						<p class="champ-aide">Une par semaine. Vide : sans fin.</p>
					</div>
				</div>
				<div class="grid gap-3 sm:grid-cols-3">
					<div>
						<label for="cr-jour" class="champ-libelle">Jour</label>
						<select id="cr-jour" v-model="saisie.jour" :class="inputClass">
							<option value="" disabled>Choisir…</option>
							<option v-for="j in JOURS_CRENEAU" :key="j" :value="j">{{ j }}</option>
						</select>
					</div>
					<div>
						<label for="cr-debut" class="champ-libelle">Début</label>
						<select id="cr-debut" v-model="saisie.debut" :class="inputClass">
							<option value="" disabled>Choisir…</option>
							<option v-for="h in HEURES_CRENEAU.slice(0, -1)" :key="h" :value="h">{{ h }}</option>
						</select>
					</div>
					<div>
						<label for="cr-fin" class="champ-libelle">Fin</label>
						<select id="cr-fin" v-model="saisie.fin" :class="inputClass">
							<option value="" disabled>Choisir…</option>
							<option v-for="h in HEURES_CRENEAU.filter((x) => x > (saisie.debut || HEURES_CRENEAU[0]))" :key="h" :value="h">{{ h }}</option>
						</select>
					</div>
				</div>
				<div class="grid gap-3 sm:grid-cols-2">
					<div>
						<label for="cr-lieu" class="champ-libelle">Lieu <span class="font-light text-gray-500">(facultatif)</span></label>
						<input id="cr-lieu" v-model="saisie.lieu" type="text" maxlength="150" :class="inputClass" />
					</div>
					<div>
						<label for="cr-places" class="champ-libelle">Nombre de places <span v-if="!inscription" class="font-light text-gray-500">(facultatif)</span></label>
						<input id="cr-places" v-model="saisie.places" type="number" min="1" :max="PLACES_MAX" :class="inputClass" />
						<p v-if="inscription" class="champ-aide">Au-delà : liste d'attente.</p>
					</div>
				</div>
				<div class="grid gap-3 sm:grid-cols-2">
					<div>
						<label for="cr-tarif" class="champ-libelle">Tarif en euros</label>
						<input id="cr-tarif" v-model="saisie.tarif" type="text" inputmode="decimal" placeholder="Gratuit" :class="inputClass" />
					</div>
					<div>
						<label for="cr-tarif-ext" class="champ-libelle">Tarif non adhérent <span class="font-light text-gray-500">(facultatif)</span></label>
						<input id="cr-tarif-ext" v-model="saisie.tarifNonAdherent" type="text" inputmode="decimal" placeholder="Le même" :class="inputClass" />
					</div>
				</div>
				<label class="flex items-center gap-2 text-gray-700">
					<input v-model="saisie.adhesionRequise" type="checkbox" class="rounded border-gray-300" />
					Adhésion requise
				</label>
				<fieldset v-if="etat.encadrants.length">
					<legend class="champ-libelle">Encadrement <span class="font-light text-gray-500">(facultatif)</span></legend>
					<div class="mt-1 flex flex-wrap gap-x-4 gap-y-1">
						<label v-for="e in etat.encadrants" :key="e.id" class="flex items-center gap-2 text-gray-700">
							<input v-model="saisie.encadrants" type="checkbox" :value="e.id" class="rounded border-gray-300" />
							{{ e.nom }}
						</label>
					</div>
					<p class="champ-aide">Personnes qui encadrent déjà une activité. Une autre s'ajoute dans Grist.</p>
				</fieldset>
				<div>
					<label class="flex items-center gap-2 font-semibold text-gray-700">
						<input v-model="saisie.publiee" type="checkbox" class="rounded border-gray-300" />
						Publier tout de suite
					</label>
					<p class="champ-aide">
						{{ saisie.publiee ? 'Visible sur le site dès sa création.' : 'Le créneau attendra la case « Publiée » dans Grist.' }}
						<template v-if="inscription && !saisie.publiee"> D'ici là, la fiche propose une préinscription si elle n'a aucun autre créneau publié.</template>
						<template v-if="planning && saisie.publiee && !saisie.famille"> Pour qu'il figure au planning, choisissez sa couleur.</template>
					</p>
				</div>

				<ul v-if="erreurs.length" class="alerte-erreur" role="alert">
					<li v-for="e in erreurs" :key="e">{{ e }}</li>
				</ul>
				<p v-if="succes" class="alerte-succes" role="status">{{ succes }}</p>
				<button type="button" class="bouton bouton-primaire" :disabled="envoi" @click="creer">
					<i class="fa-solid mr-1.5" :class="envoi ? 'fa-spinner fa-spin' : 'fa-plus'" aria-hidden="true"></i>
					{{ envoi ? 'Création…' : 'Créer le créneau dans Grist' }}
				</button>
			</fieldset>
		</template>
	</div>
</template>
