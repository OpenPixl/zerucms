<script setup lang="ts">
/**
 * Module « Activités » (groupes `redacteur` / `admin`) : fiches d'activité
 * telles qu'elles sont dans les sources (`src/content/activites/`), rangées
 * par catégorie (`src/content/activites/_categories.yaml`, cf.
 * `src/lib/categories.ts`). Fiches et catégories : création, modification,
 * suppression (catégorie vide seulement) ; ordre des catégories et des fiches
 * dans chaque catégorie par glisser-déposer ou flèches ↑/↓, enregistré en une seule publication. Même présentation que le module « Pages » ; chaque
 * modification reconstruit le site (suivi par `usePublication`).
 * Entreprise : module « Services » (`src/lib/offre.ts`), catégories
 * facultatives ; les fiches sans catégorie forment un groupe à part.
 */
import { computed, inject, onBeforeUnmount, onMounted, ref } from 'vue';
import { VueDraggable } from 'vue-draggable-plus';
import ConfirmIconButton from '../ConfirmIconButton.vue';
import PublishButtons from '../PublishButtons.vue';
import PublishStatus from '../PublishStatus.vue';
import {
	activitiesApi,
	activityCategoriesApi,
	ApiError,
	type ActivityCategory,
	type ActivityItem,
	type ActivitySourceView,
	type SaveResult,
} from '../client';
import { ADMIN_CONTEXT, iconButtonClass, rememberOpenModule, sortableProps, takeModuleToReopen } from '../context';
import { isDeferredSubmit } from '../lot';
import { usePublication } from '../usePublication';
import { takePendingImport } from '../content-import';
import type { Depot } from '../depot';
import ActivityForm from './activites/ActivityForm.vue';
import ActivityRows from './activites/ActivityRows.vue';
import CategoryForm from './activites/CategoryForm.vue';
import DragHandle from './pages/DragHandle.vue';
import OrderArrows from './pages/OrderArrows.vue';
import { categorieHref, OFFRE, SERVICES } from '../../../lib/offre';

const { sessionExpired, onCloseRequest } = inject(ADMIN_CONTEXT)!;

type View =
	| { name: 'list' }
	| { name: 'form'; source: ActivitySourceView | null; category: string; file?: Depot }
	| { name: 'category'; source: ActivityCategory | null };

const view = ref<View>({ name: 'list' });
const activities = ref<ActivityItem[]>([]);
const categories = ref<ActivityCategory[]>([]);
/** Faux : page « Services » désactivée, les fiches ne sont pas sur le site. */
const pageActive = ref(true);
const availability = ref<{ ok: boolean; reason?: string }>({ ok: true });
const loading = ref(true);
const busy = ref(false);
const error = ref('');
/** Élément dont la suppression attend confirmation (`<slug>` d'une fiche, `cat:<slug>` d'une catégorie). */
const confirming = ref<string | null>(null);

function fail(e: unknown) {
	takeModuleToReopen(); // l'enregistrement a échoué : pas de réouverture au prochain chargement
	if (e instanceof ApiError && e.status === 401) return sessionExpired();
	error.value = (e as Error).message;
}

async function load() {
	loading.value = true;
	try {
		const res = await activitiesApi.list();
		activities.value = res.activities;
		categories.value = res.categories;
		pageActive.value = res.pageActive;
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
	module: 'activites',
	onSettled: () => load(),
	onError: fail,
});
/** Publication impossible ou en cours. */
const publishLocked = computed(() => !availability.value.ok || following.value || busy.value);

/**
 * Ordre changé par glisser-déposer ou flèches ↑/↓, pas encore enregistré : slugs par
 * catégorie. Tant qu'il est en attente, les autres actions sont bloquées.
 */
const orderDraft = ref<Record<string, string[]>>({});
/** Nouvel ordre des catégories (slugs), pas encore enregistré. */
const categoryDraft = ref<string[] | null>(null);
const orderPending = computed(() => Object.keys(orderDraft.value).length > 0 || categoryDraft.value !== null);
function cancelOrder() {
	orderDraft.value = {};
	categoryDraft.value = null;
}

