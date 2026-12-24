<script setup lang="ts">
/**
 * Titres des groupes pour une page ou une section (`v-model` : texte de
 * `lireTitresGroupes()`), un champ par groupe des sources. Vide = nom du
 * groupe, qui lui se change dans le module « Membres ».
 */
import { onMounted, ref } from 'vue';
import { inputClass } from '../../../components/admin/context';
import { ecrireTitresGroupes, lireTitresGroupes } from '../lib/affichage';
import { GROUPE_LABEL_MAX, type Groupe } from '../lib/groupes';
import { membresApi } from './client';

const props = defineProps<{ modelValue: string; idPrefix: string; label: string; help?: string }>();
const emit = defineEmits<{ 'update:modelValue': [string] }>();

const groupes = ref<Groupe[] | null>(null);
const erreur = ref('');
/** Saisie en cours : gardée telle quelle (espaces compris), nettoyée dans la valeur émise. */
const titres = ref(lireTitresGroupes(props.modelValue));

onMounted(async () => {
	try {
		groupes.value = (await membresApi.list()).groupes;
	} catch (e) {
		erreur.value = (e as Error).message;
	}
});
function saisir(slug: string, event: Event) {
	titres.value = { ...titres.value, [slug]: (event.target as HTMLInputElement).value };
	emit('update:modelValue', ecrireTitresGroupes(titres.value));
}
</script>

<template>
	<fieldset class="space-y-3 rounded-xl bg-gray-100 p-4">
		<legend class="sr-only">{{ props.label }}</legend>
		<p class="champ-libelle" aria-hidden="true">{{ props.label }}</p>
		<p v-if="erreur" class="champ-erreur-texte" role="alert">Groupes illisibles : {{ erreur }}</p>
		<p v-else-if="!groupes" class="champ-aide">Chargement…</p>
		<p v-else-if="!groupes.length" class="champ-aide">Aucun groupe pour l'instant : créez-les dans le module « Membres ».</p>
		<template v-else>
			<div v-for="g in groupes" :key="g.slug">
				<label :for="`${props.idPrefix}-${g.slug}`" class="text-sm text-gray-700">{{ g.label }}</label>
				<input
					:id="`${props.idPrefix}-${g.slug}`"
					:value="titres[g.slug] ?? ''"
					type="text"
					:maxlength="GROUPE_LABEL_MAX"
					:placeholder="g.label"
					:class="inputClass"
					@input="saisir(g.slug, $event)"
				/>
			</div>
			<p v-if="props.help" class="champ-aide">{{ props.help }}</p>
		</template>
	</fieldset>
</template>
