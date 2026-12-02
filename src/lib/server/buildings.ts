import raw from './buildings.json';

// Campus buildings from the map (`bun run map:build`). STUDY_SPOT.Building must be one of
// these names: an app-enforced domain constraint, like the other rules in Phase 2 section 2.3.

export type Building = { name: string; x: number; y: number };

const seen = new Set<string>();
export const BUILDINGS: Building[] = (raw as { name: string; x: number; y: number; type: string }[])
	.filter((b) => b.name.length <= 50 && !seen.has(b.name) && seen.add(b.name))
	.map(({ name, x, y }) => ({ name, x, y }));

const names = new Set(BUILDINGS.map((b) => b.name));
export const isBuilding = (name: string) => names.has(name);
