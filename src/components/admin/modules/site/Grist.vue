<script setup lang="ts">
/**
 * Onglet « Grist » du module « Site » : serveur Grist du site (adresse et clé
 * d'API, vérifiées avant d'être gardées), puis document des données
 * (adhésions d'une association, devis et factures d'une entreprise) : le
 * créer, en rattacher un existant, le vérifier et ajouter ce qui manque.
 * Route `/api/admin/grist`, logique `src/lib/grist-documents.ts`. Sans
 * reconstruction du site.
 */
import { onMounted, reactive, ref } from 'vue';
import { ApiError, gristApi, type GristEtat, type GristVerification } from '../../client';
import { inputClass } from '../../context';

const emit = defineEmits<{ sessionExpiree: [] }>();

const etat = ref<GristEtat | null>(null);
const url = ref('');
const cle = ref('');
/** Formulaire du serveur ouvert (toujours, tant que rien n'est réglé). */
const reglerServeur = ref(false);
const busy = ref('');
const erreur = ref('');
const succes = ref('');

/** Saisie en cours par document. */
interface Saisie {
	mode: '' | 'creer' | 'rattacher';
	espaces: { id: number; label: string }[];
	espace: number | '';
	nom: string;
	adresse: string;
	detacher: boolean;
	verification: GristVerification | null;
	nouveau: boolean;
}
const saisies = reactive<Record<string, Saisie>>({});

function recevoir(e: GristEtat) {
	etat.value = e;
	url.value = e.url;
	cle.value = '';
	reglerServeur.value = !e.url || !e.cle;
	for (const d of e.documents) saisies[d.id] ??= { mode: '', espaces: [], espace: '', nom: d.label, adresse: '', detacher: false, verification: null, nouveau: false };
}

async function agir(quoi: string, action: () => Promise<void>) {
	erreur.value = succes.value = '';
	busy.value = quoi;
	try {
		await action();
	} catch (e) {
		if (e instanceof ApiError && e.status === 401) return emit('sessionExpiree');
		erreur.value = (e as Error).message;
		// Une création interrompue a pu rattacher le document : état relu.
		if (quoi.startsWith('creer')) await gristApi.charger().then((r) => recevoir(r.etat)).catch(() => {});
	} finally {
		busy.value = '';
	}
}

onMounted(() => agir('charger', async () => recevoir((await gristApi.charger()).etat)));

const enregistrerServeur = () =>
	agir('serveur', async () => {
		recevoir((await gristApi.serveur(url.value.trim(), cle.value.trim())).etat);
		succes.value = 'Grist répond : serveur enregistré.';
	});

const ouvrir = (id: string, mode: 'creer' | 'rattacher') =>
	agir(`ouvrir-${id}`, async () => {
		const s = saisies[id];
		if (mode === 'creer') {
			s.espaces = (await gristApi.espaces(id)).espaces;
			s.espace = s.espaces[0]?.id ?? '';
			if (!s.espaces.length) throw new Error('Aucun espace de travail où créer un document : donnez au compte de la clé d’API le droit de modifier un espace dans Grist.');
		}
		s.mode = mode;
	});

const creer = (id: string) =>
	agir(`creer-${id}`, async () => {
		const s = saisies[id];
		recevoir((await gristApi.creer(id, Number(s.espace), s.nom.trim())).etat);
		Object.assign(s, { mode: '', nouveau: true, verification: null });
	});
const rattacher = (id: string) =>
	agir(`rattacher-${id}`, async () => {
		const s = saisies[id];
		recevoir((await gristApi.rattacher(id, s.adresse.trim())).etat);
		Object.assign(s, { mode: '', adresse: '' });
		s.verification = (await gristApi.verifier(id)).verification;
	});
const detacher = (id: string) =>
	agir(`detacher-${id}`, async () => {
		const s = saisies[id];
		if (!s.detacher) return void (s.detacher = true);
		recevoir((await gristApi.detacher(id)).etat);
		Object.assign(s, { detacher: false, verification: null, nouveau: false });
	});
const verifier = (id: string) => agir(`verifier-${id}`, async () => void (saisies[id].verification = (await gristApi.verifier(id)).verification));
const completer = (id: string) =>
	agir(`completer-${id}`, async () => {
		saisies[id].verification = (await gristApi.completer(id)).verification;
		succes.value = 'Tables et colonnes ajoutées dans Grist.';
	});
const manque = (v: GristVerification) => v.tables.length + v.colonnes.length > 0;
</script>

