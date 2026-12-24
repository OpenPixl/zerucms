<script setup lang="ts">
/**
 * Formulaire d'un membre : création ou modification, en onglets Informations
 * (carte), Coordonnées, Images et Fiche détaillée (présentation, blocs,
 * informations libres). Fichier `.md` à télécharger ou à recharger comme
 * pour les activités ; `initialFile` (« Ajouter un contenu ») pré-remplit la
 * création. Le serveur valide tout (`../lib/writer.ts`).
 */
import { computed, inject, onBeforeUnmount, onMounted, reactive, ref, toRaw } from 'vue';
import { ApiError, type SaveResult } from '../../../components/admin/client';
import { ADMIN_CONTEXT, iconButtonClass, inputClass, rememberOpenModule } from '../../../components/admin/context';
import { lireDepot, photosDuDepot, remarquesDepot, trouverPhoto, type Depot } from '../../../components/admin/depot';
import EditFileBar from '../../../components/admin/EditFileBar.vue';
import { useFormTabs, type FormTab } from '../../../components/admin/form-tabs';
import FormHeader from '../../../components/admin/FormHeader.vue';
import FormTabs from '../../../components/admin/FormTabs.vue';
import { isDeferredSubmit } from '../../../components/admin/lot';
import { readMarkdownFile } from '../../../components/admin/markdown-file';
import { fournirBlocPhotos } from '../../../components/admin/modules/pages/bloc-photos';
import BlocsEditor from '../../../components/admin/modules/pages/BlocsEditor.vue';
import PublishButtons from '../../../components/admin/PublishButtons.vue';
import ChampTexte from '../../../components/admin/texte/ChampTexte.vue';
import { telechargerContenu } from '../../../components/admin/zip-contenu';
import { SOCIAL_NETWORKS } from '../../../lib/association';
import type { Bloc } from '../../../lib/blocs';
import type { Groupe } from '../lib/groupes';
import { MEMBRES_HREF } from '../index';
import type { Adherent, InfoMembre } from '../lib/types';
import ChampImage from './ChampImage.vue';
import ChoixAdherent from './ChoixAdherent.vue';
import { membresApi, type MembreFiche } from './client';
import { membreMarkdownFile, parseMembreMarkdown } from './membre-markdown';

const props = defineProps<{ groupes: Groupe[]; source: MembreFiche | null; groupe: string; adherentsPresents: number[]; disabled: boolean; initialFile?: Depot }>();
const emit = defineEmits<{ published: [label: string, result: SaveResult]; cancel: [] }>();
const { sessionExpired } = inject(ADMIN_CONTEXT)!;

const editing = props.source;
const tabs: readonly FormTab[] = [
	{ id: 'infos', label: 'Informations', icon: 'fa-circle-info' },
	{ id: 'coordonnees', label: 'Coordonnées', icon: 'fa-location-dot' },
	{ id: 'images', label: 'Images', icon: 'fa-image' },
	{ id: 'fiche', label: 'Fiche détaillée', icon: 'fa-align-left' },
];
const { tab, onInvalid } = useFormTabs<string>('mbr', 'infos');

/** Même règle que le serveur. */
const slugify = (text: string) =>
	text
		.normalize('NFD')
		.replace(/[\u0300-\u036f]/g, '')
		.toLowerCase()
		.replace(/[^a-z0-9]+/g, '-')
		.replace(/^-+|-+$/g, '')
		.slice(0, 60)
		.replace(/-+$/g, '');

const groupeInitial = editing?.groupe ?? props.groupe;
const form = reactive({
	adherent: editing?.adherent ?? null,
	nom: editing?.nom ?? '',
	accroche: editing?.accroche ?? '',
	isPublish: editing?.isPublish ?? true,
	groupe: props.groupes.some((g) => g.slug === groupeInitial) ? groupeInitial : '',
	contact: editing?.contact ?? '',
	adresse: editing?.adresse ?? '',
	email: editing?.email ?? '',
	telephone: editing?.telephone ?? '',
	site: editing?.site ?? '',
	reseaux: Object.fromEntries(SOCIAL_NETWORKS.map((r) => [r.key, editing?.reseaux[r.key] ?? ''])) as Record<string, string>,
	infos: (editing?.infos ?? []).map((i) => ({ ...i })) as InfoMembre[],
	imageCredit: editing?.imageCredit ?? '',
	body: editing?.body ?? '',
});
const blocs = reactive<Record<string, Bloc>>(structuredClone(toRaw(editing?.blocs ?? {})));
const blocPhotos = fournirBlocPhotos(editing?.blocPhotoUrls);
onBeforeUnmount(blocPhotos.liberer);
const texteRef = ref<InstanceType<typeof ChampTexte> | null>(null);
const photoRef = ref<InstanceType<typeof ChampImage> | null>(null);
const logoRef = ref<InstanceType<typeof ChampImage> | null>(null);

