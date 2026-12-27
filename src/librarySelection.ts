export const originalLibrary = "blipiticev1";
export const selectionKey = "ice:library:active:v1";
const entryPrefix = "ice:library:restore:v1:";
const restored = /^blipiticerestore[a-f0-9]{32}$/;
type Library = { name: string; created: string };

function validDate(value: string | null): value is string {
  return (
    typeof value === "string" &&
    /^\d{4}-\d{2}-\d{2}T/.test(value) &&
    Number.isFinite(Date.parse(value))
  );
}

function registered(name: string) {
  return (
    name === originalLibrary ||
    (restored.test(name) && validDate(localStorage.getItem(entryPrefix + name)))
  );
}

export function selectedLibrary(): string {
  try {
    const name = localStorage.getItem(selectionKey);
    if (name && registered(name)) return name;
  } catch {
    // A private tab can block localStorage while still allowing IndexedDB.
  }
  return originalLibrary;
}

// All lazy-loaded screens in one tab must use the database opened at startup,
// even if a restore in another tab changes the pointer before the next route.
export const tabLibrary = selectedLibrary();

export function scopedKey(key: string, name = tabLibrary): string {
  if (name === originalLibrary) return key;
  if (!restored.test(name)) throw Error("Invalid library name.");
  return name + ":" + key;
}

export function listLibraries(): Library[] {
  const original = { name: originalLibrary, created: "" };
  const copies: Library[] = [];
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (!key?.startsWith(entryPrefix)) continue;
      const name = key.slice(entryPrefix.length);
      if (!restored.test(name)) continue;
      const created = localStorage.getItem(key);
      if (validDate(created)) copies.push({ name, created });
    }
  } catch {
    return [original];
  }
  copies.sort(
    (a, b) => Date.parse(b.created) - Date.parse(a.created) || a.name.localeCompare(b.name),
  );
  return [original, ...copies];
}

// Called only after verifying the staged copy. Separate keys let independent
// restores register without reading and replacing a shared array.
export function registerLibrary(name: string, created: string): void {
  if (!restored.test(name) || !validDate(created)) throw Error("Invalid restored library.");
  const key = entryPrefix + name;
  const prior = localStorage.getItem(key);
  if (prior === created) return;
  if (prior !== null) throw Error("This library name is already in use.");
  localStorage.setItem(key, created);
}

export function selectLibrary(name: string): void {
  if (!registered(name)) throw Error("This library is no longer available.");
  localStorage.setItem(selectionKey, name);
}
