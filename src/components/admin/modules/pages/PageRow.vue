<script setup lang="ts">
/**
 * Ligne d'une page dans la liste du module « Pages » : le titre ouvre l'édition, l'œil la page sur le site (brouillon : son aperçu),
 * « Publier » (brouillon) ou « Retirer du site », suppression confirmée dans la ligne (avec ou sans publication), badge « À publier ».
 */
import type { PageSourceView } from '../../client';
import ConfirmIconButton from '../../ConfirmIconButton.vue';
import { useSlots } from 'vue';
import { iconButtonClass } from '../../context';
import { isPendingHref } from '../../lot';

/**
 * `nested` : page d'un menu déroulant, légèrement en retrait sous son libellé. Slot `handle` : poignée de
 * glisser-déposer en début de ligne (menu de navigation) ; slot `order` : flèches ↑/↓.
 */
const props = defineProps<{ page: PageSourceView; locked: boolean; confirming: boolean; confirmingPublish: boolean; nested?: boolean }>();
const emit = defineEmits<{
	edit: [];
	askDelete: [];
	confirmDelete: [deferred: boolean];
	askPublish: [];
	confirmPublish: [deferred: boolean];
	/** « Annuler » d'une confirmation (suppression ou publication). */
	cancelConfirm: [];
}>();
const slots = useSlots();
</script>

<template>
	<li
		:class="[
			'flex flex-wrap items-center gap-2 py-2.5 pr-4 text-sm transition-colors hover:bg-gray-100',
			slots.handle ? (props.nested ? 'pl-6' : 'pl-2') : props.nested ? 'pl-8' : 'pl-4',
		]"
	>
		<slot name="handle" />
		<span :class="['min-w-0', { 'opacity-60': !props.page.isPublish }]">
			<button
				type="button"
				class="text-left font-medium text-gray-900 hover:text-primary disabled:cursor-default disabled:hover:text-gray-900"
				:disabled="props.locked || props.page.technique"
				:title="`Modifier « ${props.page.title || props.page.path} »`"
				@click="emit('edit')"
			>
				{{ props.page.title || props.page.path }}
			</button>
		</span>
		<span v-if="!props.page.isPublish" class="rounded-full bg-amber-50 px-2 py-0.5 text-xs text-amber-800" title="Absente du site : visible seulement en aperçu, une fois connecté·e">brouillon</span>
		<span v-if="props.page.type === 'enrichie'" class="rounded-full bg-primary/10 px-2 py-0.5 text-xs text-primary">enrichie</span>
		<span v-if="isPendingHref(`/${props.page.path}`)" class="rounded-full bg-amber-100 px-2 py-0.5 text-xs text-amber-800" title="Modification enregistrée, pas encore publiée">
			À publier
		</span>
		<slot />
		<span v-if="props.page.technique" class="rounded-full bg-amber-50 px-2 py-0.5 text-xs text-amber-800" title="Page .mdx : se modifie dans le code">
			technique
		</span>
		<!-- `relative` : sur téléphone, la confirmation de publication s'aligne sur le bord de la ligne (sinon coupée à gauche). -->
		<span class="relative ml-auto flex items-center gap-1">
			<!-- Flèches ↑/↓ quand la ligne fait partie du menu de navigation. -->
			<slot name="order" />
			<ConfirmIconButton
				v-if="!props.page.isPublish"
				class="max-sm:static"
				label="Publier"
				title="Publier la page sur le site"
				icon="fa-upload"
				tone="primary"
				text
				:confirming="props.confirmingPublish"
				:disabled="props.locked"
				deferrable
				defer-label="Plus tard"
				defer-title="La page sera mise en ligne avec les prochaines modifications publiées"
				@ask="emit('askPublish')"
				@confirm="emit('confirmPublish', $event)"
				@cancel="emit('cancelConfirm')"
			/>
			<ConfirmIconButton
				v-else
				class="max-sm:static"
				label="Retirer du site"
				title="Retirer la page du site (elle repasse en brouillon, rien n'est supprimé)"
				icon="fa-eye-slash"
				tone="primary"
				:confirming="props.confirmingPublish"
				:disabled="props.locked"
				deferrable
				defer-label="Plus tard"
				defer-title="La page sera retirée avec les prochaines modifications publiées"
				@ask="emit('askPublish')"
				@confirm="emit('confirmPublish', $event)"
				@cancel="emit('cancelConfirm')"
			/>
			<a
				:href="props.page.isPublish ? `/${props.page.path}` : `/espace-benevoles/apercu/${props.page.path}`"
				:class="[iconButtonClass, 'text-gray-400 hover:text-gray-700']"
				:aria-label="props.page.isPublish ? `Voir « ${props.page.title || props.page.path} » sur le site` : `Aperçu de « ${props.page.title || props.page.path} »`"
				:title="props.page.isPublish ? 'Voir sur le site' : 'Aperçu du brouillon (personnes connectées seulement)'"
			>
				<i class="fa-solid fa-eye" aria-hidden="true"></i>
			</a>
			<button
				type="button"
				:class="[iconButtonClass, 'text-primary']"
				:disabled="props.locked || props.page.technique"
				aria-label="Modifier"
				title="Modifier"
				@click="emit('edit')"
			>
				<i class="fa-solid fa-pen" aria-hidden="true"></i>
			</button>
			<ConfirmIconButton
				label="Supprimer"
				title="Supprimer la page"
				:confirming="props.confirming"
				:disabled="props.locked || props.page.technique"
				deferrable
				@ask="emit('askDelete')"
				@confirm="emit('confirmDelete', $event)"
				@cancel="emit('cancelConfirm')"
			/>
		</span>
	</li>
</template>
