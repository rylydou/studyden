// Campus map drawing that doesn't change from frame to frame: the ground and the buildings,
// drawn into tiles, and the selected building's inside view. It runs in a worker
// (`map-tiles.worker.ts`), so the page's thread only copies finished images to the screen.
import type { Tone } from '#lib/constants.ts';

export type Rings = number[][]; // flat [x0, y0, x1, y1, ...] per ring, in map units
export type Box = [number, number, number, number]; // minX, minY, maxX, maxY
export type Geo = {
	width: number;
	height: number;
	layers: Record<string, Rings[]>;
	buildings: { name: string | null; type: string; c: [number, number]; b: Box; rings: Rings }[];
};
type Feature = { rings: Rings; b: Box };

// One named building can have several footprints (wings, annexes): they act as one.
export type SceneBuilding = { name: string; rings: Rings[]; b: Box; c: [number, number]; area: number; minor: boolean };
export type Scene = {
	/** Bottom to top, ending with the unnamed structures. */
	ground: { features: Feature[]; fill: string; line: string | null }[];
	buildings: SceneBuilding[];
	bounds: Box;
};

// Map colors. The canvas can't read CSS variables cheaply, so they're spelled out here.
export const C = {
	// The ground is kept light and grey so the clickable (named) buildings, in sand with a
	// shadow, stand out. Unnamed structures can't be clicked and blend into the ground.
	bg: '#e9e8e3',
	campus: '#f3f2ee',
	grass: '#dcebd0',
	trees: '#cfe3bf',
	mulch: '#eceae2',
	ground: '#ecebe5',
	parking: '#e4e3df',
	parkingLine: '#d6d5d0',
	street: '#ffffff',
	streetLine: '#dddcd6',
	walk: '#fbfbf9',
	wall: '#dcdad3',
	other: '#e2e1dc',
	otherLine: '#d3d2cc',
	plain: '#dfddd6',
	plainLine: '#cdcbc3',
	building: '#d6bf97',
	buildingLine: '#8a714c',
	minor: '#e0d2b8',
	minorLine: '#a8936f',
	shadow: 'rgba(60, 45, 20, 0.2)',
	label: '#3a3225',
	labelMuted: '#6d6252',
	halo: 'rgba(250, 249, 246, 0.95)',
	// A selected building is drawn as if seen from inside: the map behind it fades
	// under a veil, and it gets a pale floor, a floor grid and thick inner walls.
	veil: 'rgba(240, 239, 235, 0.82)',
	floor: '#fbfaf6',
	floorGrid: 'rgba(60, 50, 35, 0.07)',
	innerShadow: 'rgba(40, 30, 15, 0.025)',
	gold: '#f1b82d',
	goldDark: '#a67c12',
	ink: '#1f1b14'
};
export const TONE_FILL: Record<Tone, string> = { success: '#86cf99', warning: '#f6ad6f', error: '#ee8787', neutral: '#b0bac8' };
export const TONE_LINE: Record<Tone, string> = { success: '#2f8a4a', warning: '#d9701f', error: '#c73a3a', neutral: '#66707f' };
const LAYERS: [string, string, string | null][] = [
	['campus', C.campus, null],
	['grass', C.grass, null],
	['trees', C.trees, null],
	['mulch', C.mulch, null],
	['ground', C.ground, null],
	['parking', C.parking, C.parkingLine],
	['streets', C.street, C.streetLine],
	['walks', C.walk, null],
	['walls', C.wall, null],
	['others', C.other, C.otherLine]
];
// The map ends at this box (map units), centered on the academic buildings: the
// downloaded streets run on for miles of city and highway. The camera can't leave it.
export const TRIM: Box = [-2150, -950, 5450, 4500];
const LINES_FROM_SCALE = 0.6; // outlines on the ground show from this zoom (CSS pixels per unit)

// ---- Tiles ------------------------------------------------------------------
// A tile is TILE device pixels square. Level L draws 2^(L/2) device pixels per map unit,
// so each level is √2 sharper than the one below, and the screen always shows a level
// at most √2 sharper than it needs (scaled down, never up).
export const TILE = 512;
export const tileScale = (level: number) => 2 ** (level / 2);
export const levelFor = (devicePxPerUnit: number) => Math.ceil(2 * Math.log2(devicePxPerUnit) - 1e-9);
export const tileSpan = (level: number) => TILE / tileScale(level); // in map units

