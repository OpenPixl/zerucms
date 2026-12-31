<script setup lang="ts">
/**
 * Fiches d'une catégorie dans la liste du module « Activités » / « Services »
 * (`ActivitiesModule.vue`) : ordre par glisser-déposer ou flèches, voir,
 * modifier, supprimer.
 */
import { VueDraggable } from 'vue-draggable-plus';
import ConfirmIconButton from '../../ConfirmIconButton.vue';
import type { ActivityItem } from '../../client';
import { iconButtonClass, sortableProps } from '../../context';
import { isPendingHref } from '../../lot';
import DragHandle from '../pages/DragHandle.vue';
import OrderArrows from '../pages/OrderArrows.vue';
import { outilActif } from '../../../../plugins';
import { SERVICES } from '../../../../lib/offre';
import { tarifTexte } from '../../../../lib/tarif';

const props = defineProps<{
	items: ActivityItem[];
	/** Adresse de la catégorie, vide = sans catégorie (services). */
	category: string;
	locked: boolean;
	publishLocked: boolean;
	/** Faux : page « Services » désactivée, les fiches ne sont pas sur le site. */
	pageActive: boolean;
	/** Fiche dont la suppression attend confirmation. */
	confirming: string | null;
}>();
const emit = defineEmits<{
	reorder: [items: ActivityItem[]];
	move: [index: number, delta: -1 | 1];
	open: [item: ActivityItem];
	ask: [slug: string | null];
	remove: [item: ActivityItem, deferred: boolean];
}>();

/** Pastille « sans inscription » : seulement si l'inscription en ligne existe (outil « inscription » du plugin activités). */
const inscriptionActive = !SERVICES && outilActif('activites', 'inscription');
const tarifDe = (a: ActivityItem) => tarifTexte({ tarif: a.tarif, prix: typeof a.prix === 'number' ? a.prix : null, unite: a.unite });

const badge = 'rounded-full px-2 py-0.5 text-xs';
const greyBadge = `${badge} bg-gray-100 ring-1 ring-inset ring-gray-200 text-gray-600`;
</script>

<template>
	<VueDraggable
		v-bind="sortableProps"
		tag="ul"
		:model-value="props.items"
		class="divide-y divide-gray-100"
		@update:model-value="(list: ActivityItem[]) => emit('reorder', list)"
	>
		<li
			v-for="(a, i) in props.items"
			:key="a.slug"
			class="flex items-center gap-2 py-2.5 pr-4 pl-2 text-sm transition-colors hover:bg-gray-100"
		>
			<DragHandle :disabled="props.publishLocked" />
			<img v-if="a.thumbnail" :src="a.thumbnail" alt="" class="h-8 w-12 shrink-0 rounded object-cover" />
			<span v-else class="flex h-8 w-12 shrink-0 items-center justify-center rounded bg-gray-100 text-gray-300" aria-hidden="true">
				<i class="fa-solid fa-image text-xs"></i>
			</span>
			<!-- Titre (ouvre la modification) sur une seule ligne, « … » si trop long. -->
			<button
				type="button"
				:class="['min-w-0 truncate text-left font-medium text-gray-900 hover:text-primary disabled:cursor-default disabled:hover:text-gray-900', { 'opacity-60': !a.isPublish }]"
				:disabled="props.locked"
				:title="`Modifier « ${a.title || a.slug} »`"
				@click="emit('open', a)"
			>
				{{ a.title || a.slug }}
			</button>
			<span v-if="!a.isPublish" :class="[badge, 'shrink-0 bg-amber-50 text-amber-800']">brouillon</span>
			<span v-if="isPendingHref(a.href)" :class="[badge, 'shrink-0 bg-amber-100 text-amber-800']" title="Modification enregistrée, pas encore publiée">À publier</span>
			<span v-if="SERVICES && tarifDe(a)" :class="[greyBadge, 'shrink-0 whitespace-nowrap']">{{ tarifDe(a) }}</span>
			<span v-if="!SERVICES && a.level" :class="[greyBadge, 'shrink-0 whitespace-nowrap']">{{ a.level }}</span>
			<span v-if="inscriptionActive && !a.inscription" :class="[greyBadge, 'shrink-0 whitespace-nowrap']" title="Bouton « S'inscrire » masqué">sans inscription</span>
			<span class="ml-auto flex shrink-0 items-center gap-1">
				<OrderArrows
					:label="a.title"
					:first="i === 0"
					:last="i === props.items.length - 1"
					:disabled="props.publishLocked"
					@up="emit('move', i, -1)"
					@down="emit('move', i, 1)"
				/>
				<a
					v-if="a.isPublish && props.pageActive"
					:href="a.href"
					:class="[iconButtonClass, 'text-gray-400 hover:text-gray-700']"
					:aria-label="`Voir « ${a.title || a.slug} » sur le site`"
					title="Voir sur le site"
				>
					<i class="fa-solid fa-eye" aria-hidden="true"></i>
				</a>
				<span v-else class="w-7" aria-hidden="true" :title="a.isPublish ? 'Page « Services » désactivée' : 'Brouillon : pas encore sur le site'"></span>
				<button
					type="button"
					:class="[iconButtonClass, 'text-primary']"
					:disabled="props.locked"
					aria-label="Modifier"
					title="Modifier"
					@click="emit('open', a)"
				>
					<i class="fa-solid fa-pen" aria-hidden="true"></i>
				</button>
				<ConfirmIconButton
					label="Supprimer"
					:title="SERVICES ? 'Supprimer le service' : `Supprimer l'activité`"
					:confirming="props.confirming === a.slug"
					:disabled="props.locked"
					deferrable
					@ask="emit('ask', a.slug)"
					@confirm="emit('remove', a, $event)"
					@cancel="emit('ask', null)"
				/>
			</span>
		</li>
		<li v-if="!props.items.length" class="px-4 py-2.5 text-sm font-light text-gray-500">
			{{ SERVICES ? (props.category ? 'Aucun service : la catégorie n’apparaît pas sur le site.' : 'Aucun service pour l’instant.') : 'Aucune activité : la page de la catégorie affiche « bientôt ».' }}
		</li>
	</VueDraggable>
</template>
