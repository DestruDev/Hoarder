// Stores call notifyLocalWrite after changing synced data so sync can push it.
type Listener = () => void;

const listeners = new Set<Listener>();

export function onLocalWrite(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function notifyLocalWrite(): void {
  for (const listener of listeners) {
    listener();
  }
}

// Catalog rows aren't synced, so they have their own signal: background refreshes
// (like aired episode counts) call this so open screens reload the catalog.
const catalogListeners = new Set<Listener>();
let catalogVersion = 0;

export function onCatalogWrite(listener: Listener): () => void {
  catalogListeners.add(listener);
  return () => {
    catalogListeners.delete(listener);
  };
}

export function getCatalogVersion(): number {
  return catalogVersion;
}

export function notifyCatalogWrite(): void {
  catalogVersion += 1;
  for (const listener of catalogListeners) {
    listener();
  }
}
