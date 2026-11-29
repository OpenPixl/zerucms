<script setup lang="ts">
/**
 * Barre de mise en forme au-dessus d'une zone de texte Markdown (`mise-en-forme.ts`) :
 * titres, gras, italique, souligné, listes, citation, lien. `mousedown.prevent` :
 * le clic ne retire pas le focus (ni la sélection) de la zone de saisie.
 */
import { ACTIONS, appliquer, type Action } from './mise-en-forme';

const props = defineProps<{ field: HTMLTextAreaElement | null }>();

function clic(action: Action) {
	if (props.field) appliquer(props.field, action);
}
const raccourciAffiche = (touche?: string) => (touche ? ` (Ctrl+${touche.toUpperCase()})` : '');
</script>

<template>
	<div class="flex flex-wrap items-center gap-0.5 rounded-t-(--champ-rayon) border border-b-0 border-gray-300 bg-gray-50 px-1 py-1" role="toolbar" aria-label="Mise en forme du texte">
		<template v-for="(a, i) in ACTIONS" :key="a.action">
			<span v-if="i === 2 || i === 5 || i === 8" class="mx-1 h-5 w-px bg-gray-300" aria-hidden="true"></span>
			<button
				type="button"
				class="flex h-7 min-w-7 items-center justify-center rounded px-1.5 text-xs text-gray-700 hover:bg-gray-200 hover:text-gray-900 focus-visible:bg-gray-200 focus-visible:outline-none"
				:title="a.label + raccourciAffiche(a.raccourci)"
				:aria-label="a.label"
				@mousedown.prevent
				@click="clic(a.action)"
			>
				<i v-if="a.icon" :class="['fa-solid', a.icon]" aria-hidden="true"></i>
				<span v-else class="font-heading font-bold">{{ a.texte }}</span>
			</button>
		</template>
		<slot />
	</div>
</template>
