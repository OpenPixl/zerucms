<script setup lang="ts">
/**
 * Création d'une fiche : choisir la personne parmi les adhérent·e·s à jour de
 * cotisation (document Grist de l'association). Remplit le nom ; les
 * coordonnées, publiques une fois la fiche en ligne, ne sont reprises que
 * cochées. Absent si le document Grist n'est pas configuré.
 */
import { computed, inject, onMounted, ref } from 'vue';
import { ApiError } from '../../../components/admin/client';
import { ADMIN_CONTEXT, inputClass } from '../../../components/admin/context';
import type { Adherent, AdherentCoordonnees } from '../lib/types';
import { membresApi } from './client';

const props = defineProps<{
	/** Adhérent·e·s qui ont déjà une fiche. */
	dejaPresents: number[];
}>();
const emit = defineEmits<{ choix: [adherent: Adherent | null]; coordonnees: [valeurs: Partial<AdherentCoordonnees>] }>();
const { sessionExpired } = inject(ADMIN_CONTEXT)!;

const LIMITE = 8;
const CHAMPS = [
	{ cle: 'email', label: 'e-mail' },
	{ cle: 'telephone', label: 'téléphone' },
	{ cle: 'adresse', label: 'adresse postale' },
] as const;

const etat = ref<'chargement' | 'absent' | 'pret' | 'erreur'>('chargement');
const erreur = ref('');
const adherents = ref<Adherent[]>([]);
const recherche = ref('');
const choisi = ref<Adherent | null>(null);
const coches = ref<(keyof AdherentCoordonnees)[]>([]);
const lecture = ref(false);

function echec(e: unknown) {
	if (e instanceof ApiError && e.status === 401) return sessionExpired();
	erreur.value = (e as Error).message;
}

async function charger() {
	etat.value = 'chargement';
	erreur.value = '';
	try {
		const res = await membresApi.adherents();
		adherents.value = res.adherents;
		etat.value = res.disponible ? 'pret' : 'absent';
	} catch (e) {
		etat.value = 'erreur';
		echec(e);
	}
}
onMounted(charger);

/** Sans accents ni majuscules, comme la recherche du site. */
const simplifier = (t: string) => t.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();
const trouves = computed(() => {
	const mots = simplifier(recherche.value).split(/\s+/).filter(Boolean);
	return adherents.value.filter((a) => mots.every((m) => simplifier(`${a.nom} ${a.commune}`).includes(m)));
});

function choisir(a: Adherent | null) {
	choisi.value = a;
	recherche.value = '';
	coches.value = [];
	erreur.value = '';
	emit('choix', a);
}

async function reprendre() {
	if (!choisi.value) return;
	lecture.value = true;
	erreur.value = '';
	try {
		const lues = await membresApi.adherent(choisi.value.id);
		emit('coordonnees', Object.fromEntries(coches.value.map((c) => [c, lues[c]])));
		const vides = CHAMPS.filter((c) => coches.value.includes(c.cle) && !lues[c.cle]).map((c) => c.label);
		if (vides.length) erreur.value = `Absent de Grist : ${vides.join(', ')}.`;
		coches.value = [];
	} catch (e) {
		echec(e);
	} finally {
		lecture.value = false;
	}
}
</script>

<template>
	<section v-if="etat !== 'absent'" class="mb-5 space-y-3 rounded-xl bg-gray-100 p-4" aria-labelledby="mbr-adherent-titre">
		<h3 id="mbr-adherent-titre" class="font-heading text-sm font-semibold text-gray-900">Choisir parmi les adhérent·e·s à jour</h3>
		<p v-if="etat === 'chargement'" class="text-sm font-light text-gray-500">Lecture des adhésions…</p>

		<template v-else-if="choisi">
			<p class="flex flex-wrap items-center gap-2 text-sm text-gray-900">
				<i class="fa-solid fa-circle-check text-primary" aria-hidden="true"></i>
				<strong>{{ choisi.nom }}</strong>
				<button type="button" class="ml-auto text-primary hover:underline" @click="choisir(null)">Changer</button>
			</p>
			<p v-if="!choisi.droitImage" class="alerte-attention">Pas d'accord enregistré pour le droit à l'image : demandez-le avant de publier sa photo.</p>
			<fieldset>
				<legend class="champ-aide">Reprendre aussi de Grist (ces coordonnées seront publiques) :</legend>
				<div class="mt-2 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-gray-700">
					<label v-for="c in CHAMPS" :key="c.cle" class="flex items-center gap-1.5">
						<input v-model="coches" type="checkbox" :value="c.cle" class="rounded border-gray-300" />{{ c.label }}
					</label>
					<button type="button" class="bouton bouton-contour bouton-mini" :disabled="!coches.length || lecture" @click="reprendre">Reprendre</button>
				</div>
			</fieldset>
		</template>

		<template v-else-if="etat === 'pret'">
			<div>
				<label for="mbr-adherent" class="sr-only">Rechercher un·e adhérent·e</label>
				<input id="mbr-adherent" v-model="recherche" type="search" autocomplete="off" placeholder="Nom, prénom ou commune" :class="inputClass" @keydown.enter.prevent />
			</div>
			<ul v-if="trouves.length" class="divide-y divide-gray-100 overflow-hidden rounded-lg border border-gray-200 bg-white">
				<li v-for="a in trouves.slice(0, LIMITE)" :key="a.id">
					<button
						type="button"
						class="flex w-full items-center gap-2 px-3 py-2 text-left text-sm hover:bg-gray-100 disabled:opacity-60"
						:disabled="props.dejaPresents.includes(a.id)"
						@click="choisir(a)"
					>
						<span class="font-medium text-gray-900">{{ a.nom }}</span>
						<span class="text-xs text-gray-500">{{ a.commune }}</span>
						<span v-if="props.dejaPresents.includes(a.id)" class="ml-auto text-xs text-gray-500">a déjà une fiche</span>
					</button>
				</li>
			</ul>
			<p class="champ-aide" role="status">
				<template v-if="!adherents.length">Aucune cotisation réglée pour la saison en cours.</template>
				<template v-else-if="!trouves.length">Personne à ce nom parmi les adhérent·e·s à jour de cotisation.</template>
				<template v-else-if="trouves.length > LIMITE">{{ LIMITE }} sur {{ trouves.length }} : précisez la recherche.</template>
				Ou remplissez la fiche à la main ci-dessous.
			</p>
		</template>

		<p v-if="erreur" class="text-sm text-amber-800" role="alert">
			{{ erreur }}
			<button v-if="etat === 'erreur'" type="button" class="font-medium text-primary hover:underline" @click="charger">Réessayer</button>
		</p>
	</section>
</template>
