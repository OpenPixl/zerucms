<script setup lang="ts">
/**
 * Module « Membres » (groupes `redacteur` / `admin`, plugin `membres`) :
 * fiches telles qu'elles sont dans les sources (`src/content/membres/`),
 * rangées par groupe (facultatifs, `_groupes.yaml`). Création, modification,
 * suppression (groupe vide seulement), ordre par glisser-déposer ou flèches,
 * enregistré en une publication. Même présentation que « Activités ».
 */
import { computed, inject, onBeforeUnmount, onMounted, ref } from 'vue';
import { VueDraggable } from 'vue-draggable-plus';
import ConfirmIconButton from '../../../components/admin/ConfirmIconButton.vue';
import PublishButtons from '../../../components/admin/PublishButtons.vue';
import PublishStatus from '../../../components/admin/PublishStatus.vue';
import { ApiError, type SaveResult } from '../../../components/admin/client';
import { takePendingImport } from '../../../components/admin/content-import';
import { ADMIN_CONTEXT, iconButtonClass, inputClass, rememberOpenModule, sortableProps, takeModuleToReopen } from '../../../components/admin/context';
import type { Depot } from '../../../components/admin/depot';
import FormHeader from '../../../components/admin/FormHeader.vue';
import { isDeferredSubmit } from '../../../components/admin/lot';
import DragHandle from '../../../components/admin/modules/pages/DragHandle.vue';
import OrderArrows from '../../../components/admin/modules/pages/OrderArrows.vue';
import { usePublication } from '../../../components/admin/usePublication';
import { GROUPE_LABEL_MAX, type Groupe } from '../lib/groupes';
import { SANS_GROUPE } from '../lib/types';
import { membresApi, type MembreFiche, type MembreLigne } from './client';
import ListeMembres from './ListeMembres.vue';
import MembreForm from './MembreForm.vue';

const { sessionExpired, onCloseRequest } = inject(ADMIN_CONTEXT)!;

type View =
	| { name: 'list' }
	| { name: 'form'; source: MembreFiche | null; groupe: string; file?: Depot }
	| { name: 'groupe'; source: Groupe | null };

const view = ref<View>({ name: 'list' });
const membres = ref<MembreLigne[]>([]);
const groupes = ref<Groupe[]>([]);
const availability = ref<{ ok: boolean; reason?: string }>({ ok: true });
const loading = ref(true);
const busy = ref(false);
const error = ref('');
/** Élément dont la suppression attend confirmation (adresse d'un membre, `groupe:<slug>`). */
const confirming = ref<string | null>(null);
const groupeLabel = ref('');

function fail(e: unknown) {
	takeModuleToReopen(); // l'enregistrement a échoué : pas de réouverture au prochain chargement
	if (e instanceof ApiError && e.status === 401) return sessionExpired();
	error.value = (e as Error).message;
}

async function load() {
	loading.value = true;
	try {
		const res = await membresApi.list();
		membres.value = res.membres;
		groupes.value = res.groupes;
		cancelOrder();
		availability.value = res.availability;
		receive(res.status);
	} catch (e) {
		fail(e);
	} finally {
		loading.value = false;
	}
}

const { status, following, receive, afterSave, publishLot, savedLabel, dismiss: dismissStatus, reloadIn, cancelReload } = usePublication({
	module: 'membres',
	onSettled: () => load(),
	onError: fail,
});
/** Publication impossible ou en cours. */
const publishLocked = computed(() => !availability.value.ok || following.value || busy.value);

// --- Ordre (brouillon, enregistré à part) ---

/** Adresses des membres par groupe (`SANS_GROUPE` : hors groupe). */
const orderDraft = ref<Record<string, string[]>>({});
const groupeDraft = ref<string[] | null>(null);
const orderPending = computed(() => Object.keys(orderDraft.value).length > 0 || groupeDraft.value !== null);
const locked = computed(() => publishLocked.value || orderPending.value);
function cancelOrder() {
	orderDraft.value = {};
	groupeDraft.value = null;
}

const shownGroupes = computed(() => {
	const draft = groupeDraft.value;
	return draft ? [...groupes.value].sort((a, b) => draft.indexOf(a.slug) - draft.indexOf(b.slug)) : groupes.value;
});
function moveGroupe(index: number, delta: -1 | 1) {
	const next = shownGroupes.value.map((g) => g.slug);
	[next[index], next[index + delta]] = [next[index + delta], next[index]];
	groupeDraft.value = next;
}

/** Membres d'un groupe dans l'ordre affiché ; un groupe inconnu compte comme « sans groupe ». */
function inGroupe(slug: string): MembreLigne[] {
	const list = membres.value.filter((m) => (groupes.value.some((g) => g.slug === m.groupe) ? m.groupe : SANS_GROUPE) === slug);
	const draft = orderDraft.value[slug];
	return draft ? [...list].sort((a, b) => draft.indexOf(a.slug) - draft.indexOf(b.slug)) : list;
}
function reorder(groupe: string, slugs: string[]) {
	orderDraft.value = { ...orderDraft.value, [groupe]: slugs };
}