<template>
	<p class="mb-4 text-sm font-light text-gray-600">
		Grist est le tableur en ligne où le site range ses données. Indiquez votre serveur, puis laissez le site créer son document.
	</p>
	<p v-if="erreur" class="mb-4 alerte-erreur" role="alert">{{ erreur }}</p>
	<p v-if="succes" class="mb-4 alerte-succes" role="status">{{ succes }}</p>
	<p v-if="!etat && !erreur" class="text-sm font-light text-gray-500">Chargement…</p>

	<template v-if="etat">
		<section class="rounded-xl border border-gray-200 p-4" aria-labelledby="grist-serveur">
			<h3 id="grist-serveur" class="font-heading text-sm font-semibold text-gray-900"><i class="fa-solid fa-server mr-1.5 text-gray-500" aria-hidden="true"></i>Serveur Grist</h3>
			<div v-if="!reglerServeur" class="mt-2 flex flex-wrap items-center gap-2 text-sm">
				<span class="min-w-0 flex-1 break-all">{{ etat.url }}</span>
				<button v-if="!etat.urlFixe || !etat.cleFixe" type="button" class="bouton bouton-mini bouton-contour" @click="reglerServeur = true">
					<i class="fa-solid fa-pen" aria-hidden="true"></i>Modifier
				</button>
				<p v-else class="w-full text-xs text-gray-500">Réglé dans le fichier <code>.env</code> du serveur.</p>
			</div>
			<form v-else class="mt-3 space-y-4" @submit.prevent="enregistrerServeur">
				<div>
					<label for="grist-url" class="champ-libelle">Adresse du serveur</label>
					<input id="grist-url" v-model="url" type="text" inputmode="url" required :disabled="etat.urlFixe" placeholder="https://grist.exemple.fr" :class="inputClass" />
					<p v-if="etat.urlFixe" class="champ-aide">Fixée par le fichier <code>.env</code> du serveur.</p>
				</div>
				<div>
					<label for="grist-cle" class="champ-libelle">Clé d'API</label>
					<input id="grist-cle" v-model="cle" type="password" autocomplete="off" :required="!etat.cle" :disabled="etat.cleFixe" :placeholder="etat.cle ? '•••••••••••• (inchangée)' : ''" :class="inputClass" />
					<p class="champ-aide">
						<template v-if="etat.cleFixe">Fixée par le fichier <code>.env</code> du serveur.</template>
						<template v-else>Dans Grist : Paramètres du compte → Clé d'API. Elle ouvre tout ce que voit son compte : le mieux est un compte Grist réservé au site.</template>
					</p>
				</div>
				<div class="flex flex-wrap gap-2">
					<button type="submit" class="bouton bouton-primaire" :disabled="!!busy">
						<i class="fa-solid" :class="busy === 'serveur' ? 'fa-spinner fa-spin' : 'fa-floppy-disk'" aria-hidden="true"></i>Vérifier et enregistrer
					</button>
					<button v-if="etat.url && etat.cle" type="button" class="bouton bouton-neutre" :disabled="!!busy" @click="recevoir(etat)">Annuler</button>
				</div>
			</form>
		</section>

		<template v-if="etat.url && etat.cle">
			<section v-for="d in etat.documents" :key="d.id" class="mt-4 rounded-xl border border-gray-200 p-4 text-sm" :aria-labelledby="`grist-doc-${d.id}`">
				<h3 :id="`grist-doc-${d.id}`" class="font-heading font-semibold text-gray-900"><i class="fa-solid fa-table mr-1.5 text-gray-500" aria-hidden="true"></i>{{ d.label }}</h3>
				<p class="mt-1 font-light text-gray-600">{{ d.description }}</p>
				<p v-if="!d.actif" class="mt-1 text-xs text-gray-500">Aucun plugin qui s'en sert n'est actif pour l'instant.</p>

				<template v-if="d.rattache">
					<div v-if="saisies[d.id].nouveau" class="mt-3 alerte-succes" role="status">
						<p class="font-semibold">Document créé dans Grist.</p>
						<p class="mt-1">{{ d.suite }}</p>
					</div>
					<div class="mt-3 flex flex-wrap items-center gap-2">
						<a :href="d.lien" target="_blank" rel="noopener" class="bouton bouton-primaire"><i class="fa-solid fa-arrow-up-right-from-square" aria-hidden="true"></i>Ouvrir dans Grist</a>
						<button type="button" class="bouton bouton-contour" :disabled="!!busy" @click="verifier(d.id)">
							<i class="fa-solid" :class="busy === `verifier-${d.id}` ? 'fa-spinner fa-spin' : 'fa-list-check'" aria-hidden="true"></i>Vérifier le document
						</button>
						<button v-if="!d.fixe" type="button" class="bouton ml-auto" :class="saisies[d.id].detacher ? 'bouton-danger' : 'bouton-danger-contour'" :disabled="!!busy" @click="detacher(d.id)">
							{{ saisies[d.id].detacher ? 'Confirmer' : 'Détacher' }}
						</button>
					</div>
					<p v-if="saisies[d.id].detacher" class="mt-2 text-xs text-gray-600">Le site n'utilisera plus ce document. Rien n'est supprimé dans Grist.</p>
					<p v-if="d.fixe" class="mt-2 text-xs text-gray-500">Document choisi dans le fichier <code>.env</code> du serveur.</p>

					<div v-if="saisies[d.id].verification" class="mt-3" role="status">
						<p v-if="!manque(saisies[d.id].verification!)" class="alerte-succes">Toutes les tables et colonnes attendues sont là.</p>
						<div v-else class="alerte-attention">
							<p v-if="saisies[d.id].verification!.tables.length"><strong>Tables absentes :</strong> {{ saisies[d.id].verification!.tables.join(', ') }}</p>
							<p v-if="saisies[d.id].verification!.colonnes.length"><strong>Colonnes absentes :</strong> {{ saisies[d.id].verification!.colonnes.join(', ') }}</p>
							<button type="button" class="bouton bouton-primaire mt-3" :disabled="!!busy" @click="completer(d.id)">
								<i class="fa-solid" :class="busy === `completer-${d.id}` ? 'fa-spinner fa-spin' : 'fa-plus'" aria-hidden="true"></i>Ajouter ce qui manque
							</button>
							<p class="mt-2 text-xs">Rien d'autre n'est modifié ni supprimé dans le document.</p>
						</div>
						<div v-if="saisies[d.id].verification!.types.length" class="mt-2 alerte-attention">
							<p class="font-semibold">Colonnes d'un autre type que prévu, à corriger dans Grist :</p>
							<ul class="mt-1 list-disc pl-5">
								<li v-for="t in saisies[d.id].verification!.types" :key="t.colonne">{{ t.colonne }} : {{ t.trouve }} (attendu : {{ t.attendu }})</li>
							</ul>
						</div>
					</div>
				</template>

				<template v-else>
					<div v-if="!saisies[d.id].mode" class="mt-3 flex flex-wrap gap-2">
						<button type="button" class="bouton bouton-primaire" :disabled="!!busy" @click="ouvrir(d.id, 'creer')">
							<i class="fa-solid" :class="busy === `ouvrir-${d.id}` ? 'fa-spinner fa-spin' : 'fa-plus'" aria-hidden="true"></i>Créer le document
						</button>
						<button type="button" class="bouton bouton-contour" :disabled="!!busy" @click="ouvrir(d.id, 'rattacher')">Utiliser un document existant</button>
					</div>
					<form v-else-if="saisies[d.id].mode === 'creer'" class="mt-3 space-y-4" @submit.prevent="creer(d.id)">
						<div>
							<label :for="`grist-nom-${d.id}`" class="champ-libelle">Nom du document</label>
							<input :id="`grist-nom-${d.id}`" v-model="saisies[d.id].nom" type="text" required maxlength="100" :class="inputClass" />
						</div>
						<div>
							<label :for="`grist-espace-${d.id}`" class="champ-libelle">Espace de travail</label>
							<select :id="`grist-espace-${d.id}`" v-model="saisies[d.id].espace" required :class="inputClass">
								<option v-for="e in saisies[d.id].espaces" :key="e.id" :value="e.id">{{ e.label }}</option>
							</select>
							<p class="champ-aide">Toute personne qui a accès à cet espace verra les données du document.</p>
						</div>
						<div class="flex flex-wrap gap-2">
							<button type="submit" class="bouton bouton-primaire" :disabled="!!busy">
								<i class="fa-solid" :class="busy === `creer-${d.id}` ? 'fa-spinner fa-spin' : 'fa-plus'" aria-hidden="true"></i>{{ busy === `creer-${d.id}` ? 'Création…' : 'Créer' }}
							</button>
							<button type="button" class="bouton bouton-neutre" :disabled="!!busy" @click="saisies[d.id].mode = ''">Annuler</button>
						</div>
					</form>
					<form v-else class="mt-3 space-y-4" @submit.prevent="rattacher(d.id)">
						<div>
							<label :for="`grist-adresse-${d.id}`" class="champ-libelle">Adresse du document</label>
							<input :id="`grist-adresse-${d.id}`" v-model="saisies[d.id].adresse" type="text" required placeholder="https://grist.exemple.fr/o/docs/…" :class="inputClass" />
							<p class="champ-aide">Ouvrez le document dans Grist et copiez l'adresse de la page.</p>
						</div>
						<div class="flex flex-wrap gap-2">
							<button type="submit" class="bouton bouton-primaire" :disabled="!!busy">
								<i class="fa-solid" :class="busy === `rattacher-${d.id}` ? 'fa-spinner fa-spin' : 'fa-link'" aria-hidden="true"></i>Utiliser ce document
							</button>
							<button type="button" class="bouton bouton-neutre" :disabled="!!busy" @click="saisies[d.id].mode = ''">Annuler</button>
						</div>
					</form>
				</template>
			</section>
		</template>
	</template>
</template>
