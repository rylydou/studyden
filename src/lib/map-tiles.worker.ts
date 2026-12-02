// Draws campus map tiles and the inside view of the selected building off the page's
// thread. The page sends the tiles it wants, most urgent first; each new list replaces
// the old one, so tiles the camera has already left are never drawn.
import type { Tone } from '#lib/constants.ts';
import { TILE, buildScene, drawInside, drawTile, type Box, type Scene } from '#lib/map-render.ts';

export type TileKey = `${number}/${number}/${number}`; // level/i/j
export type InsideJob = { id: number; name: string; sc: number; box: Box };
export type ToWorker =
	| { type: 'init'; url: string }
	| { type: 'config'; gen: number; dpr: number; tones: Record<string, Tone> }
	| { type: 'want'; tiles: TileKey[]; inside: InsideJob | null; evicted: TileKey[] };
export type FromWorker =
	| { type: 'tile'; key: TileKey; gen: number; image: ImageBitmap }
	| { type: 'inside'; job: InsideJob; gen: number; image: ImageBitmap };

const scope = self as unknown as {
	postMessage(message: FromWorker, transfer: Transferable[]): void;
	onmessage: ((e: MessageEvent<ToWorker>) => void) | null;
};

let scene: Scene | null = null;
let config = { gen: -1, dpr: 1, tones: {} as Record<string, Tone> };
let tiles: TileKey[] = [];
let inside: InsideJob | null = null;
let insideTaken = -1; // the page repeats a job until its image arrives: draw it once
const sent = new Set<TileKey>(); // drawn for the current `gen`, and still kept by the page
const canvas = new OffscreenCanvas(TILE, TILE);
const ctx = canvas.getContext('2d')!;

scope.onmessage = ({ data }) => {
	if (data.type === 'init') {
		fetch(data.url)
			.then((r) => r.json())
			.then((g) => {
				scene = buildScene(g);
				schedule();
			});
	} else if (data.type === 'config') {
		if (data.gen !== config.gen) sent.clear();
		config = data;
	} else {
		for (const key of data.evicted) sent.delete(key);
		tiles = data.tiles.filter((key) => !sent.has(key));
		inside = data.inside && data.inside.id > insideTaken ? data.inside : null;
	}
	schedule();
};

// One job per task, so a new list from the page is read between jobs.
const channel = new MessageChannel();
let scheduled = false;
channel.port1.onmessage = () => {
	scheduled = false;
	step();
};
function schedule() {
	if (!scheduled && scene && (inside || tiles.length)) {
		scheduled = true;
		channel.port2.postMessage(null);
	}
}

function step() {
	if (!scene) return;
	const { gen, dpr, tones } = config;
	if (inside) {
		const job = inside;
		inside = null;
		insideTaken = job.id;
		const b = scene.buildings.find((b) => b.name === job.name);
		if (b) {
			const w = Math.max(1, Math.ceil((job.box[2] - job.box[0]) * job.sc));
			const h = Math.max(1, Math.ceil((job.box[3] - job.box[1]) * job.sc));
			const c = new OffscreenCanvas(w, h);
			drawInside(c.getContext('2d')!, b, tones[b.name], dpr, job.sc, job.box[0], job.box[1]);
			const image = c.transferToImageBitmap();
			scope.postMessage({ type: 'inside', job, gen, image }, [image]);
		}
	} else {
		const key = tiles.shift()!;
		const [level, i, j] = key.split('/').map(Number);
		drawTile(ctx, scene, tones, dpr, level, i, j);
		const image = canvas.transferToImageBitmap();
		sent.add(key);
		scope.postMessage({ type: 'tile', key, gen, image }, [image]);
	}
	schedule();
}
