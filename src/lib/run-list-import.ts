import { fetchAnilistLists, planAnilistImport } from '@/lib/anilist-import';
import { getItems, importItems, upsertCatalogItems } from '@/lib/db';
import { planImport, type ImportPlan } from '@/lib/list-import';
import { fetchMalLists, lookupMalIds, malToImportEntries, type ImportProgress } from '@/lib/mal-import';

export type ImportSource = 'anilist' | 'mal';

export type ListImportResult = {
  added: number;
  alreadyInLibrary: number;
  unsupported: number;
  // Entries found on the source, before skipping anything.
  found: number;
};

// Writes a plan. Catalog rows are saved too (not as Explore chart rows), so
// imported titles have genres, synopses and detail pages offline, and count
// toward favorite genre. Sync then uploads the new items like any other edit.
async function applyPlan(plan: ImportPlan, found: number): Promise<ListImportResult> {
  if (plan.toAdd.length > 0) {
    await upsertCatalogItems(plan.toAdd.map((planned) => planned.catalog));
  }
  const added = await importItems(plan.toAdd.map((planned) => planned.item));
  return { added, alreadyInLibrary: plan.alreadyInLibrary, unsupported: plan.unsupported, found };
}

export async function runListImport(
  source: ImportSource,
  username: string,
  signal?: AbortSignal,
  onProgress?: ImportProgress,
): Promise<ListImportResult> {
  if (source === 'anilist') {
    onProgress?.('Loading your AniList…');
    const lists = await fetchAnilistLists(username, signal);
    onProgress?.('Adding titles…');
    return applyPlan(planAnilistImport(lists, await getItems()), lists.anime.length + lists.manga.length);
  }

  const lists = await fetchMalLists(username, signal, onProgress);
  const media = await lookupMalIds(lists, signal, onProgress);
  onProgress?.('Adding titles…');
  const entries = malToImportEntries(lists, media.anime, media.manga);
  return applyPlan(planImport(entries, await getItems()), entries.length);
}