// --- Actions ---

/** Enregistrement suivi ; vrai s'il a réussi. */
async function run(label: string, action: () => Promise<SaveResult>): Promise<boolean> {
	error.value = '';
	busy.value = true;
	try {
		rememberOpenModule('membres');
		const result = await action();
		confirming.value = null;
		afterSave(label, result);
		return true;
	} catch (e) {
		fail(e);
		return false;
	} finally {
		busy.value = false;
	}
}

async function saveOrder(event: Event) {
	const options = { deferred: isDeferredSubmit(event) };
	if (await run('Nouvel ordre des membres', () => membresApi.saveOrder(orderDraft.value, groupeDraft.value, options))) cancelOrder();
}
const remove = (m: MembreLigne, deferred: boolean) => run(`Suppression : ${m.nom}`, () => membresApi.remove(m.slug, { deferred }));
const removeGroupe = (g: Groupe, deferred: boolean) => run(`Suppression du groupe : ${g.label}`, () => membresApi.removeGroupe(g.slug, { deferred }));

async function saveGroupe(event: Event) {
	if (view.value.name !== 'groupe') return;
	const slug = view.value.source?.slug ?? null;
	const label = groupeLabel.value.trim();
	const options = { deferred: isDeferredSubmit(event) };
	if (await run(`Groupe : ${label}`, () => membresApi.saveGroupe(slug, label, options))) go({ name: 'list' });
}

function go(next: View) {
	error.value = '';
	confirming.value = null;
	view.value = next;
}
function openGroupe(source: Groupe | null) {
	groupeLabel.value = source?.label ?? '';
	go({ name: 'groupe', source });
}
async function openMembre(m: MembreLigne) {
	busy.value = true;
	try {
		go({ name: 'form', source: await membresApi.get(m.slug), groupe: m.groupe });
	} catch (e) {
		fail(e);
	} finally {
		busy.value = false;
	}
}
function onPublished(label: string, result: SaveResult) {
	go({ name: 'list' });
	afterSave(label, result);
}

// ✕ / Échap depuis un formulaire : retour à la liste plutôt que fermeture du panneau.
const stopCloseRequest = onCloseRequest(() => {
	if (view.value.name === 'list') return false;
	go({ name: 'list' });
	return true;
});
onBeforeUnmount(stopCloseRequest);

onMounted(async () => {
	// Fichier déposé dans « Ajouter un contenu » : création pré-remplie, une fois les groupes connus.
	const pending = takePendingImport('membre');
	await load();
	if (pending) go({ name: 'form', source: null, groupe: '', file: pending });
});
</script>

