<script setup lang="ts">
/**
 * Onglet « Confidentialité » du module « Site » : e-mails et téléphones des
 * pages masqués aux robots, affichés tout de suite ou au clic
 * (`src/lib/coordonnees-masquees.ts`). Enregistrer = reconstruire le site
 * (suivi par `usePublication`), ou attendre dans le lot. Route
 * `/api/admin/confidentialite`.
 */
import { computed, onMounted, ref } from 'vue';
import { ApiError, confidentialiteApi, type ReglageConfidentialite } from '../../client';
import { rememberOpenModule, takeModuleToReopen } from '../../context';
import Interrupteur from '../../Interrupteur.vue';
import { isDeferredSubmit } from '../../lot';
import PublishButtons from '../../PublishButtons.vue';
import PublishStatus from '../../PublishStatus.vue';
import { usePublication } from '../../usePublication';

const emit = defineEmits<{ sessionExpiree: [] }>();

const enregistre = ref<ReglageConfidentialite | null>(null);
const reglage = ref<ReglageConfidentialite>({ masquer: true, clic: false });
const availability = ref<{ ok: boolean; reason?: string }>({ ok: true });
const busy = ref(false);
const error = ref('');

function fail(e: unknown) {
	takeModuleToReopen();
	if (e instanceof ApiError && e.status === 401) return emit('sessionExpiree');
	error.value = (e as Error).message;
}

async function load() {
	try {
		const res = await confidentialiteApi.get();
		enregistre.value = res.reglage;
		reglage.value = { ...res.reglage };
		availability.value = res.availability;
		if (res.status.state === 'running') receive(res.status);
	} catch (e) {
		fail(e);
	}
}

const { status, following, receive, afterSave, publishLot, savedLabel, dismiss, reloadIn, cancelReload } = usePublication({
	module: 'site',
	onSettled: load,
	onError: fail,
});
const locked = computed(() => !availability.value.ok || following.value);
const change = computed(
	() => enregistre.value !== null && (enregistre.value.masquer !== reglage.value.masquer || enregistre.value.clic !== reglage.value.clic),
);

async function enregistrer(event: Event) {
	error.value = '';
	if (!change.value) return void (error.value = 'Aucune modification à enregistrer.');
	busy.value = true;
	try {
		rememberOpenModule('site');
		afterSave('Confidentialité', await confidentialiteApi.update(reglage.value, { deferred: isDeferredSubmit(event) }));
	} catch (e) {
		fail(e);
	} finally {
		busy.value = false;
	}
}

onMounted(load);
</script>

<template>
	<PublishStatus
		:status="status"
		:following="following"
		:reload-in="reloadIn"
		:saved-label="savedLabel"
		:locked="locked"
		@dismiss="dismiss"
		@cancel-reload="cancelReload"
		@publish-lot="publishLot"
	/>
	<p class="mb-4 text-sm font-light text-gray-600">
		Des robots parcourent les sites pour récolter les adresses e-mail et les numéros de téléphone, puis envoyer du courrier
		indésirable. Ces réglages les protègent dans toutes les pages du site.
	</p>
	<p v-if="!availability.ok" class="mb-4 text-sm text-gray-500"><i class="fa-solid fa-lock mr-1" aria-hidden="true"></i>{{ availability.reason }}</p>
	<p v-if="error" class="mb-4 alerte-erreur" role="alert">{{ error }}</p>

	<form v-if="enregistre" @submit.prevent="enregistrer">
		<div class="divide-y divide-gray-200 rounded-xl border border-gray-200">
			<div class="flex items-start gap-3 p-4">
				<div class="min-w-0 flex-1 text-sm">
					<p id="site-masquer" class="font-medium text-gray-900">Masquer les e-mails et les téléphones aux robots</p>
					<p class="champ-aide">Les visiteurs les voient et peuvent cliquer dessus normalement. Conseillé.</p>
				</div>
				<Interrupteur v-model="reglage.masquer" class="mt-1" labelledby="site-masquer" :disabled="locked || busy" />
			</div>
			<div class="flex items-start gap-3 p-4" :class="{ 'opacity-50': !reglage.masquer }">
				<div class="min-w-0 flex-1 text-sm">
					<p id="site-clic" class="font-medium text-gray-900">Cliquer pour afficher</p>
					<p class="champ-aide">
						Les pages montrent « Afficher l’e-mail » ou « Afficher le numéro » : il faut cliquer pour voir la coordonnée. Plus
						efficace contre les robots évolués, mais un clic de plus pour les visiteurs.
					</p>
				</div>
				<Interrupteur v-model="reglage.clic" class="mt-1" labelledby="site-clic" :disabled="locked || busy || !reglage.masquer" />
			</div>
		</div>
		<p class="champ-aide mt-3">
			Aucune protection n’est totale : une coordonnée publiée reste visible de tous. Les noms et adresses postales ne sont pas
			masqués, et le téléphone de la structure reste transmis aux moteurs de recherche.
		</p>
		<div class="mt-4 flex flex-wrap items-center gap-3">
			<PublishButtons :busy="busy" :disabled="locked" />
		</div>
	</form>
	<p v-else-if="!error" class="text-sm font-light text-gray-500">Chargement…</p>
</template>