/** L'adresse suit le nom tant qu'elle n'a pas été modifiée à la main (création seulement). */
const slugSaisi = ref<string | null>(null);
const slug = computed(() => editing?.slug ?? slugSaisi.value ?? slugify(form.nom));
const error = ref('');
const busy = ref(false);

/** Adhérent·e choisi·e dans Grist : le nom suit, sauf s'il a été retouché entre-temps. */
let nomRepris = '';
function choisirAdherent(a: Adherent | null) {
	form.adherent = a?.id ?? null;
	if (a || form.nom === nomRepris) form.nom = a?.nom ?? '';
	nomRepris = a?.nom ?? '';
}

function moveInfo(index: number, delta: -1 | 1) {
	const [info] = form.infos.splice(index, 1);
	form.infos.splice(index + delta, 0, info);
}

// --- Fichier .md ---

const imported = ref<{ name: string; warnings: string[] } | null>(null);

async function downloadFile() {
	error.value = '';
	try {
		await telechargerContenu({
			nom: slug.value || 'membre',
			dossier: editing ? `membres/${editing.slug}` : null,
			blocs,
			photos: blocPhotos.api,
			couverture: photoRef.value!.etat(),
			logo: logoRef.value!.etat(),
			construire: (b, cover, _sections, logo) => membreMarkdownFile({ ...form, blocs: b }, b, cover, logo),
		});
	} catch (e) {
		error.value = (e as Error).message;
	}
}

/** Fichier `.md` chargé, seul, avec ses images ou en `.zip`. */
async function loadFile(entree: File[] | Depot) {
	error.value = '';
	const lu = Array.isArray(entree) ? await lireDepot(entree) : { depot: entree };
	if (!lu.depot) {
		error.value = ('error' in lu && lu.error) || 'Fichier illisible.';
		return;
	}
	const { depot } = lu;
	const read = await readMarkdownFile(depot.markdown);
	if (read.error) {
		error.value = read.error;
		return;
	}
	const citees = new Set<File>();
	const { fields, warnings, error: probleme } = parseMembreMarkdown(
		await depot.markdown.text(),
		props.groupes.map((g) => g.slug),
		photosDuDepot(depot, blocPhotos.api, citees),
	);
	if (!fields) {
		error.value = probleme!;
		return;
	}
	const { groupe, reseaux, blocs: lus, cover, logo, ...reste } = fields;
	for (const [nom, champ] of [[cover, photoRef.value], [logo, logoRef.value]] as const) {
		if (!nom) continue;
		const fichier = trouverPhoto(depot, nom);
		if (fichier) {
			citees.add(fichier);
			champ?.choisir(fichier);
		} else if (!editing) warnings.push(`Image « ${nom} » absente : déposez-la avec le fichier, ou choisissez-la dans l'onglet « Images ».`);
	}
	warnings.push(...remarquesDepot(depot, citees));
	Object.assign(form, reste);
	for (const r of SOCIAL_NETWORKS) form.reseaux[r.key] = reseaux[r.key] ?? '';
	if (groupe !== undefined) form.groupe = groupe;
	for (const id of Object.keys(blocs)) delete blocs[id];
	Object.assign(blocs, lus);
	imported.value = { name: depot.photos.length ? `${depot.markdown.name} + ${depot.photos.length} image(s)` : depot.markdown.name, warnings };
}
onMounted(() => {
	if (props.initialFile && !editing) void loadFile(props.initialFile);
});

async function submit(event: Event) {
	error.value = '';
	busy.value = true;
	try {
		const membre = { ...form, slug: slug.value, blocs, photos: await blocPhotos.envoi(blocs) };
		const images = { cover: await photoRef.value!.envoi(), logo: await logoRef.value!.envoi() };
		const options = { deferred: isDeferredSubmit(event) };
		rememberOpenModule('membres');
		if (editing) emit('published', `Modification : ${form.nom}`, await membresApi.update(editing.slug, membre, images, options));
		else emit('published', `Membre : ${form.nom}`, await membresApi.create(membre, images, options));
	} catch (e) {
		if (e instanceof ApiError && e.status === 401) return sessionExpired();
		error.value = (e as Error).message;
	} finally {
		busy.value = false;
	}
}
</script>