<template>
	<PublishStatus
		:status="status"
		:following="following"
		:reload-in="reloadIn"
		:saved-label="savedLabel"
		:locked="locked"
		@dismiss="dismissStatus"
		@cancel-reload="cancelReload"
		@publish-lot="publishLot"
	/>
	<p v-if="!availability.ok" class="mb-4 text-sm text-gray-500"><i class="fa-solid fa-lock mr-1" aria-hidden="true"></i>{{ availability.reason }}</p>
	<p v-if="error" class="mb-4 alerte-erreur" role="alert">{{ error }}</p>

	<!-- Liste -->
	<template v-if="view.name === 'list'">
		<div class="mb-5 flex flex-wrap gap-3">
			<button type="button" class="bouton bouton-primaire" :disabled="locked" @click="go({ name: 'form', source: null, groupe: '' })">
				<i class="fa-solid fa-plus mr-1.5" aria-hidden="true"></i>Nouveau membre
			</button>
			<button type="button" class="bouton bouton-contour" :disabled="locked" @click="openGroupe(null)">
				<i class="fa-solid fa-folder-plus mr-1.5" aria-hidden="true"></i>Nouveau groupe
			</button>
		</div>

		<p v-if="loading" class="text-sm font-light text-gray-500">Chargement…</p>
		<div v-else class="space-y-6">
			<form
				v-if="orderPending"
				class="sticky top-0 z-20 flex flex-wrap items-center gap-3 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-900 shadow-sm ring-1 ring-amber-200"
				role="status"
				@submit.prevent="saveOrder"
			>
				<i class="fa-solid fa-arrows-up-down" aria-hidden="true"></i>
				<span class="min-w-0 flex-1">Nouvel ordre, pas encore enregistré.</span>
				<PublishButtons compact :disabled="publishLocked" />
				<button type="button" class="text-xs font-medium text-gray-700 hover:underline" @click="cancelOrder">Annuler</button>
			</form>

			<p v-if="!membres.length && !groupes.length" class="text-sm font-light text-gray-500">
				Aucun membre pour l'instant. Les groupes sont facultatifs : sans eux, toutes les cartes s'affichent en une seule grille.
			</p>

			<VueDraggable
				v-if="groupes.length"
				v-bind="sortableProps"
				:model-value="shownGroupes"
				class="space-y-6"
				@update:model-value="(list: Groupe[]) => (groupeDraft = list.map((g) => g.slug))"
			>
				<section v-for="(g, gi) in shownGroupes" :key="g.slug" class="overflow-hidden rounded-xl border border-gray-200">
					<header class="flex flex-wrap items-center gap-2 border-b border-gray-100 bg-gray-100 py-2.5 pr-4 pl-2">
						<DragHandle :disabled="publishLocked" />
						<h3 class="font-heading font-semibold text-gray-900">{{ g.label }}</h3>
						<span class="ml-auto flex items-center gap-1">
							<OrderArrows
								:label="g.label"
								:first="gi === 0"
								:last="gi === shownGroupes.length - 1"
								:disabled="publishLocked"
								@up="moveGroupe(gi, -1)"
								@down="moveGroupe(gi, 1)"
							/>
							<button type="button" :class="[iconButtonClass, 'text-primary']" :disabled="locked" :aria-label="`Renommer le groupe « ${g.label} »`" title="Renommer le groupe" @click="openGroupe(g)">
								<i class="fa-solid fa-pen" aria-hidden="true"></i>
							</button>
							<ConfirmIconButton
								v-if="!inGroupe(g.slug).length"
								label="Supprimer"
								title="Supprimer le groupe (vide)"
								:confirming="confirming === `groupe:${g.slug}`"
								:disabled="locked"
								deferrable
								@ask="confirming = `groupe:${g.slug}`"
								@confirm="removeGroupe(g, $event)"
								@cancel="confirming = null"
							/>
							<button
								type="button"
								:class="[iconButtonClass, 'text-primary']"
								:disabled="locked"
								:aria-label="`Nouveau membre dans « ${g.label} »`"
								title="Nouveau membre dans ce groupe"
								@click="go({ name: 'form', source: null, groupe: g.slug })"
							>
								<i class="fa-solid fa-plus" aria-hidden="true"></i>
							</button>
						</span>
					</header>
					<ListeMembres
						v-if="inGroupe(g.slug).length"
						v-model:confirming="confirming"
						:membres="inGroupe(g.slug)"
						:publish-locked="publishLocked"
						:locked="locked"
						@order="reorder(g.slug, $event)"
						@edit="openMembre"
						@remove="remove"
					/>
					<p v-else class="px-4 py-2.5 text-sm font-light text-gray-500">Aucun membre : ce groupe n'apparaît pas sur le site.</p>
				</section>
			</VueDraggable>

			<section v-if="inGroupe(SANS_GROUPE).length" class="overflow-hidden rounded-xl border border-gray-200">
				<header v-if="groupes.length" class="border-b border-gray-100 bg-gray-100 px-4 py-2.5">
					<h3 class="font-heading font-semibold text-gray-900">Sans groupe <span class="text-xs font-normal text-gray-500">affichés en dernier</span></h3>
				</header>
				<ListeMembres
					v-model:confirming="confirming"
					:membres="inGroupe(SANS_GROUPE)"
					:publish-locked="publishLocked"
					:locked="locked"
					@order="reorder(SANS_GROUPE, $event)"
					@edit="openMembre"
					@remove="remove"
				/>
			</section>
		</div>
	</template>

	<!-- Groupe : création / renommage -->
	<template v-else-if="view.name === 'groupe'">
		<FormHeader back="Tous les membres" :title="groupeLabel.trim() || view.source?.label || 'Nouveau groupe'" :editing="Boolean(view.source)" @back="go({ name: 'list' })" />
		<form class="space-y-5" @submit.prevent="saveGroupe">
			<div>
				<label for="mbr-groupe-label" class="champ-libelle">Nom du groupe</label>
				<input id="mbr-groupe-label" v-model="groupeLabel" type="text" required :maxlength="GROUPE_LABEL_MAX" placeholder="Ex. Conseils & Services" :class="inputClass" />
				<p class="champ-aide">Affiché en tête de ses cartes. L'intitulé commun au-dessus (« La sphère »…) se règle dans « Pages », page « Membres ».</p>
			</div>
			<div class="flex flex-wrap items-center gap-3 border-t border-gray-100 pt-4">
				<PublishButtons :label="view.source ? 'Enregistrer et publier' : 'Créer et publier'" :busy="busy" :disabled="locked" />
				<button type="button" class="text-sm text-gray-600 hover:underline" @click="go({ name: 'list' })">Annuler</button>
			</div>
		</form>
	</template>

	<!-- Membre : création / modification -->
	<MembreForm
		v-else
		:groupes="groupes"
		:source="view.source"
		:groupe="view.groupe"
		:adherents-presents="membres.flatMap((m) => m.adherent ?? [])"
		:initial-file="view.file"
		:disabled="locked"
		@published="onPublished"
		@cancel="go({ name: 'list' })"
	/>
</template>
