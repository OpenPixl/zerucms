<script setup lang="ts">
/**
 * Éditeur plein écran du texte d'un contenu (page, actualité, activité),
 * ouvert par l'icône d'agrandissement de `ChampTexte.vue` : la fenêtre sous
 * la barre d'administration, à gauche du panneau du module (`max-w-xl` de
 * `AdminOverlay`), qui reste accessible dès `lg` pour régler les blocs ;
 * en dessous, par-dessus le panneau. Placé
 * dans le DOM du panneau (pas de Teleport, comme l'éditeur des RDV) pour
 * rester dans son piège de focus ; Échap le ferme sans fermer le module.
 *
 * Colonne étroite : informations du site (variables `{{…}}`), liens vers les
 * pages, blocs (insérer un repère, ajouter un bloc — réglé ensuite dans le
 * formulaire du panneau, à droite). Colonne large (le reste de la
 * fenêtre) : barre de mise en forme + texte, ou l'aperçu (`apercu.ts`) à sa
 * place — bouton « Aperçu » / « Modifier » ; toucher à la colonne étroite
 * revient au texte. Même texte que le formulaire (`v-model`) : rien à
 * recopier en fermant.
 */
import { computed, nextTick, onBeforeUnmount, onMounted, ref } from 'vue';
import { disponible } from '../../../plugins';
import { BLOC_TYPES, blocMarker, blocMarkersIn, emptyBloc, type Bloc, type BlocType, type BlocTypeDef } from '../../../lib/blocs';
import { VOC } from '../../../lib/offre';
import { PAGE_VARIABLES } from '../../../lib/page-variables';
import LinkPicker from '../LinkPicker.vue';
import { compactInputClass } from '../context';
import { apercuHtml } from './apercu';
import BarreMiseEnForme from './BarreMiseEnForme.vue';
import { appliquer, insererAuCurseur, raccourci } from './mise-en-forme';

const props = defineProps<{ titre: string; /** Repris du champ du formulaire, masqué pendant l'édition agrandie. */ required?: boolean; blocs?: Record<string, Bloc>; /** Position du curseur dans le formulaire. */ curseur?: number }>();
const texte = defineModel<string>({ required: true });
const emit = defineEmits<{ close: [] }>();

const champ = ref<HTMLTextAreaElement | null>(null);
/** Aperçu affiché à la place du texte (bascule) ; l'éditeur s'ouvre sur le texte. */
const apercu = ref(false);
/** Retour au texte : avant toute insertion depuis la colonne étroite. */
function editer() {
	apercu.value = false;
}
const zoneTexte = ref<HTMLElement | null>(null);
/** Texte requis vide pendant l'aperçu : zone rendue visible tout de suite, pour que le navigateur y amène. */
function invalide() {
	editer();
	if (zoneTexte.value) zoneTexte.value.style.display = '';
}
async function basculer() {
	apercu.value = !apercu.value;
	if (apercu.value) return;
	await nextTick();
	champ.value?.focus();
}
const html = computed(() => (apercu.value ? apercuHtml(texte.value, props.blocs ?? {}) : ''));

const variables = Object.entries(PAGE_VARIABLES);
function insererVariable(nom: string) {
	if (champ.value) insererAuCurseur(champ.value, `{{${nom}}}`);
}

// Blocs : types d'un plugin inactif non proposés, comme dans `BlocsEditor`.
const types = (Object.entries(BLOC_TYPES) as [BlocType, BlocTypeDef][]).filter(([, d]) => disponible(d));
const nouveauType = ref<BlocType>(types[0][0]);
const places = computed(() => new Set(blocMarkersIn(texte.value)));
const listeBlocs = computed(() => Object.entries(props.blocs ?? {}).map(([id, b]) => ({ id, def: BLOC_TYPES[b.type] })));

