<script setup lang="ts">
/** Membres d'un groupe dans la liste du module « Membres » : ordre, aperçu, modification, suppression. */
import { VueDraggable } from 'vue-draggable-plus';
import ConfirmIconButton from '../../../components/admin/ConfirmIconButton.vue';
import { iconButtonClass, sortableProps } from '../../../components/admin/context';
import { isPendingHref } from '../../../components/admin/lot';
import DragHandle from '../../../components/admin/modules/pages/DragHandle.vue';
import OrderArrows from '../../../components/admin/modules/pages/OrderArrows.vue';
import type { MembreLigne } from './client';

const props = defineProps<{
	membres: MembreLigne[];
	/** Publication impossible ou en cours : ordre figé. */
	publishLocked: boolean;
	/** De même, ou nouvel ordre en attente : autres actions bloquées. */
	locked: boolean;
}>();
const emit = defineEmits<{ order: [slugs: string[]]; edit: [membre: MembreLigne]; remove: [membre: MembreLigne, deferred: boolean] }>();
/** Membre dont la suppression attend confirmation (partagé entre les listes). */
const confirming = defineModel<string | null>('confirming', { required: true });

function move(index: number, delta: -1 | 1) {
	const slugs = props.membres.map((m) => m.slug);
	[slugs[index], slugs[index + delta]] = [slugs[index + delta], slugs[index]];
	emit('order', slugs);
}
const badge = 'shrink-0 rounded-full px-2 py-0.5 text-xs text-amber-800';
</script>

<template>
	<VueDraggable
		v-bind="sortableProps"
		tag="ul"
		:model-value="props.membres"
		class="divide-y divide-gray-100"
		@update:model-value="(list: MembreLigne[]) => emit('order', list.map((m) => m.slug))"
	>
		<li v-for="(m, i) in props.membres" :key="m.slug" class="flex items-center gap-2 py-2.5 pr-4 pl-2 text-sm transition-colors hover:bg-gray-100">
			<DragHandle :disabled="props.publishLocked" />
			<img v-if="m.thumbnail" :src="m.thumbnail" alt="" class="h-8 w-12 shrink-0 rounded bg-gray-100 object-contain" />
			<span v-else class="flex h-8 w-12 shrink-0 items-center justify-center rounded bg-gray-100 text-gray-300" aria-hidden="true">
				<i class="fa-solid fa-image text-xs"></i>
			</span>
			<button
				type="button"
				:class="['min-w-0 truncate text-left font-medium text-gray-900 hover:text-primary disabled:cursor-default disabled:hover:text-gray-900', { 'opacity-60': !m.isPublish }]"
				:disabled="props.locked"
				:title="`Modifier « ${m.nom || m.slug} »`"
				@click="emit('edit', m)"
			>
				{{ m.nom || m.slug }}
			</button>
			<span v-if="!m.isPublish" :class="[badge, 'bg-amber-50']">brouillon</span>
			<span v-if="isPendingHref(m.href)" :class="[badge, 'bg-amber-100']" title="Modification enregistrée, pas encore publiée">À publier</span>
			<span class="ml-auto flex shrink-0 items-center gap-1">
				<OrderArrows
					:label="m.nom"
					:first="i === 0"
					:last="i === props.membres.length - 1"
					:disabled="props.publishLocked"
					@up="move(i, -1)"
					@down="move(i, 1)"
				/>
				<a
					v-if="m.isPublish"
					:href="m.href"
					:class="[iconButtonClass, 'text-gray-400 hover:text-gray-700']"
					:aria-label="`Voir « ${m.nom || m.slug} » sur le site`"
					title="Voir sur le site"
				>
					<i class="fa-solid fa-eye" aria-hidden="true"></i>
				</a>
				<button type="button" :class="[iconButtonClass, 'text-primary']" :disabled="props.locked" :aria-label="`Modifier « ${m.nom || m.slug} »`" title="Modifier" @click="emit('edit', m)">
					<i class="fa-solid fa-pen" aria-hidden="true"></i>
				</button>
				<ConfirmIconButton
					label="Supprimer"
					title="Supprimer le membre"
					:confirming="confirming === m.slug"
					:disabled="props.locked"
					deferrable
					@ask="confirming = m.slug"
					@confirm="emit('remove', m, $event)"
					@cancel="confirming = null"
				/>
			</span>
		</li>
	</VueDraggable>
</template>
