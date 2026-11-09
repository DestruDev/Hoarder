import { fetchAnilistLists, planAnilistImport } from '@/lib/anilist-import';
import { getItems, importItems, upsertCatalogItems } from '@/lib/db';

export type AnilistImportResult = {
  added: number;
  alreadyInLibrary: number;
  unsupported: number;
  // Entries found on AniList, before skipping anything.
  found: number;
};

// Fetches the user's AniList lists and adds what isn't in the library yet.
// Catalog rows are saved too (not as Explore chart rows), so imported titles
// have genres, synopses and detail pages offline, and count toward favorite
// genre. Sync then uploads the new items like any other edit.
export async function runAnilistImport(username: string, signal?: AbortSignal): Promise<AnilistImportResult> {
  const lists = await fetchAnilistLists(username, signal);
  const plan = planAnilistImport(lists, await getItems());

  if (plan.toAdd.length > 0) {
    await upsertCatalogItems(plan.toAdd.map((planned) => planned.catalog));
  }
  const added = await importItems(plan.toAdd.map((planned) => planned.item));

  return {
    added,
    alreadyInLibrary: plan.alreadyInLibrary,
    unsupported: plan.unsupported,
    found: lists.anime.length + lists.manga.length,
  };
}
