<script setup lang="ts">
/**
 * Champ « Texte » d'un contenu (page, actualité, activité) : libellé + icône
 * d'agrandissement à droite, barre de mise en forme (`BarreMiseEnForme.vue`),
 * zone Markdown, aide (slot), informations du site (variables) et liens vers
 * les pages (`LinkPicker`). L'icône ouvre l'éditeur plein écran
 * (`EditeurPleinEcran.vue`), sur le même texte.
 *
 * `insererBloc(id)` (exposé) : repère du bloc au curseur de la zone active
 * (celle de l'éditeur plein écran s'il est ouvert) — `BlocsEditor` émet `insert`.
 */
import { ref } from 'vue';
import { blocMarker, type Bloc } from '../../../lib/blocs';
import { PAGE_VARIABLES } from '../../../lib/page-variables';
import LinkPicker from '../LinkPicker.vue';
import { inputClass } from '../context';
import BarreMiseEnForme from './BarreMiseEnForme.vue';
import EditeurPleinEcran from './EditeurPleinEcran.vue';
import { appliquer, insererAuCurseur, raccourci } from './mise-en-forme';

const props = defineProps<{ id: string; label: string; required?: boolean; blocs?: Record<string, Bloc> }>();
const texte = defineModel<string>({ required: true });

const champ = ref<HTMLTextAreaElement | null>(null);
const pleinEcran = ref(false);
const editeur = ref<InstanceType<typeof EditeurPleinEcran> | null>(null);

/** Curseur du formulaire (gardé quand il perd le focus), repris par l'éditeur plein écran. */
const curseur = ref(0);
function agrandir() {
	// Éditeur déjà ouvert (bouton resté visible à côté, dès `lg`) : le refermer.
	if (pleinEcran.value) return void (pleinEcran.value = false);
	curseur.value = champ.value?.selectionStart ?? 0;
	pleinEcran.value = true;
}

const variables = Object.entries(PAGE_VARIABLES);
function insererVariable(nom: string) {
	if (champ.value) insererAuCurseur(champ.value, `{{${nom}}}`);
}

function touche(event: KeyboardEvent) {
	const action = raccourci(event);
	if (!action || !champ.value) return;
	event.preventDefault();
	appliquer(champ.value, action);
}

function insererBloc(id: string) {
	if (pleinEcran.value && editeur.value) return void editeur.value.insererBloc(id);
	const zone = champ.value;
	if (zone) insererAuCurseur(zone, blocMarker(id), true);
	else texte.value = `${texte.value.replace(/\s*$/, '')}${texte.value.trim() ? '\n\n' : ''}${blocMarker(id)}\n`;
}

defineExpose({ insererBloc });
</script>

<template>
	<div>
		<div class="flex items-end justify-between gap-3">
			<label :for="props.id" class="champ-libelle">{{ props.label }}</label>
			<button
				type="button"
				class="mb-0.5 flex h-7 w-7 items-center justify-center rounded text-gray-500 hover:bg-gray-100 hover:text-primary"
				title="Agrandir l'éditeur (plein écran, avec aperçu)"
				aria-label="Agrandir l'éditeur"
				:aria-expanded="pleinEcran"
				@click="agrandir"
			>
				<i class="fa-solid fa-up-right-and-down-left-from-center" aria-hidden="true"></i>
			</button>
		</div>
		<!-- Éditeur agrandi ouvert : le champ du formulaire est masqué, rendu à la fermeture. -->
		<p v-if="pleinEcran" class="mt-1 rounded-lg border border-dashed border-gray-300 bg-gray-50 px-3 py-2 text-xs text-gray-600">
			<i class="fa-solid fa-up-right-and-down-left-from-center mr-1 text-primary" aria-hidden="true"></i>
			Texte en cours de modification dans l'éditeur agrandi.
		</p>
		<div v-show="!pleinEcran" class="mt-1">
			<BarreMiseEnForme :field="champ" />
			<textarea
				:id="props.id"
				ref="champ"
				v-model="texte"
				rows="6"
				:required="props.required && !pleinEcran"
				:class="[inputClass, 'mt-0! rounded-t-none font-mono text-sm leading-relaxed']"
				@keydown="touche"
			></textarea>
		</div>
		<p v-show="!pleinEcran" class="champ-aide"><slot name="aide" /></p>
		<details v-show="!pleinEcran" class="mt-2 text-xs text-gray-600">
			<summary class="cursor-pointer font-medium text-primary">Insérer une information du site</summary>
			<p class="mt-1 font-light">Placez le curseur dans le texte, puis choisissez : la variable est remplacée par la valeur réglée pour le site.</p>
			<ul class="mt-1 flex flex-wrap gap-1">
				<li v-for="[nom, v] in variables" :key="nom">
					<button
						type="button"
						class="rounded-full border border-gray-200 px-2 py-0.5 hover:border-primary hover:text-primary"
						:title="`Insérer {{${nom}}}`"
						@mousedown.prevent
						@click="insererVariable(nom)"
					>
						{{ v.label }}
					</button>
				</li>
			</ul>
		</details>
		<LinkPicker v-show="!pleinEcran" v-model="texte" :field="champ" />

		<EditeurPleinEcran v-if="pleinEcran" ref="editeur" v-model="texte" :titre="props.label" :blocs="props.blocs" :curseur="curseur" :required="props.required" @close="pleinEcran = false" />
	</div>
</template>