/** Aussi appelé depuis le formulaire du panneau (`ChampTexte.insererBloc`). */
async function insererBloc(id: string) {
	if (apercu.value) {
		editer();
		await nextTick();
	}
	if (champ.value) insererAuCurseur(champ.value, blocMarker(id), true);
}
function ajouterBloc() {
	if (!props.blocs) return;
	let n = 1;
	while (props.blocs[`${nouveauType.value}-${n}`]) n++;
	const id = `${nouveauType.value}-${n}`;
	props.blocs[id] = emptyBloc(nouveauType.value);
	insererBloc(id);
}

function touche(event: KeyboardEvent) {
	const action = raccourci(event);
	if (!action || !champ.value) return;
	event.preventDefault();
	appliquer(champ.value, action);
}

function onKeydown(event: KeyboardEvent) {
	if (event.key !== 'Escape') return;
	event.stopPropagation();
	emit('close');
}
onMounted(async () => {
	window.addEventListener('keydown', onKeydown, true);
	await nextTick();
	// Curseur repris du formulaire (`curseur`), sinon en tête du texte.
	const pos = Math.min(props.curseur ?? 0, texte.value.length);
	champ.value?.focus();
	champ.value?.setSelectionRange(pos, pos);
	if (!props.curseur && champ.value) champ.value.scrollTop = 0;
});
onBeforeUnmount(() => window.removeEventListener('keydown', onKeydown, true));

defineExpose({ champ, insererBloc });
</script>

