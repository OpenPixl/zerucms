<script setup lang="ts">
/**
 * Onglet « Adresse » du module « Site » : adresse publique du site
 * (`SITE_URL`). Changer = reconstruction du site en mode maintenance (page
 * rechargée aussitôt : elle suit la progression puis revient sur le site).
 * Fixée par le `.env` du serveur : affichée seulement. Route
 * `/api/admin/adresse-site`.
 */
import { onMounted, ref } from 'vue';
import { ApiError, adresseSiteApi, type AdresseSiteEtat } from '../../client';
import { inputClass } from '../../context';

const emit = defineEmits<{ sessionExpiree: [] }>();

const etat = ref<AdresseSiteEtat | null>(null);
const adresse = ref('');
const busy = ref(false);
const error = ref('');

onMounted(async () => {
	try {
		etat.value = await adresseSiteApi.get();
		adresse.value = etat.value.provisoire ? window.location.origin : etat.value.valeur;
	} catch (e) {
		if (e instanceof ApiError && e.status === 401) return emit('sessionExpiree');
		error.value = (e as Error).message;
	}
});

async function enregistrer() {
	error.value = '';
	busy.value = true;
	try {
		await adresseSiteApi.changer(adresse.value.trim());
		// Site en maintenance pendant la reconstruction : la page de maintenance suit la progression.
		window.location.reload();
	} catch (e) {
		if (e instanceof ApiError && e.status === 401) return emit('sessionExpiree');
		error.value = (e as Error).message;
		busy.value = false;
	}
}
</script>

<template>
	<p class="mb-4 text-sm font-light text-gray-600">
		L'adresse publique où les visiteurs trouvent le site. Elle sert aux liens complets : partage sur les réseaux sociaux,
		flux RSS, plan du site pour les moteurs de recherche, liens des e-mails.
	</p>

	<p v-if="error" class="mb-4 alerte-erreur" role="alert">{{ error }}</p>

	<template v-if="etat">
		<div v-if="etat.fixee" class="rounded-xl border border-gray-200 bg-gray-50 p-4 text-sm text-gray-700">
			<p class="break-all font-mono">{{ etat.valeur }}</p>
			<p class="mt-2 font-light">
				Fixée par le fichier <code>.env</code> du serveur (<code>SITE_URL</code>) : à changer là, puis redémarrer le site.
			</p>
		</div>
		<form v-else class="space-y-3" @submit.prevent="enregistrer">
			<p v-if="etat.provisoire" class="alerte-attention">
				Le site n'a pas encore d'adresse : il utilise une adresse provisoire ({{ etat.valeur }}). Indiquez la vraie.
			</p>
			<div>
				<label for="site-adresse" class="champ-libelle">Adresse du site</label>
				<input id="site-adresse" v-model="adresse" type="url" required placeholder="https://www.mon-asso.fr" :class="inputClass" />
				<p class="champ-aide">Le domaine seul, sans chemin. Le site est reconstruit (quelques minutes, en maintenance).</p>
			</div>
			<button type="submit" class="bouton bouton-primaire" :disabled="busy">
				<i class="fa-solid" :class="busy ? 'fa-spinner fa-spin' : 'fa-floppy-disk'" aria-hidden="true"></i>Enregistrer et reconstruire
			</button>
		</form>
	</template>
	<p v-else-if="!error" class="text-sm font-light text-gray-500">Chargement…</p>
</template>
