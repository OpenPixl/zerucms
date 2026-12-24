<script setup lang="ts">
/** Image d'un membre (photo du haut de la carte, logo) : aperçu, ajout, remplacement, retrait. */
import { onBeforeUnmount, ref } from 'vue';
import type { CoverUpdate } from '../../../components/admin/client';
import { fileToBase64, photoProblem } from '../../../components/admin/context';

const props = defineProps<{
	legend: string;
	aide: string;
	/** Valeur des sources (`./cover.jpg`), `null` sans image. */
	actuelle: string | null;
	/** Aperçu de l'image publiée. */
	url: string | null;
	/** `cover` remplit le cadre, `contain` montre l'image entière. */
	ajustement: 'cover' | 'contain';
}>();
const emit = defineEmits<{ error: [message: string] }>();

const action = ref<'keep' | 'replace' | 'remove'>('keep');
const fichier = ref<File | null>(null);
const apercu = ref('');

function vider() {
	if (apercu.value) URL.revokeObjectURL(apercu.value);
	apercu.value = '';
	fichier.value = null;
}
onBeforeUnmount(vider);

function choisir(file: File | undefined) {
	if (!file) return;
	const probleme = photoProblem(file);
	if (probleme) return emit('error', probleme);
	vider();
	fichier.value = file;
	apercu.value = URL.createObjectURL(file);
	action.value = 'replace';
}
function onPick(event: Event) {
	const input = event.target as HTMLInputElement;
	choisir(input.files?.[0]);
	input.value = '';
}
function changer(vers: 'keep' | 'remove') {
	vider();
	action.value = vers;
}

defineExpose({
	choisir,
	/** Changement à envoyer au serveur. */
	envoi: async (): Promise<CoverUpdate> =>
		action.value === 'replace' && fichier.value
			? { action: 'replace', type: fichier.value.type, data: await fileToBase64(fichier.value) }
			: { action: action.value === 'remove' ? 'remove' : 'keep' },
	/** État pour « Télécharger le fichier » (`zip-contenu.ts`). */
	etat: () => ({ actuelle: props.actuelle, nouvelle: fichier.value, retiree: action.value === 'remove' }),
});
</script>

<template>
	<fieldset>
		<legend class="champ-libelle">{{ props.legend }} <span class="font-light text-gray-500">(facultatif)</span></legend>
		<p class="champ-aide">{{ props.aide }}</p>
		<img
			v-if="action !== 'remove' && (apercu || props.url)"
			:src="apercu || props.url!"
			:alt="apercu ? 'Nouvelle image' : 'Image actuelle'"
			:class="['mt-2 h-52 w-full rounded-xl bg-gray-100', props.ajustement === 'cover' ? 'object-cover' : 'object-contain p-4']"
		/>
		<div class="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm">
			<label class="cursor-pointer text-primary hover:underline">
				{{ props.actuelle || fichier ? 'Remplacer' : 'Choisir une image' }}
				<input type="file" accept="image/jpeg,image/png,image/webp" class="sr-only" :aria-label="props.legend" @change="onPick" />
			</label>
			<button v-if="props.actuelle && action !== 'remove'" type="button" class="text-red-600 hover:underline" @click="changer('remove')">Retirer</button>
			<button v-if="action !== 'keep'" type="button" class="text-gray-600 hover:underline" @click="changer('keep')">Annuler le changement</button>
		</div>
	</fieldset>
</template>