export const boxesHit = (a: Box, b: Box) => a[0] <= b[2] && b[0] <= a[2] && a[1] <= b[3] && b[1] <= a[3];

function ringsBox(rings: Rings): Box {
	const b: Box = [Infinity, Infinity, -Infinity, -Infinity];
	for (const r of rings) {
		for (let i = 0; i < r.length; i += 2) {
			if (r[i] < b[0]) b[0] = r[i];
			if (r[i] > b[2]) b[2] = r[i];
			if (r[i + 1] < b[1]) b[1] = r[i + 1];
			if (r[i + 1] > b[3]) b[3] = r[i + 1];
		}
	}
	return b;
}

const union = (a: Box, b: Box): Box => [
	Math.min(a[0], b[0]),
	Math.min(a[1], b[1]),
	Math.max(a[2], b[2]),
	Math.max(a[3], b[3])
];

export function buildScene(g: Geo): Scene {
	const ground = LAYERS.map(([key, fill, line]) => ({
		features: g.layers[key].map((rings) => ({ rings, b: ringsBox(rings) })).filter((f) => boxesHit(f.b, TRIM)),
		fill,
		line
	}));
	const unnamed: Feature[] = [];
	ground.push({ features: unnamed, fill: C.plain, line: C.plainLine });
	const byName = new Map<string, SceneBuilding>();
	for (const f of g.buildings) {
		const minor = f.type !== 'MU BUILDINGS' && f.type !== 'MU GREEK';
		if (!f.name) {
			unnamed.push({ rings: f.rings, b: f.b });
			continue;
		}
		const area = (f.b[2] - f.b[0]) * (f.b[3] - f.b[1]);
		const b = byName.get(f.name);
		if (!b) {
			byName.set(f.name, { name: f.name, rings: [f.rings], b: [...f.b], c: f.c, area, minor });
		} else {
			b.rings.push(f.rings);
			b.b = [Math.min(b.b[0], f.b[0]), Math.min(b.b[1], f.b[1]), Math.max(b.b[2], f.b[2]), Math.max(b.b[3], f.b[3])];
			if (area > b.area) [b.c, b.area] = [f.c, area];
			b.minor &&= minor;
		}
	}
	const buildings = [...byName.values()];
	return { ground, buildings, bounds: buildings.reduce((a, b) => union(a, b.b), TRIM) };
}

/** A path from rings, skipping points closer than `tol` map units to the last one kept.
 * With `tol` under a device pixel this only drops detail no one could see (a gentle LOD). */
export function ringsPath(rings: Rings, tol = 0, p = new Path2D()) {
	const t2 = tol * tol;
	for (const r of rings) {
		const n = r.length;
		if (n < 6) continue;
		let [lx, ly] = [r[0], r[1]];
		p.moveTo(lx, ly);
		for (let i = 2; i < n - 2; i += 2) {
			const dx = r[i] - lx;
			const dy = r[i + 1] - ly;
			if (dx * dx + dy * dy < t2) continue;
			[lx, ly] = [r[i], r[i + 1]];
			p.lineTo(lx, ly);
		}
		p.lineTo(r[n - 2], r[n - 1]);
		p.closePath();
	}
	return p;
}

type Ctx = OffscreenCanvasRenderingContext2D;

/** Draws tile (level, i, j): the ground, then the named buildings with their shadows.
 * Only features that reach into the tile are drawn. `dpr` is device pixels per CSS pixel. */