/** Catégories dans l'ordre affiché (brouillon d'ordre compris). */
const shownCategories = computed(() => {
	const draft = categoryDraft.value;
	return draft ? [...categories.value].sort((a, b) => draft.indexOf(a.slug) - draft.indexOf(b.slug)) : categories.value;
});

function moveCategory(index: number, delta: -1 | 1) {
	const next = shownCategories.value.map((c) => c.slug);
	[next[index], next[index + delta]] = [next[index + delta], next[index]];
	categoryDraft.value = next;
}
/** Catégories glissées-déposées : nouvelle liste complète. */
function reorderCategories(list: ActivityCategory[]) {
	categoryDraft.value = list.map((c) => c.slug);
}
const locked = computed(() => publishLocked.value || orderPending.value);

/**
 * Groupes affichés : les catégories, puis (services) les fiches sans
 * catégorie (`slug` vide) s'il y en a ou s'il n'y a aucune catégorie.
 */
const groupeSansCategorie = computed(() => SERVICES && (!categories.value.length || activities.value.some((a) => !a.category)));

/** Fiches d'une catégorie, dans l'ordre affiché (brouillon d'ordre compris). */
function inCategory(slug: string): ActivityItem[] {
	const list = activities.value.filter((a) => a.category === slug);
	const draft = orderDraft.value[slug];
	return draft ? [...list].sort((a, b) => draft.indexOf(a.slug) - draft.indexOf(b.slug)) : list;
}

/** Fiches dont la catégorie n'existe plus (`categories.ts` modifié) : le build échouerait, à corriger. */
const orphans = computed(() => activities.value.filter((a) => !(SERVICES && !a.category) && !categories.value.some((c) => c.slug === a.category)));

function move(category: string, index: number, delta: -1 | 1) {
	const next = inCategory(category).map((a) => a.slug);
	[next[index], next[index + delta]] = [next[index + delta], next[index]];
	orderDraft.value = { ...orderDraft.value, [category]: next };
}
/** Fiches glissées-déposées dans une catégorie : nouvelle liste complète. */
function reorder(category: string, list: ActivityItem[]) {
	orderDraft.value = { ...orderDraft.value, [category]: list.map((a) => a.slug) };
}

async function saveOrder(event: Event) {
	error.value = '';
	busy.value = true;
	try {
		rememberOpenModule('activites');
		const result = await activitiesApi.saveOrder(orderDraft.value, categoryDraft.value, { deferred: isDeferredSubmit(event) });
		afterSave(categoryDraft.value ? `Nouvel ordre des catégories et des ${OFFRE.pluriel}` : `Nouvel ordre des ${OFFRE.pluriel}`, result);
		cancelOrder();
	} catch (e) {
		fail(e);
	} finally {
		busy.value = false;
	}
}

function go(next: View) {
	error.value = '';
	confirming.value = null;
	view.value = next;
}

