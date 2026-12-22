import type { Design } from './types';

/** "bcrypt.checkpw" and "std::sort" belong to "bcrypt" and "std"; "@scope/name" stays whole. */
export function libraryOf(text: string): string {
  const name = text.trim();
  return /^(@[^/\s]+\/)?(?:(?!::)[^\s./(\\])+/.exec(name)?.[0] ?? name;
}

export interface Library {
  name: string;
  version: string;
  usedBy: { id: string; name: string; file: string }[];
}

/** Every library in the design, in alphabetical order. */
export function findLibraries(design: Design): Library[] {
  const files = new Map(design.files.map((f) => [f.id, f.name]));
  const found = new Map<string, Library>();
  for (const fn of design.functions) {
    for (const api of fn.apis) {
      const name = libraryOf(api.name);
      if (!name) continue;
      const library = found.get(name) ?? { name, version: '', usedBy: [] };
      found.set(name, library);
      library.version ||= api.version; // as typed, so that a field can hold a space
      if (!library.usedBy.some((f) => f.id === fn.id)) {
        library.usedBy.push({ id: fn.id, name: fn.name, file: files.get(fn.fileId)! });
      }
    }
  }
  return [...found.values()].sort((a, b) => a.name.localeCompare(b.name));
}

/** A project uses one version of a library, so every mention of it changes together. */
export function setVersion(design: Design, library: string, version: string): Design {
  const stale = (api: { name: string; version: string }) => libraryOf(api.name) === library && api.version !== version;
  if (!design.functions.some((f) => f.apis.some(stale))) return design;
  const updatedAt = new Date().toISOString();
  return {
    ...design,
    functions: design.functions.map((f) =>
      f.apis.some(stale) ? { ...f, updatedAt, apis: f.apis.map((a) => (stale(a) ? { ...a, version } : a)) } : f,
    ),
  };
}

/** After a name is typed: takes over the version that the rest of the design already uses. */
export function adoptVersion(design: Design, apiId: string): Design {
  const all = design.functions.flatMap((f) => f.apis);
  const api = all.find((a) => a.id === apiId);
  const library = libraryOf(api?.name ?? '');
  const known = library && all.find((a) => a.id !== apiId && a.version.trim() && libraryOf(a.name) === library);
  return known ? setVersion(design, library, known.version) : design;
}

export function librariesJson(project: string, design: Design): string {
  const libraries = findLibraries(design).map(({ name, version, usedBy }) => ({
    name,
    version: version.trim() || null,
    usedBy: usedBy.map((f) => `${f.file}: ${f.name}`),
  }));
  return `${JSON.stringify({ project, libraries }, null, 2)}\n`;
}