export function drawTile(
	ctx: Ctx,
	scene: Scene,
	tones: Record<string, Tone>,
	dpr: number,
	level: number,
	i: number,
	j: number
) {
	const sc = tileScale(level);
	const span = tileSpan(level);
	const px = dpr / sc; // one CSS pixel, in map units
	const tol = 0.4 / sc; // under half a device pixel
	const pad = 4 * px; // outlines and shadows reach a little past a shape
	const box: Box = [i * span - pad, j * span - pad, (i + 1) * span + pad, (j + 1) * span + pad];
	ctx.setTransform(1, 0, 0, 1, 0, 0);
	ctx.fillStyle = C.bg;
	ctx.fillRect(0, 0, TILE, TILE);
	ctx.setTransform(sc, 0, 0, sc, -i * TILE, -j * TILE);
	ctx.lineJoin = 'round';
	ctx.lineWidth = px;

	ctx.save();
	ctx.beginPath();
	ctx.rect(TRIM[0], TRIM[1], TRIM[2] - TRIM[0], TRIM[3] - TRIM[1]);
	ctx.clip();
	for (const layer of scene.ground) {
		const p = new Path2D();
		let any = false;
		for (const f of layer.features) {
			if (!boxesHit(f.b, box)) continue;
			ringsPath(f.rings, tol, p);
			any = true;
		}
		if (!any) continue;
		ctx.fillStyle = layer.fill;
		ctx.fill(p);
		if (layer.line && sc / dpr > LINES_FROM_SCALE) {
			ctx.strokeStyle = layer.line;
			ctx.stroke(p);
		}
	}

	ctx.restore();

	const shown = scene.buildings.filter((b) => boxesHit(b.b, box));
	const paths = shown.map((b) => ringsPath(b.rings.flat()));
	// Clickable buildings cast a small shadow down and to the right.
	ctx.save();
	ctx.translate(1.5 * px, 2 * px);
	ctx.fillStyle = C.shadow;
	for (const p of paths) ctx.fill(p);
	ctx.restore();
	shown.forEach((b, k) => {
		const tone = tones[b.name];
		ctx.fillStyle = tone ? TONE_FILL[tone] : b.minor ? C.minor : C.building;
		ctx.strokeStyle = tone ? TONE_LINE[tone] : b.minor ? C.minorLine : C.buildingLine;
		ctx.lineWidth = (tone ? 2 : 1) * px;
		ctx.fill(paths[k]);
		ctx.stroke(paths[k]);
	});
}

/** Room around a building's inside view for its outer shadow, in CSS pixels. */
export const INSIDE_MARGIN = 40;

/** The selected building seen from inside, drawn at `sc` device pixels per map unit with
 * the map point (x0, y0) at the canvas's top left corner. Fully opaque: the map fades it in. */
export function drawInside(
	ctx: Ctx,
	b: SceneBuilding,
	tone: Tone | undefined,
	dpr: number,
	sc: number,
	x0: number,
	y0: number
) {
	const px = dpr / sc;
	const wall = tone ? TONE_LINE[tone] : C.ink;
	const paths = b.rings.map((r) => ringsPath(r));
	ctx.setTransform(sc, 0, 0, sc, -x0 * sc, -y0 * sc);
	ctx.lineJoin = 'round';
	// Lifted off the faded map by a soft outer shadow.
	ctx.shadowColor = 'rgba(30, 20, 5, 0.3)';
	ctx.shadowBlur = 18 * dpr;
	ctx.shadowOffsetY = 6 * dpr;
	ctx.fillStyle = C.floor;
	for (const p of paths) ctx.fill(p);
	ctx.shadowColor = 'transparent';
	// Grid lines every 10 ft or more, about 14 to 28 screen pixels apart.
	const step = 5 * 2 ** Math.max(0, Math.ceil(Math.log2((14 * px) / 5)));
	const grid = new Path2D();
	for (let x = Math.ceil(b.b[0] / step) * step; x < b.b[2]; x += step) (grid.moveTo(x, b.b[1]), grid.lineTo(x, b.b[3]));
	for (let y = Math.ceil(b.b[1] / step) * step; y < b.b[3]; y += step) (grid.moveTo(b.b[0], y), grid.lineTo(b.b[2], y));
	for (const p of paths) {
		ctx.save();
		ctx.clip(p);
		if (tone) {
			ctx.fillStyle = TONE_FILL[tone];
			ctx.globalAlpha = 0.3;
			ctx.fill(p);
			ctx.globalAlpha = 1;
		}
		ctx.strokeStyle = C.floorGrid;
		ctx.lineWidth = px;
		ctx.stroke(grid);
		// Thick walls with shading falling inward, clipped so only the inner half shows.
		// Stacked translucent strokes are cheaper than a blur and look the same.
		ctx.strokeStyle = C.innerShadow;
		for (let w = 50; w > 14; w -= 3) {
			ctx.lineWidth = w * px;
			ctx.stroke(p);
		}
		ctx.strokeStyle = wall;
		ctx.lineWidth = 14 * px;
		ctx.stroke(p);
		ctx.restore();
	}
	ctx.strokeStyle = wall;
	ctx.lineWidth = 1.5 * px;
	for (const p of paths) ctx.stroke(p);
}