<template>
	<FormHeader back="Tous les membres" :title="form.nom.trim() || (editing ? editing.nom || editing.slug : 'Nouveau membre')" :editing="Boolean(editing)" @back="emit('cancel')" />
	<form class="space-y-5" @submit.prevent="submit" @invalid.capture="onInvalid">
		<p v-if="error" class="alerte-erreur" role="alert">{{ error }}</p>
		<ChoixAdherent v-if="!editing" :deja-presents="props.adherentsPresents" @choix="choisirAdherent" @coordonnees="Object.assign(form, $event)" />
		<div v-if="imported && !editing" class="rounded-lg bg-primary/5 px-3 py-2 text-sm text-gray-700" role="status">
			<p>
				<i class="fa-solid fa-file-circle-check mr-1 text-primary" aria-hidden="true"></i>
				Formulaire rempli depuis <strong>{{ imported.name }}</strong> : vérifiez-le puis publiez.
			</p>
			<ul v-if="imported.warnings.length" class="mt-1 list-disc pl-5 text-xs text-amber-800">
				<li v-for="w in imported.warnings" :key="w">{{ w }}</li>
			</ul>
		</div>

		<div>
			<EditFileBar v-if="editing" :imported="imported" @download="downloadFile" @load="loadFile" />
			<FormTabs v-model="tab" :tabs="tabs" prefix="mbr" />

			<div v-show="tab === 'infos'" id="mbr-panel-infos" role="tabpanel" aria-labelledby="mbr-tab-infos" class="space-y-5">
				<div>
					<label for="mbr-nom" class="champ-libelle">Nom</label>
					<input id="mbr-nom" v-model="form.nom" type="text" required maxlength="120" placeholder="Structure ou personne" :class="inputClass" />
				</div>
				<div>
					<label for="mbr-accroche" class="champ-libelle">Accroche <span class="font-light text-gray-500">(facultatif)</span></label>
					<input id="mbr-accroche" v-model="form.accroche" type="text" maxlength="200" placeholder="Ex. Conseils aux entreprises" :class="inputClass" />
					<p class="champ-aide">Une phrase, sous le nom.</p>
				</div>
				<div v-if="props.groupes.length">
					<label for="mbr-groupe" class="champ-libelle">Groupe</label>
					<select id="mbr-groupe" v-model="form.groupe" :class="inputClass">
						<option value="">Sans groupe</option>
						<option v-for="g in props.groupes" :key="g.slug" :value="g.slug">{{ g.label }}</option>
					</select>
				</div>
				<div>
					<label for="mbr-slug" class="champ-libelle">Adresse de la fiche</label>
					<div class="mt-1 champ-groupe">
						<span>{{ MEMBRES_HREF }}/</span>
						<input
							id="mbr-slug"
							:value="slug"
							type="text"
							pattern="[a-z0-9]+(-[a-z0-9]+)*"
							:readonly="Boolean(editing)"
							:class="{ 'text-gray-500': editing }"
							@input="slugSaisi = ($event.target as HTMLInputElement).value"
						/>
					</div>
					<p v-if="!editing" class="champ-aide">Déduite du nom ; ne change plus après la création.</p>
				</div>
				<label class="flex w-fit items-center gap-2 text-sm text-gray-700">
					<input v-model="form.isPublish" type="checkbox" class="rounded border-gray-300" />
					Publié <span class="font-light text-gray-500">(décoché : brouillon, absent du site)</span>
				</label>
			</div>

			<div v-show="tab === 'coordonnees'" id="mbr-panel-coordonnees" role="tabpanel" aria-labelledby="mbr-tab-coordonnees" class="space-y-5">
				<p class="text-sm font-light text-gray-600">Tout est facultatif et visible par tout le monde : ne publiez que ce que le membre a accepté.</p>
				<div>
					<label for="mbr-contact" class="champ-libelle">Personne(s) à contacter</label>
					<input id="mbr-contact" v-model="form.contact" type="text" maxlength="120" placeholder="Prénom Nom" :class="inputClass" />
				</div>
				<div>
					<label for="mbr-adresse" class="champ-libelle">Adresse postale</label>
					<textarea id="mbr-adresse" v-model="form.adresse" rows="6" maxlength="300" :class="inputClass"></textarea>
				</div>
				<div>
					<label for="mbr-email" class="champ-libelle">E-mail</label>
					<input id="mbr-email" v-model="form.email" type="email" :class="inputClass" />
				</div>
				<div>
					<label for="mbr-telephone" class="champ-libelle">Téléphone</label>
					<input id="mbr-telephone" v-model="form.telephone" type="text" maxlength="120" placeholder="05 00 00 00 00 | 06 00 00 00 00" :class="inputClass" />
					<p class="champ-aide">Plusieurs numéros : séparez-les par « | ».</p>
				</div>
				<fieldset class="space-y-3 rounded-xl bg-gray-100 p-4">
					<legend class="sr-only">Sur la fiche détaillée</legend>
					<p class="text-xs font-light text-gray-500">Affichés sur la fiche détaillée seulement :</p>
					<div>
						<label for="mbr-site" class="champ-libelle">Site web</label>
						<input id="mbr-site" v-model="form.site" type="text" inputmode="url" placeholder="https://www.exemple.fr" :class="inputClass" />
					</div>
					<div v-for="r in SOCIAL_NETWORKS" :key="r.key">
						<label :for="`mbr-${r.key}`" class="champ-libelle"><i :class="[r.icon, 'mr-1']" aria-hidden="true"></i>{{ r.label }}</label>
						<input :id="`mbr-${r.key}`" v-model="form.reseaux[r.key]" type="text" inputmode="url" placeholder="https://…" :class="inputClass" />
					</div>
				</fieldset>
			</div>

			<div v-show="tab === 'images'" id="mbr-panel-images" role="tabpanel" aria-labelledby="mbr-tab-images" class="space-y-6">
				<ChampImage
					ref="photoRef"
					legend="Photo du haut de la carte"
					aide="Elle remplit tout le haut de la carte (bords recadrés). Sans photo, le logo prend sa place."
					:actuelle="editing?.cover ?? null"
					:url="editing?.coverUrl ?? null"
					ajustement="cover"
					@error="error = $event"
				/>
				<div>
					<label for="mbr-credit" class="champ-libelle">Crédit photo <span class="font-light text-gray-500">(facultatif)</span></label>
					<input id="mbr-credit" v-model="form.imageCredit" type="text" maxlength="120" placeholder="Photo : Prénom Nom" :class="inputClass" />
				</div>
				<ChampImage
					ref="logoRef"
					legend="Logo"
					aide="Affiché entier, en médaillon sur la photo. PNG transparent conseillé."
					:actuelle="editing?.logo ?? null"
					:url="editing?.logoUrl ?? null"
					ajustement="contain"
					@error="error = $event"
				/>
			</div>

			<div v-show="tab === 'fiche'" id="mbr-panel-fiche" role="tabpanel" aria-labelledby="mbr-tab-fiche" class="space-y-6">
				<fieldset>
					<legend class="champ-libelle">Informations complémentaires</legend>
					<p class="champ-aide">Horaires, spécialités, année d'adhésion… Un intitulé et un texte par ligne.</p>
					<ul class="mt-2 space-y-3">
						<li v-for="(info, i) in form.infos" :key="i" class="space-y-2 rounded-xl bg-gray-100 p-3">
							<div class="flex items-center gap-1">
								<input v-model="info.label" type="text" required maxlength="80" placeholder="Intitulé (ex. Horaires)" :aria-label="`Intitulé de l'information ${i + 1}`" class="champ min-w-0 flex-1" />
								<button type="button" :class="[iconButtonClass, 'text-gray-500']" :disabled="i === 0" aria-label="Monter" title="Monter" @click="moveInfo(i, -1)">
									<i class="fa-solid fa-arrow-up" aria-hidden="true"></i>
								</button>
								<button type="button" :class="[iconButtonClass, 'text-gray-500']" :disabled="i === form.infos.length - 1" aria-label="Descendre" title="Descendre" @click="moveInfo(i, 1)">
									<i class="fa-solid fa-arrow-down" aria-hidden="true"></i>
								</button>
								<button type="button" :class="[iconButtonClass, 'text-red-600']" aria-label="Retirer cette information" title="Retirer" @click="form.infos.splice(i, 1)">
									<i class="fa-solid fa-trash" aria-hidden="true"></i>
								</button>
							</div>
							<textarea v-model="info.valeur" rows="2" required maxlength="1000" :aria-label="`Texte de l'information ${i + 1}`" class="champ"></textarea>
						</li>
					</ul>
					<button type="button" class="bouton bouton-contour mt-3" :disabled="form.infos.length >= 20" @click="form.infos.push({ label: '', valeur: '' })">
						<i class="fa-solid fa-plus mr-1.5" aria-hidden="true"></i>Ajouter une information
					</button>
				</fieldset>
				<ChampTexte id="mbr-body" ref="texteRef" v-model="form.body" label="Présentation (Markdown, facultative)" :blocs="blocs" />
				<BlocsEditor :blocs="blocs" :body="form.body" @insert="texteRef?.insererBloc($event)" />
			</div>
		</div>

		<!-- Visible depuis tous les onglets : « Enregistrer et publier » ne met pas un brouillon en ligne. -->
		<div v-if="!form.isPublish" class="alerte-attention flex flex-wrap items-center gap-3" role="status">
			<span class="min-w-0 flex-1">Brouillon : même enregistrée, cette fiche reste absente du site.</span>
			<button type="button" class="bouton bouton-contour" @click="form.isPublish = true">Cocher « Publié »</button>
		</div>
		<div class="flex flex-wrap items-center gap-3 border-t border-gray-100 pt-4">
			<PublishButtons :label="editing ? 'Enregistrer et publier' : 'Créer et publier'" :busy="busy" :disabled="props.disabled" />
			<button type="button" class="text-sm text-gray-600 hover:underline" @click="emit('cancel')">Annuler</button>
		</div>
	</form>
</template>