async function openForm(item: ActivityItem | null, category = '') {
	if (!item) return go({ name: 'form', source: null, category });
	busy.value = true;
	try {
		go({ name: 'form', source: await activitiesApi.get(item.slug), category: item.category });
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

async function remove(item: ActivityItem, deferred: boolean) {
	error.value = '';
	busy.value = true;
	try {
		rememberOpenModule('activites');
		const result = await activitiesApi.remove(item.slug, { deferred });
		confirming.value = null;
		afterSave(`Suppression : ${item.title}`, result);
	} catch (e) {
		fail(e);
	} finally {
		busy.value = false;
	}
}

async function removeCategory(category: ActivityCategory, deferred: boolean) {
	error.value = '';
	busy.value = true;
	try {
		rememberOpenModule('activites');
		const result = await activityCategoriesApi.remove(category.slug, { deferred });
		confirming.value = null;
		afterSave(`Suppression de la catégorie : ${category.label}`, result);
	} catch (e) {
		fail(e);
	} finally {
		busy.value = false;
	}
}

// ✕ / Échap depuis le formulaire : retour à la liste plutôt que fermeture du panneau.
const stopCloseRequest = onCloseRequest(() => {
	if (view.value.name === 'list') return false;
	go({ name: 'list' });
	return true;
});
onBeforeUnmount(stopCloseRequest);

onMounted(async () => {
	// Fichier déposé dans « Ajouter un contenu » (menu Contenus) : création pré-remplie, une fois les catégories connues.
	const pending = takePendingImport('activite');
	await load();
	if (pending) go({ name: 'form', source: null, category: '', file: pending });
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
			<button
				type="button"
				class="bouton bouton-primaire"
				:disabled="locked"
				@click="openForm(null)"
			>
				<i class="fa-solid fa-plus mr-1.5" aria-hidden="true"></i>{{ SERVICES ? 'Nouveau service' : 'Nouvelle activité' }}
			</button>
			<button
				type="button"
				class="bouton bouton-contour"
				:disabled="locked"
				@click="go({ name: 'category', source: null })"
			>
				<i class="fa-solid fa-folder-plus mr-1.5" aria-hidden="true"></i>Nouvelle catégorie
			</button>
		</div>

		<p v-if="loading" class="text-sm font-light text-gray-500">Chargement…</p>
		<div v-else class="space-y-6">
			<!-- Ordre changé (glisser-déposer, flèches) : enregistré en une seule publication -->
			<form
				v-if="orderPending"
				class="sticky top-0 z-20 flex flex-wrap items-center gap-3 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-900 shadow-sm ring-1 ring-amber-200"
				role="status"
				@submit.prevent="saveOrder"
			>
				<i class="fa-solid fa-arrows-up-down" aria-hidden="true"></i>
				<span class="min-w-0 flex-1">Nouvel ordre {{ categoryDraft ? `des catégories et des ${OFFRE.pluriel}` : `des ${OFFRE.pluriel}` }}, pas encore enregistré.</span>
				<PublishButtons compact :disabled="publishLocked" />
				<button type="button" class="text-xs font-medium text-gray-700 hover:underline" @click="cancelOrder">Annuler</button>
			</form>

			<p v-if="!pageActive" class="alerte-attention">
				La page « Services » est désactivée : ces fiches ne sont pas sur le site. Activez-la dans le module « Pages ».
			</p>

			<p v-if="orphans.length" class="alerte-erreur" role="alert">
				Catégorie inconnue pour : {{ orphans.map((a) => a.title || a.slug).join(', ') }}. Ouvrez la fiche et choisissez une
				catégorie, sinon les prochaines publications échoueront.
			</p>

			<!-- Une section par catégorie, dans l'ordre du site ; déplaçable par la poignée de son en-tête -->
			<VueDraggable
				v-bind="sortableProps"
				:model-value="shownCategories"
				class="space-y-6"
				@update:model-value="reorderCategories"
			>
				<section v-for="(cat, ci) in shownCategories" :key="cat.slug" class="overflow-hidden rounded-xl border border-gray-200">
					<header class="flex flex-wrap items-center gap-2 rounded-t-xl border-b border-gray-100 bg-gray-100 py-2.5 pr-4 pl-2">
						<DragHandle :disabled="publishLocked" />
						<i :class="['fa-solid', cat.icon, 'text-gray-400']" aria-hidden="true"></i>
						<button
							type="button"
							class="text-left font-heading font-semibold text-gray-900 hover:text-primary disabled:cursor-default disabled:hover:text-gray-900"
							:disabled="locked"
							:title="`Modifier la catégorie « ${cat.label} »`"
							@click="go({ name: 'category', source: cat })"
						>
							{{ cat.label }}
						</button>
						<span class="text-xs text-gray-500">dans l'ordre d'affichage</span>
						<span class="ml-auto flex items-center gap-1">
							<OrderArrows
								:label="cat.label"
								:first="ci === 0"
								:last="ci === shownCategories.length - 1"
								:disabled="publishLocked"
								@up="moveCategory(ci, -1)"
								@down="moveCategory(ci, 1)"
							/>
							<a
								:href="categorieHref(cat.slug)"
								:class="[iconButtonClass, 'text-gray-400 hover:text-gray-700']"
								:aria-label="`Voir « ${cat.label} » sur le site`"
								title="Voir sur le site"
							>
								<i class="fa-solid fa-eye" aria-hidden="true"></i>
							</a>
							<button
								type="button"
								:class="[iconButtonClass, 'text-primary']"
								:disabled="locked"
								:aria-label="`Modifier la catégorie « ${cat.label} »`"
								title="Modifier la catégorie"
								@click="go({ name: 'category', source: cat })"
							>
								<i class="fa-solid fa-pen" aria-hidden="true"></i>
							</button>
							<ConfirmIconButton
								v-if="!inCategory(cat.slug).length && (SERVICES || categories.length > 1)"
								label="Supprimer"
								title="Supprimer la catégorie (vide)"
								:confirming="confirming === `cat:${cat.slug}`"
								:disabled="locked"
								deferrable
								@ask="confirming = `cat:${cat.slug}`"
								@confirm="removeCategory(cat, $event)"
								@cancel="confirming = null"
							/>
							<span v-else class="w-7" aria-hidden="true"></span>
							<button
								type="button"
								:class="[iconButtonClass, 'text-primary']"
								:disabled="locked"
								:aria-label="`${SERVICES ? 'Nouveau service' : 'Nouvelle activité'} dans « ${cat.label} »`"
								:title="`${SERVICES ? 'Nouveau service' : 'Nouvelle activité'} dans cette catégorie`"
								@click="openForm(null, cat.slug)"
							>
								<i class="fa-solid fa-plus" aria-hidden="true"></i>
							</button>
						</span>
					</header>
					<ActivityRows
						:items="inCategory(cat.slug)"
						:category="cat.slug"
						:locked="locked"
						:publish-locked="publishLocked"
						:page-active="pageActive"
						:confirming="confirming"
						@reorder="reorder(cat.slug, $event)"
						@move="(i, delta) => move(cat.slug, i, delta)"
						@open="openForm"
						@ask="confirming = $event"
						@remove="remove"
					/>
				</section>
			</VueDraggable>

			<!-- Services sans catégorie : en dernier sur le site, hors du glisser-déposer des catégories -->
			<section v-if="groupeSansCategorie" class="overflow-hidden rounded-xl border border-gray-200">
				<header v-if="categories.length" class="flex items-center gap-2 rounded-t-xl border-b border-gray-100 bg-gray-100 px-4 py-2.5">
					<i class="fa-solid fa-briefcase text-gray-400" aria-hidden="true"></i>
					<span class="font-heading font-semibold text-gray-900">Sans catégorie</span>
					<span class="text-xs text-gray-500">sous « Autres services », en dernier</span>
				</header>
				<ActivityRows
					:items="inCategory('')"
					:category="''"
					:locked="locked"
					:publish-locked="publishLocked"
					:page-active="pageActive"
					:confirming="confirming"
					@reorder="reorder('', $event)"
					@move="(i, delta) => move('', i, delta)"
					@open="openForm"
					@ask="confirming = $event"
					@remove="remove"
				/>
			</section>
		</div>
	</template>

	<!-- Catégorie : création / modification -->
	<CategoryForm
		v-else-if="view.name === 'category'"
		:source="view.source"
		:disabled="locked"
		@published="onPublished"
		@cancel="go({ name: 'list' })"
	/>

	<!-- Fiche : création / modification -->
	<ActivityForm
		v-else-if="view.name === 'form'"
		:categories="categories"
		:source="view.source"
		:category="view.category"
		:initial-file="view.file"
		:disabled="locked"
		@published="onPublished"
		@cancel="go({ name: 'list' })"
	/>
</template>