<template>
	<section
		aria-labelledby="editeur-plein-ecran-titre"
		class="fixed bottom-0 left-0 right-0 top-10 z-10 flex flex-col bg-white lg:right-[36rem] lg:border-r lg:border-gray-200 lg:shadow-xl"
	>
		<header class="flex items-center justify-between gap-4 border-b border-gray-100 px-6 py-3">
			<h2 id="editeur-plein-ecran-titre" class="min-w-0 truncate font-heading text-lg font-semibold text-gray-900">{{ props.titre }}</h2>
			<div class="flex shrink-0 items-center gap-2">
			<button
				type="button"
				class="flex h-8 items-center gap-2 rounded-full px-3 text-sm"
				:class="apercu ? 'bg-primary/10 text-primary' : 'text-gray-600 hover:bg-gray-100 hover:text-gray-900'"
				:aria-pressed="apercu"
				:title="apercu ? 'Revenir au texte' : 'Voir l\'aperçu à la place du texte'"
				@click="basculer"
			>
				<i :class="['fa-solid', apercu ? 'fa-pen' : 'fa-eye']" aria-hidden="true"></i>
				<span>{{ apercu ? 'Modifier' : 'Aperçu' }}</span>
			</button>
			<button
				type="button"
				class="flex h-8 items-center gap-2 rounded-full px-3 text-sm text-gray-600 hover:bg-gray-100 hover:text-gray-900"
				title="Réduire (Échap)"
				@click="emit('close')"
			>
				<i class="fa-solid fa-down-left-and-up-right-to-center" aria-hidden="true"></i>
				<span>Réduire</span>
			</button>
			</div>
		</header>

		<div class="flex min-h-0 flex-1">
			<!-- Colonne étroite : ce qui s'insère dans le texte -->
			<aside class="scrollbar-fin hidden w-72 shrink-0 space-y-6 overflow-y-auto border-r border-gray-100 bg-gray-50 px-4 py-5 text-sm md:block" @pointerdown.capture="editer" @focusin.capture="editer">
				<section>
					<h3 class="font-heading text-sm font-semibold text-gray-900">Informations du site</h3>
					<p class="mt-1 text-xs font-light text-gray-500">Remplacées par la valeur réglée pour le site (module « {{ VOC.titre }} »).</p>
					<ul class="mt-2 space-y-0.5">
						<li v-for="[nom, v] in variables" :key="nom">
							<button
								type="button"
								class="w-full rounded px-2 py-1 text-left text-xs text-gray-700 hover:bg-white hover:text-primary"
								:title="`Insérer {{${nom}}}`"
								@mousedown.prevent
								@click="insererVariable(nom)"
							>
								<i class="fa-solid fa-plus mr-1 text-[0.65rem] text-gray-400" aria-hidden="true"></i>{{ v.label }}
							</button>
						</li>
					</ul>
				</section>

				<section>
					<h3 class="font-heading text-sm font-semibold text-gray-900">Liens</h3>
					<LinkPicker v-model="texte" :field="champ" />
				</section>

				<section v-if="props.blocs">
					<h3 class="font-heading text-sm font-semibold text-gray-900">Blocs</h3>
					<p class="mt-1 text-xs font-light text-gray-500">Un clic place le repère du bloc au curseur ; ses réglages se font dans le formulaire, à droite.</p>
					<ul v-if="listeBlocs.length" class="mt-2 space-y-0.5">
						<li v-for="b in listeBlocs" :key="b.id">
							<button
								type="button"
								class="flex w-full items-center gap-2 rounded px-2 py-1 text-left text-xs text-gray-700 hover:bg-white hover:text-primary"
								:title="`Insérer [[bloc:${b.id}]]`"
								@mousedown.prevent
								@click="insererBloc(b.id)"
							>
								<i :class="['fa-solid', b.def?.icon ?? 'fa-cube', 'w-4 text-center text-primary']" aria-hidden="true"></i>
								<span class="min-w-0 flex-1 truncate">{{ b.def?.label ?? b.id }} <code class="text-gray-400">{{ b.id }}</code></span>
								<span v-if="!places.has(b.id)" class="rounded-full bg-amber-50 px-1.5 text-[0.65rem] text-amber-800">non placé</span>
							</button>
						</li>
					</ul>
					<div class="mt-3 flex gap-2">
						<select v-model="nouveauType" aria-label="Type du bloc à ajouter" :class="[compactInputClass, 'min-w-0 flex-1 text-xs']">
							<option v-for="[type, d] in types" :key="type" :value="type">{{ d.label }}</option>
						</select>
						<button type="button" class="bouton bouton-contour bouton-mini shrink-0" @mousedown.prevent @click="ajouterBloc">
							<i class="fa-solid fa-plus mr-1" aria-hidden="true"></i>Ajouter
						</button>
					</div>
				</section>
			</aside>

			<!-- Colonne large : le texte, ou son aperçu à la place -->
			<div class="flex min-w-0 flex-1 flex-col px-6 py-5">
				<div class="flex min-h-0 flex-1">
					<!-- v-show : la zone reste dans la page (curseur, insertions) -->
					<div v-show="!apercu" ref="zoneTexte" class="flex min-w-0 flex-1 flex-col">
						<BarreMiseEnForme :field="champ" />
						<textarea
							ref="champ"
							v-model="texte"
							:aria-label="props.titre"
							:required="props.required"
							class="champ scrollbar-fin min-h-0 flex-1 resize-none rounded-t-none font-mono text-sm leading-relaxed"
							@keydown="touche"
							@invalid="invalide"
						></textarea>
					</div>
					<div
						v-if="apercu"
						class="markdown-content apercu-texte scrollbar-fin min-h-0 flex-1 overflow-y-auto rounded-lg border border-gray-200 px-6 py-5"
						aria-label="Aperçu du texte"
						v-html="html"
					></div>
				</div>
				<p class="champ-aide">
					Ctrl+B gras, Ctrl+I italique, Ctrl+U souligné, Ctrl+K lien. « Aperçu » montre la mise en forme à la place du texte ; le site publié fait foi.
				</p>
			</div>
		</div>
	</section>
</template>

<style scoped>
.apercu-texte :deep(.apercu-bloc) {
	margin: 1rem 0;
	border: 1px dashed var(--color-gray-300);
	border-radius: 0.75rem;
	padding: 0.75rem 1rem;
	font-size: 0.875rem;
	color: var(--color-gray-600);
	background: var(--color-gray-50);
}
.apercu-texte :deep(.apercu-bloc i) {
	color: var(--color-primary);
	margin-right: 0.25rem;
}
</style>
