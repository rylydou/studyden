<script lang="ts" module>
	import type { Tone } from "#lib/constants.ts"
	import type { Box, Geo, Rings, SceneBuilding } from "#lib/map-render.ts"

	/** The STUDY_SPOT columns the map uses (one row of STUDY_SPOT_SUMMARY per spot). */
	export type MapSpot = {
		ID: number
		X: number
		Y: number
		Building: string
		Room_number: string | null
		Avg_busyness: number | null
		Avg_noise_level: number | null
		Num_of_seats: number | null
		Recent_reports: number
	}

	type View = { cx: number; cy: number; s: number } // map point at the canvas center, pixels per unit
	type Building = SceneBuilding & { paths: Path2D[] }

	const TONES: Tone[] = ["success", "warning", "error", "neutral"]
	const FONT = "600 12px ui-sans-serif, system-ui, sans-serif"
	const FONT_STRONG = "700 13px ui-sans-serif, system-ui, sans-serif"
	const MAX_SCALE = 40 // close enough to fit the smallest buildings (e.g. Memorial Union Tower)
	const DOTS_FROM_SCALE = 2.4 // show every spot's dot when zoomed in this far

	// The geometry is large (about 2 MB), so it's fetched once per page load.
	const GEO_URL = "/campus-map.json"
	let geoPromise: Promise<Geo> | null = null
	const loadGeo = () => (geoPromise ??= fetch(GEO_URL).then((r) => r.json()))

	function inRings(rings: Rings, x: number, y: number) {
		let inside = false
		for (const r of rings) {
			for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) {
				const [xi, yi, xj, yj] = [r[i], r[i + 1], r[j], r[j + 1]]
				if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside
			}
		}
		return inside
	}
</script>

<script lang="ts">
	import { goto } from "$app/navigation"
	import { page } from "$app/state"
	import { onMount, untrack } from "svelte"
	import Icon from "./Icon.svelte"
	import SpotStats from "./SpotStats.svelte"
	import { MAP_HEIGHT, MAP_WIDTH, TONE_LABELS, busyTone } from "#lib/constants.ts"
	import { spotName } from "#lib/format.ts"
	import { mapCamera, mapState } from "#lib/map-state.svelte.ts"
	import {
		C,
		INSIDE_MARGIN,
		TILE,
		TRIM,
		TONE_LINE,
		boxesHit,
		buildScene,
		levelFor,
		ringsPath,
		tileScale,
		tileSpan,
	} from "#lib/map-render.ts"
	import type { FromWorker, InsideJob, TileKey, ToWorker } from "#lib/map-tiles.worker.ts"

	type Props = {
		spots: MapSpot[]
		/** Screen space covered by floating UI, kept clear when fitting the view. */
		insets?: { top: number; right: number; bottom: number; left: number }
	}
	let { spots, insets = { top: 0, right: 0, bottom: 0, left: 0 } }: Props = $props()

	let canvas: HTMLCanvasElement | undefined = $state()
	let W = $state(0)
	let H = $state(0)
	let loaded = $state(false)
	// Always replaced, never changed in place, so it needn't be a deep proxy.
	let view: View = $state.raw({ cx: MAP_WIDTH / 2, cy: MAP_HEIGHT / 2, s: 0.25 })
	let ready = false

	let buildings: Building[] = $state.raw([])
	let home: Box = [0, 0, MAP_WIDTH, MAP_HEIGHT]
	let bounds: Box = [0, 0, MAP_WIDTH, MAP_HEIGHT] // everything there is to draw
	let worker: Worker | null = null

	onMount(() => {
		worker = new Worker(new URL("../map-tiles.worker.ts", import.meta.url), { type: "module" })
		worker.onmessage = onWorkerMessage
		send({ type: "init", url: new URL(GEO_URL, location.href).href })
		loadGeo().then((g) => {
			const scene = buildScene(g)
			buildings = scene.buildings.map((b) => ({ ...b, paths: b.rings.map((r) => ringsPath(r)) }))
			bounds = scene.bounds
			// "Home" view: the academic buildings, not the whole downloaded area.
			const main = buildings.filter((b) => !b.minor)
			home = [
				Math.min(...main.map((b) => b.b[0])),
				Math.min(...main.map((b) => b.b[1])),
				Math.max(...main.map((b) => b.b[2])),
				Math.max(...main.map((b) => b.b[3])),
			]
			loaded = true
		})
		mapCamera.overview = () => animateTo(overviewView())
		mapCamera.fitBuilding = (name) => {
			const b = buildings.find((b) => b.name === name)
			if (b) animateTo(buildingView(b))
		}
		mapCamera.focus = (x, y) => animateTo({ cx: x, cy: y, s: Math.max(view.s, 2.5) })
		return () => {
			cancelAnimationFrame(frame)
			worker?.terminate()
			worker = null
			clearTiles()
		}
	})

	// ---- Derived data -------------------------------------------------------
	const matchSet = $derived(mapState.matchIds ? new Set(mapState.matchIds) : null)
	const spotsByName = $derived(new Set(spots.map((s) => s.Building)))
	const shown = $derived(matchSet ? spots.filter((s) => matchSet.has(s.ID)) : spots)
	const spotsByBuilding = $derived.by(() => {
		const m = new Map<string, MapSpot[]>()
		for (const s of shown) m.set(s.Building, [...(m.get(s.Building) ?? []), s])
		return m
	})
	/** Average busyness over a building's spots that have reports (null if none do). */
	function buildingBusy(list: MapSpot[]) {
		const values = list.map((s) => s.Avg_busyness).filter((v): v is number => v !== null)
		return values.length ? values.reduce((a, v) => a + v, 0) / values.length : null
	}
	const buildingTone = $derived(
		new Map([...spotsByBuilding].map(([name, list]) => [name, busyTone(buildingBusy(list))])),
	)

	// ---- Camera -------------------------------------------------------------
	// The camera stays inside the drawn map (TRIM): zoomed all the way out, it just fills the window.
	const minScale = () => Math.max(W / (TRIM[2] - TRIM[0]), H / (TRIM[3] - TRIM[1]))
	const clampScale = (s: number) => Math.min(MAX_SCALE, Math.max(minScale(), s))
	function clampView(v: View): View {
		if (!W || !H) return v
		const s = clampScale(v.s)
		const [hw, hh] = [W / 2 / s, H / 2 / s]
		return {
			s,
			cx: Math.min(TRIM[2] - hw, Math.max(TRIM[0] + hw, v.cx)),
			cy: Math.min(TRIM[3] - hh, Math.max(TRIM[1] + hh, v.cy)),
		}
	}
	// A resized window can show past the edge: move back inside.
	$effect(() => {
		void [W, H]
		untrack(() => (view = clampView(view)))
	})
	const toScreen = (x: number, y: number, v = view): [number, number] => [
		(x - v.cx) * v.s + W / 2,
		(y - v.cy) * v.s + H / 2,
	]
	const toMap = (px: number, py: number): [number, number] => [
		(px - W / 2) / view.s + view.cx,
		(py - H / 2) / view.s + view.cy,
	]

	// ---- Fitting a box to the screen -----------------------------------------
	// The box fills as much of the window as it can, with PAD pixels of margin, without
	// going under the panel (`insets`) or any floating control (marked data-map-obstacle).
	type Rect = { l: number; t: number; r: number; b: number }
	const PAD = 16
	const LABEL_ROOM = 26 // the selected building's name is drawn just above it

	/** Floating controls over the map, in canvas pixels. */
	function obstacles(): Rect[] {
		if (!canvas) return []
		const root = canvas.getBoundingClientRect()
		return [...document.querySelectorAll("[data-map-obstacle]")]
			.map((el) => el.getBoundingClientRect())
			.filter((r) => r.width > 0 && r.height > 0)
			.map((r) => ({
				l: r.left - root.left,
				t: r.top - root.top,
				r: r.right - root.left,
				b: r.bottom - root.top,
			}))
	}

	/** The largest view of box `b` centered in `R` (with `top` pixels kept free above it). */
	function fitRect(b: Box, R: Rect, top: number): View {
		const s = Math.min(
			MAX_SCALE,
			Math.max(0.02, Math.min((R.r - R.l) / (b[2] - b[0]), (R.b - R.t - top) / (b[3] - b[1]))),
		)
		const midX = (R.l + R.r) / 2
		const midY = (R.t + top + R.b) / 2
		return {
			s,
			cx: (b[0] + b[2]) / 2 - (midX - W / 2) / s,
			cy: (b[1] + b[3]) / 2 - (midY - H / 2) / s,
		}
	}

	/** Fit in R; if the result lands under an obstacle, try R cut on each side of it and keep the biggest. */
	function fitAround(b: Box, R: Rect, obs: Rect[], top: number): View | null {
		if (R.r - R.l < 48 || R.b - R.t - top < 48) return null
		const v = fitRect(b, R, top)
		const [x0, y0] = toScreen(b[0], b[1], v)
		const [x1, y1] = toScreen(b[2], b[3], v)
		const hit = obs.find(
			(o) => o.l < x1 + PAD && x0 - PAD < o.r && o.t < y1 + PAD && y0 - top - PAD < o.b,
		)
		if (!hit) return v
		const rest = obs.filter((o) => o !== hit)
		let best: View | null = null
		for (const cut of [
			{ ...R, l: Math.max(R.l, hit.r + PAD) },
			{ ...R, r: Math.min(R.r, hit.l - PAD) },
			{ ...R, t: Math.max(R.t, hit.b + PAD) },
			{ ...R, b: Math.min(R.b, hit.t - PAD) },
		]) {
			const option = fitAround(b, cut, rest, top)
			if (option && (!best || option.s > best.s)) best = option
		}
		return best
	}

	function fit(b: Box, top = 0): View {
		const R = {
			l: insets.left + PAD,
			t: insets.top + PAD,
			r: W - insets.right - PAD,
			b: H - insets.bottom - PAD,
		}
		return fitAround(b, R, obstacles(), top) ?? fitRect(b, R, top)
	}

	/** Start view: every building that has a study spot. */
	function overviewView() {
		const boxes = buildings.filter((b) => spotsByName.has(b.name)).map((b) => b.b)
		if (!boxes.length) return fit(home)
		return fit([
			Math.min(...boxes.map((b) => b[0])),
			Math.min(...boxes.map((b) => b[1])),
			Math.max(...boxes.map((b) => b[2])),
			Math.max(...boxes.map((b) => b[3])),
		])
	}
	const buildingView = (b: Building) => fit(b.b, LABEL_ROOM)

	// Camera motion runs inside the draw frame (see `tick`), so the canvas and the
	// floating UI that follows it move together. A motion returns false once it's done.
	let motion: ((now: number) => boolean) | null = null
	let flight: View | null = null // where an `animateTo` motion ends
	const reducedMotion = () => matchMedia("(prefers-reduced-motion: reduce)").matches

	/** Fly to `target` on the smooth zoom-and-pan path of van Wijk and Nuij (as in d3-zoom),
	 * so zooming and panning stay in step: the view zooms out a little to travel far. */
	function animateTo(to: View) {
		const target = clampView(to)
		if (reducedMotion()) {
			stopMotion()
			view = target
			return
		}
		const path = zoomPath(view, target)
		const ms = Math.min(1000, Math.max(300, path.length * 450))
		let start = -1
		flight = target
		motion = (now) => {
			if (start < 0) start = now
			const k = Math.min(1, (now - start) / ms)
			view = k < 1 ? clampView(path.at(k < 0.5 ? 4 * k ** 3 : 1 - (-2 * k + 2) ** 3 / 2)) : target
			return k < 1
		}
		requestDraw()
	}

	const RHO = 1.4 // how much a long flight zooms out on the way
	function zoomPath(a: View, b: View) {
		// Views as [center, width of the canvas in map units].
		const [w0, w1] = [W / a.s, W / b.s]
		const [dx, dy] = [b.cx - a.cx, b.cy - a.cy]
		const d = Math.hypot(dx, dy)
		const toView = (u: number, w: number): View => ({
			cx: a.cx + u * dx,
			cy: a.cy + u * dy,
			s: W / w,
		})
		if (d < 1e-6 * w0) {
			const S = Math.log(w1 / w0) / RHO
			return { length: Math.abs(S), at: (t: number) => toView(t, w0 * Math.exp(RHO * t * S)) }
		}
		const r2 = RHO * RHO
		const b0 = (w1 * w1 - w0 * w0 + r2 * r2 * d * d) / (2 * w0 * r2 * d)
		const b1 = (w1 * w1 - w0 * w0 - r2 * r2 * d * d) / (2 * w1 * r2 * d)
		const r0 = Math.log(Math.sqrt(b0 * b0 + 1) - b0)
		const S = (Math.log(Math.sqrt(b1 * b1 + 1) - b1) - r0) / RHO
		return {
			length: S,
			at: (t: number) => {
				const r = RHO * t * S + r0
				const u = (w0 / (r2 * d)) * (Math.cosh(r0) * Math.tanh(r) - Math.sinh(r0))
				return toView(u, (w0 * Math.cosh(r0)) / Math.cosh(r))
			},
		}
	}

	function zoomAt(factor: number, px: number, py: number) {
		const [mx, my] = toMap(px, py)
		const s = clampScale(view.s * factor)
		view = clampView({ s, cx: mx - (px - W / 2) / s, cy: my - (py - H / 2) / s })
		if (factor < 1) deselectIfZoomedOut()
	}

	/** Zoomed out by hand to near the overview (or all the way), the selected building is let go.
	 * Only the home page's `building` filter: elsewhere the building belongs to the page's spot. */
	function deselectIfZoomedOut() {
		if (!mapState.selected || page.url.pathname !== "/" || !page.url.searchParams.has("building"))
			return
		if (view.s > Math.max(minScale(), clampView(overviewView()).s) * 4) return
		mapState.selected = null
		menu = null
		goto(homeUrl(null), { reset: false })
	}

	/** Mouse wheel and the zoom buttons: ease toward a target scale, about a fixed point.
	 * Steps that arrive while it's moving add up instead of restarting it. */
	let wheel: { s: number; px: number; py: number } | null = null
	function smoothZoom(factor: number, px: number, py: number) {
		if (reducedMotion()) return zoomAt(factor, px, py)
		const s = clampScale((wheel && motion === wheelMotion ? wheel.s : view.s) * factor)
		wheel = { s, px, py }
		motion = wheelMotion
		flight = null
		requestDraw()
	}
	let last = 0
	function wheelMotion(now: number) {
		const dt = last ? Math.min(50, now - last) : 16
		last = now
		if (!wheel) return false
		const k = 1 - Math.exp(-dt / 70)
		const done = Math.abs(Math.log(wheel.s / view.s)) < 0.002
		zoomAt(done ? wheel.s / view.s : (wheel.s / view.s) ** k, wheel.px, wheel.py)
		if (done) last = 0
		return !done
	}
	const stopMotion = () => {
		motion = null
		flight = null
		last = 0
	}
	const zoomButton = (factor: number) => smoothZoom(factor, W / 2, H / 2)

	// First view once the map and its size are known. Later, follow the selected building.
	$effect(() => {
		if (!loaded || !W || !H || ready) return
		ready = true
		const sel = untrack(() => mapState.selected)
		const b = sel && buildings.find((b) => b.name === sel)
		view = clampView(b ? buildingView(b) : overviewView())
	})
	$effect(() => {
		const sel = mapState.selected
		if (!loaded || !sel) return
		untrack(() => ready && mapCamera.fitBuilding(sel))
	})

	// ---- Drawing ------------------------------------------------------------
	let frame = 0
	function requestDraw() {
		if (!frame) frame = requestAnimationFrame(tick)
	}
	function tick(now: number) {
		frame = 0
		if (motion && !motion(now)) stopMotion()
		const fading = stepFocus(now)
		draw()
		if (motion || fading || tilesFading) requestDraw()
	}

	// How far the selected building's inside view has faded in (0 to 1). It stays on while
	// one building replaces another, and fades out (keeping the last name) on deselect.
	let focus = { name: null as string | null, t: 0, last: 0 }
	const FADE_MS = 260
	function stepFocus(now: number) {
		const target = mapState.selected ? 1 : 0
		if (mapState.selected) focus.name = mapState.selected
		if (focus.t === target) return false
		const dt = focus.last ? now - focus.last : 16
		const step = reducedMotion() ? 1 : Math.min(50, dt) / FADE_MS
		focus.t = target ? Math.min(1, focus.t + step) : Math.max(0, focus.t - step)
		focus.last = focus.t === target ? 0 : now
		if (!focus.t) focus.name = null
		return focus.t !== target
	}
	$effect(() => {
		// Redraw when anything drawn changes.
		void [view, W, H, loaded, buildings, shown, buildingTone, hoverKey, menu]
		void [
			mapState.selected,
			mapState.focusSpot,
			mapState.hoverSpot,
			mapState.picked,
			mapState.picking,
		]
		requestDraw()
	})

	// The view counts as settled once it has stayed put for a moment. Only then is the
	// inside view redrawn at the exact zoom (while moving, a scaled copy is close enough).
	let settled = false
	let settleTimer: ReturnType<typeof setTimeout> | undefined
	$effect(() => {
		void view
		settled = false
		clearTimeout(settleTimer)
		settleTimer = setTimeout(() => {
			settled = true
			requestDraw()
		}, 150)
		return () => clearTimeout(settleTimer)
	})

	function dotsToDraw() {
		const always = new Set([mapState.focusSpot, mapState.hoverSpot])
		return spots.filter(
			(s) =>
				always.has(s.ID) ||
				((!matchSet || matchSet.has(s.ID)) &&
					(s.Building === mapState.selected || view.s >= DOTS_FROM_SCALE)),
		)
	}

	const textWidths = new Map<string, number>()
	function measure(ctx: CanvasRenderingContext2D, text: string, font: string) {
		const key = font + text
		let w = textWidths.get(key)
		if (w === undefined) {
			ctx.font = font
			w = ctx.measureText(text).width
			textWidths.set(key, w)
		}
		return w
	}

	// ---- Tiles --------------------------------------------------------------
	// The ground and the buildings don't change as the camera moves, so the worker draws
	// them once into tiles and each frame only copies tiles to the screen. A tile that
	// arrives after its spot came into view fades in, over what nearby zoom levels have
	// of that spot (or the plain background): never a far blurrier level's blocks.
	type Tile = { image: ImageBitmap; gen: number; used: number; born: number }
	const TILE_FADE_MS = 200
	let missing = new Set<TileKey>() // on screen last frame, with no tile yet
	let tilesFading = false
	let shownLevel: number | null = null // the level the screen showed last frame
	const tiles = new Map<TileKey, Tile>()
	let gen = 0 // bumped when what tiles show changes (building colors, pixel ratio)
	let tileDpr = 0
	let tones: Record<string, Tone> = {}
	let tonesKey = ""
	let frameNo = 0
	let want: TileKey[] = []
	let evicted: TileKey[] = []
	let lastWant = ""

	function send(message: ToWorker) {
		worker?.postMessage(message)
	}
	function configure() {
		gen++
		send({ type: "config", gen, dpr: tileDpr, tones })
		lastWant = ""
		requestDraw()
	}
	$effect(() => {
		const next = Object.fromEntries(buildingTone)
		const key = JSON.stringify(next)
		if (key === tonesKey) return
		;[tones, tonesKey] = [next, key]
		untrack(configure)
	})

	function onWorkerMessage({ data }: MessageEvent<FromWorker>) {
		if (data.type === "tile") {
			const old = tiles.get(data.key)
			if (old && old.gen > data.gen) return data.image.close()
			old?.image.close()
			// A redrawn tile (new colors) just swaps in. So does one drawn ahead of time.
			const born = !old && missing.has(data.key) && !reducedMotion() ? performance.now() : 0
			tiles.set(data.key, {
				image: data.image,
				gen: data.gen,
				used: frameNo,
				born: old?.born ?? born,
			})
		} else {
			if (data.job.id !== insidePending?.id) return data.image.close()
			inside?.image.close()
			inside = { job: data.job, gen: data.gen, image: data.image }
			insidePending = null
		}
		requestDraw()
	}

	function clearTiles() {
		for (const t of tiles.values()) t.image.close()
		tiles.clear()
		inside?.image.close()
		inside = null
	}

	/** Base level: the whole map in about two tiles across. Always kept, as the last fallback. */
	const baseLevel = () =>
		Math.floor(2 * Math.log2((2 * TILE) / Math.max(bounds[2] - bounds[0], bounds[3] - bounds[1])))
	const screenBox = (v: View): Box => [
		v.cx - W / 2 / v.s,
		v.cy - H / 2 / v.s,
		v.cx + W / 2 / v.s,
		v.cy + H / 2 / v.s,
	]
	const overlap = (a: Box, b: Box): Box | null =>
		boxesHit(a, b)
			? [Math.max(a[0], b[0]), Math.max(a[1], b[1]), Math.min(a[2], b[2]), Math.min(a[3], b[3])]
			: null

	/** The tiles at `level` that cover `area` (within the map), nearest the area's center first. */
	function tilesIn(level: number, area: Box) {
		const a = overlap(area, bounds)
		if (!a) return []
		const span = tileSpan(level)
		const [i0, j0, i1, j1] = a.map((v) => Math.floor(v / span))
		const [mi, mj] = [(a[0] + a[2]) / 2 / span - 0.5, (a[1] + a[3]) / 2 / span - 0.5]
		const out: { key: TileKey; i: number; j: number; d: number }[] = []
		for (let j = j0; j <= j1; j++)
			for (let i = i0; i <= i1; i++)
				out.push({ key: `${level}/${i}/${j}`, i, j, d: (i - mi) ** 2 + (j - mj) ** 2 })
		return out.sort((a, b) => a.d - b.d)
	}

	/** Copies (part of) an image of map box `box`, drawn at `sc` device pixels per unit, to the
	 * screen. Edges are rounded to whole device pixels, so neighboring tiles meet without seams. */
	function blit(
		ctx: CanvasRenderingContext2D,
		image: CanvasImageSource | null,
		box: Box,
		sc: number,
		clip: Box | null,
		dpr: number,
	) {
		const part = clip ? overlap(box, clip) : box
		if (!part) return
		const sd = view.s * dpr
		const [ox, oy] = [(W / 2) * dpr - view.cx * sd, (H / 2) * dpr - view.cy * sd]
		const x0 = Math.round(part[0] * sd + ox)
		const y0 = Math.round(part[1] * sd + oy)
		const x1 = Math.round(part[2] * sd + ox)
		const y1 = Math.round(part[3] * sd + oy)
		if (x1 <= x0 || y1 <= y0) return
		if (!image) {
			ctx.fillStyle = C.bg
			return ctx.fillRect(x0, y0, x1 - x0, y1 - y0)
		}
		const [sx, sy] = [(part[0] - box[0]) * sc, (part[1] - box[1]) * sc]
		ctx.drawImage(
			image,
			sx,
			sy,
			(part[2] - part[0]) * sc,
			(part[3] - part[1]) * sc,
			x0,
			y0,
			x1 - x0,
			y1 - y0,
		)
	}

	function tileBox(level: number, i: number, j: number): Box {
		const span = tileSpan(level)
		return [i * span, j * span, (i + 1) * span, (j + 1) * span]
	}

	function drawTiles(ctx: CanvasRenderingContext2D, dpr: number) {
		frameNo++
		want = []
		const wanted = new Set<TileKey>()
		const base = baseLevel()
		const top = levelFor(MAX_SCALE * dpr)
		const clampLevel = (l: number) => Math.min(top, Math.max(base, l))
		// While the camera moves, the tiles on screen are scaled rather than swapped for a
		// sharper or blurrier set at every √2 step: that only happens once they'd be scaled
		// too far (up by 1.4×, or down by 2×), or when the view settles.
		const ideal = clampLevel(levelFor(view.s * dpr))
		const k = shownLevel === null ? 0 : tileScale(shownLevel) / (view.s * dpr)
		const keep =
			!settled && shownLevel !== null && shownLevel === clampLevel(shownLevel) && k >= 0.7 && k <= 2
		const level = keep ? shownLevel! : ideal
		shownLevel = level
		const use = (key: TileKey) => {
			const t = tiles.get(key)
			if (t) t.used = frameNo
			if ((!t || t.gen !== gen) && !wanted.has(key)) {
				wanted.add(key)
				want.push(key)
			}
			return t
		}
		// The base level comes first: it's small, and the zoomed-out views fall back to it.
		for (const { key } of tilesIn(base, bounds)) use(key)

		const screen = screenBox(view)
		// A stand-in for a tile that isn't ready: one nearby level that has the whole spot,
		// sharper first. Only one, so no part of the screen is painted more than twice.
		const standIns = [level + 1, level - 1, level + 2, level - 2, level - 3, level - 4].filter(
			(l) => l >= base && l <= top,
		)
		const standIn = (box: Box) => {
			for (const l of standIns) {
				const parts = tilesIn(l, box).map((f) => [f, tiles.get(f.key)] as const)
				if (!parts.every(([, t]) => t)) continue
				for (const [f, t] of parts)
					blit(ctx, t!.image, tileBox(l, f.i, f.j), tileScale(l), box, dpr)
				return
			}
			blit(ctx, null, box, 0, null, dpr) // the background, until the tile fades in
		}
		const now = performance.now()
		const nextMissing = new Set<TileKey>()
		tilesFading = false
		for (const { key, i, j } of tilesIn(level, screen)) {
			const box = tileBox(level, i, j)
			const t = use(key)
			const alpha = t ? Math.min(1, (now - t.born) / TILE_FADE_MS) : 0
			if (alpha < 1) {
				if (!t) nextMissing.add(key)
				standIn(box)
			}
			if (t) {
				ctx.globalAlpha = alpha
				blit(ctx, t.image, box, tileScale(level), null, dpr)
				ctx.globalAlpha = 1
				tilesFading ||= alpha < 1
			}
		}
		missing = nextMissing

		// Get ready for where the camera is likely to go next: the destination of a flight,
		// and, once the view is still, a tile's width around the screen and one level out.
		// (While it moves, the tiles it passes are soon left behind: not worth drawing.)
		if (flight)
			for (const { key } of tilesIn(clampLevel(levelFor(flight.s * dpr)), screenBox(flight)))
				use(key)
		if (settled) {
			const pad = tileSpan(level)
			const around: Box = [screen[0] - pad, screen[1] - pad, screen[2] + pad, screen[3] + pad]
			for (const { key } of tilesIn(level, around)) use(key)
			if (level > base) for (const { key } of tilesIn(level - 1, around)) use(key)
		}
		evict(base)
	}

	/** Keeps the cache to a few screens of tiles, dropping the ones used longest ago. */
	function evict(base: number) {
		const across =
			Math.ceil((W * devicePixelRatio) / TILE + 1) * Math.ceil((H * devicePixelRatio) / TILE + 1)
		const limit = Math.max(48, 4 * across)
		if (tiles.size <= limit) return
		const old = [...tiles]
			.filter(([key, t]) => t.used !== frameNo && !key.startsWith(`${base}/`))
			.sort((a, b) => a[1].used - b[1].used)
		for (const [key, t] of old.slice(0, tiles.size - limit)) {
			t.image.close()
			tiles.delete(key)
			evicted.push(key)
		}
	}

	function sendWant() {
		const job = insidePending
		const sig = want.join() + "|" + (job?.id ?? "")
		if (sig === lastWant && !evicted.length) return
		lastWant = sig
		send({ type: "want", tiles: want, inside: job, evicted })
		evicted = []
	}

	// ---- The inside view --------------------------------------------------------
	// Drawn by the worker for the building and zoom the camera is heading to, then faded in
	// as an image. It's redrawn when the zoom has changed a lot, or settled somewhere new.
	let inside: { job: InsideJob; gen: number; image: ImageBitmap } | null = null
	let insidePending: InsideJob | null = null
	let insideId = 0

	function updateInside(b: Building, dpr: number) {
		const v = flight ?? view
		const sc = v.s * dpr
		const m = INSIDE_MARGIN / v.s
		const area: Box = [b.b[0] - m, b.b[1] - m, b.b[2] + m, b.b[3] + m]
		const screen = screenBox(v)
		const needed = overlap(area, screen)
		if (!needed) return
		const cur = inside?.job.name === b.name && inside.gen === gen ? inside.job : null
		if (cur) {
			const off = Math.abs(Math.log2(sc / cur.sc))
			const sharp = flight || settled ? off < 0.01 : off <= 0.5
			const covered =
				cur.box[0] <= needed[0] &&
				cur.box[1] <= needed[1] &&
				cur.box[2] >= needed[2] &&
				cur.box[3] >= needed[3]
			if (sharp && covered) return
		}
		if (insidePending?.name === b.name) return // one at a time
		// A tile's width of room around the screen, so a little panning doesn't need a redraw.
		const pad = TILE / sc
		const box = overlap(area, [screen[0] - pad, screen[1] - pad, screen[2] + pad, screen[3] + pad])!
		insidePending = { id: ++insideId, name: b.name, sc, box }
	}

	// ---- Sprites ------------------------------------------------------------
	// Labels, dots and pins are drawn once each (with their halo or shadow) and stamped.
	type Sprite = { image: OffscreenCanvas; ax: number; ay: number } // anchor, in CSS pixels
	const sprites = new Map<string, Sprite>()
	function sprite(
		key: string,
		w: number,
		h: number,
		ax: number,
		ay: number,
		dpr: number,
		paint: (c: OffscreenCanvasRenderingContext2D) => void,
	) {
		let s = sprites.get(key)
		if (!s) {
			const image = new OffscreenCanvas(Math.ceil(w * dpr), Math.ceil(h * dpr))
			const c = image.getContext("2d")!
			c.setTransform(dpr, 0, 0, dpr, ax * dpr, ay * dpr)
			paint(c)
			s = { image, ax, ay }
			sprites.set(key, s)
		}
		return s
	}
	/** Draws a sprite with its anchor at screen point (x, y), on whole device pixels. */
	function stamp(ctx: CanvasRenderingContext2D, s: Sprite, x: number, y: number, dpr: number) {
		ctx.drawImage(s.image, Math.round((x - s.ax) * dpr), Math.round((y - s.ay) * dpr))
	}

	function draw() {
		const ctx = canvas?.getContext("2d", { alpha: false })
		if (!ctx || !canvas || !W || !H) return
		const dpr = window.devicePixelRatio || 1
		if (canvas.width !== Math.round(W * dpr) || canvas.height !== Math.round(H * dpr)) {
			canvas.width = Math.round(W * dpr)
			canvas.height = Math.round(H * dpr)
		}
		if (dpr !== tileDpr) {
			tileDpr = dpr
			sprites.clear()
			configure()
		}
		ctx.setTransform(1, 0, 0, 1, 0, 0)
		// The tiles cover the map, so the background only needs painting off its edges.
		const screen = screenBox(view)
		const offMap =
			screen[0] < bounds[0] ||
			screen[1] < bounds[1] ||
			screen[2] > bounds[2] ||
			screen[3] > bounds[3]
		if (!loaded || offMap) {
			ctx.fillStyle = C.bg
			ctx.fillRect(0, 0, canvas.width, canvas.height)
		}
		if (!loaded) return

		drawTiles(ctx, dpr)

		const insideB = focus.name ? buildings.find((b) => b.name === focus.name) : null
		if (insideB && focus.t > 0) {
			ctx.globalAlpha = focus.t
			ctx.fillStyle = C.veil
			ctx.fillRect(0, 0, canvas.width, canvas.height)
			updateInside(insideB, dpr)
			if (inside?.job.name === insideB.name)
				blit(ctx, inside.image, inside.job.box, inside.job.sc, null, dpr)
			ctx.globalAlpha = 1
		}
		sendWant()

		// The hovered building gets a thin dark outline.
		const hoveredName = hover?.kind === "building" ? hover.name : null
		const hovered = hoveredName !== focus.name && buildings.find((b) => b.name === hoveredName)
		if (hovered) {
			const s = view.s
			ctx.setTransform(
				dpr * s,
				0,
				0,
				dpr * s,
				dpr * (W / 2 - view.cx * s),
				dpr * (H / 2 - view.cy * s),
			)
			ctx.lineJoin = "round"
			ctx.strokeStyle = "rgba(31, 27, 20, 0.55)"
			ctx.lineWidth = 2 / s
			for (const p of hovered.paths) ctx.stroke(p)
			ctx.setTransform(1, 0, 0, 1, 0, 0)
		}

		// Everything below is in screen pixels, so it stays the same size at any zoom.
		drawLabels(ctx, dpr)
		drawDots(ctx, dpr)
		// The selected spot is a pin in its busyness color; a dropped pin (new spot, menu) is gold.
		const focused =
			mapState.focusSpot !== null ? spots.find((s) => s.ID === mapState.focusSpot) : null
		if (focused)
			drawPin(
				ctx,
				dpr,
				...toScreen(focused.X, focused.Y),
				TONE_LINE[busyTone(focused.Avg_busyness)],
			)
		if (mapState.picking && mapState.picked)
			drawPin(ctx, dpr, ...toScreen(mapState.picked.x, mapState.picked.y))
		else if (menu) drawPin(ctx, dpr, ...toScreen(menu.x, menu.y))
	}

	const rank = (b: Building) =>
		(b.name === mapState.selected ? 1e12 : 0) + (spotsByBuilding.has(b.name) ? 1e9 : 0) + b.area
	const labelOrder = $derived([...buildings].sort((a, b) => rank(b) - rank(a)))

	function drawLabels(ctx: CanvasRenderingContext2D, dpr: number) {
		const placed: Box[] = []
		for (const b of labelOrder) {
			const selected = b.name === mapState.selected
			const hasSpots = spotsByBuilding.has(b.name)
			const bw = (b.b[2] - b.b[0]) * view.s
			const bh = (b.b[3] - b.b[1]) * view.s
			if (!selected && !hasSpots && (b.minor || bw < 70 || bh < 22)) continue
			const strong = selected || hasSpots
			const font = strong ? FONT_STRONG : FONT
			const w = measure(ctx, b.name, font)
			// The selected building's name sits above it, clear of its spot dots.
			let [x, y] = toScreen(b.c[0], b.c[1])
			if (selected) y = toScreen(0, b.b[1])[1] - 14
			if (x < -w || x > W + w || y < -20 || y > H + 20) continue
			const box: Box = [x - w / 2 - 4, y - 9, x + w / 2 + 4, y + 9]
			if (placed.some((p) => p[0] < box[2] && box[0] < p[2] && p[1] < box[3] && box[1] < p[3]))
				continue
			placed.push(box)
			const label = sprite(
				`label ${font} ${strong} ${b.name}`,
				w + 8,
				24,
				w / 2 + 4,
				12,
				dpr,
				(c) => {
					c.font = font
					c.textAlign = "center"
					c.textBaseline = "middle"
					c.lineJoin = "round"
					c.strokeStyle = C.halo
					c.lineWidth = 4
					c.strokeText(b.name, 0, 0)
					c.fillStyle = strong ? C.label : C.labelMuted
					c.fillText(b.name, 0, 0)
				},
			)
			ctx.globalAlpha = selected ? 1 : 1 - 0.6 * focus.t
			stamp(ctx, label, x, y, dpr)
		}
		ctx.globalAlpha = 1
	}

	function drawDots(ctx: CanvasRenderingContext2D, dpr: number) {
		const lit = new Set([mapState.hoverSpot, hover?.kind === "spot" ? hover.id : null])
		const dots = dotsToDraw()
			.filter((s) => s.ID !== mapState.focusSpot) // drawn as a pin
			.sort((a, b) => Number(lit.has(a.ID)) - Number(lit.has(b.ID)))
		for (const spot of dots) {
			const big = lit.has(spot.ID)
			const color = TONE_LINE[busyTone(spot.Avg_busyness)]
			const dot = sprite(`dot ${color} ${big}`, 40, 40, 20, 20, dpr, (c) => {
				c.beginPath()
				c.arc(0, 0, big ? 9 : 7, 0, Math.PI * 2)
				c.fillStyle = color
				c.shadowColor = "rgba(0,0,0,0.25)"
				c.shadowBlur = 4
				c.fill()
				c.shadowColor = "transparent"
				c.lineWidth = 2.5
				c.strokeStyle = "#fff"
				c.stroke()
				if (big) {
					c.beginPath()
					c.arc(0, 0, 14, 0, Math.PI * 2)
					c.strokeStyle = C.gold
					c.stroke()
				}
			})
			ctx.globalAlpha = big || spot.Building === focus.name ? 1 : 1 - 0.55 * focus.t
			stamp(ctx, dot, ...toScreen(spot.X, spot.Y), dpr)
		}
		ctx.globalAlpha = 1
	}

	const PIN_HEAD = 24 // the pin's round head is this far above its point, radius 13
	function drawPin(
		ctx: CanvasRenderingContext2D,
		dpr: number,
		x: number,
		y: number,
		fill = C.gold,
	) {
		const pin = sprite(`pin ${fill}`, 48, 60, 24, 48, dpr, (c) => {
			c.beginPath()
			c.moveTo(0, 0)
			c.bezierCurveTo(-4, -10, -13, -15, -13, -24)
			c.arc(0, -PIN_HEAD, 13, Math.PI, 0)
			c.bezierCurveTo(13, -15, 4, -10, 0, 0)
			c.closePath()
			c.shadowColor = "rgba(0,0,0,0.3)"
			c.shadowBlur = 6
			c.fillStyle = fill
			c.fill()
			c.shadowColor = "transparent"
			c.lineWidth = 2
			c.strokeStyle = "#1f1b14"
			c.stroke()
			c.beginPath()
			c.arc(0, -PIN_HEAD, 4.5, 0, Math.PI * 2)
			c.fillStyle = fill === C.gold ? C.ink : "#ffffff"
			c.fill()
		})
		stamp(ctx, pin, x, y, dpr)
	}

	// ---- Hit testing --------------------------------------------------------
	function spotAt(px: number, py: number) {
		const focused = spots.find((s) => s.ID === mapState.focusSpot)
		if (focused) {
			const [x, y] = toScreen(focused.X, focused.Y)
			if (Math.hypot(x - px, y - PIN_HEAD - py) <= 14 || Math.hypot(x - px, y - py) <= 8)
				return focused
		}
		const dots = dotsToDraw()
		for (let i = dots.length - 1; i >= 0; i--) {
			const [x, y] = toScreen(dots[i].X, dots[i].Y)
			if (Math.hypot(x - px, y - py) <= 12) return dots[i]
		}
		return null
	}
	function buildingAt(px: number, py: number) {
		const [x, y] = toMap(px, py)
		return (
			buildings.find(
				(b) =>
					x >= b.b[0] &&
					x <= b.b[2] &&
					y >= b.b[1] &&
					y <= b.b[3] &&
					b.rings.some((r) => inRings(r, x, y)),
			) ?? null
		)
	}

	// ---- Pointer input ------------------------------------------------------
	type Hover =
		| { kind: "building"; name: string; x: number; y: number }
		| { kind: "spot"; id: number; x: number; y: number }
	let hover = $state<Hover | null>(null)
	let menu = $state<{ name: string; x: number; y: number } | null>(null)
	// What's hovered, without the pointer position, so moving within it doesn't redraw.
	const hoverKey = $derived(
		hover ? (hover.kind === "spot" ? `spot ${hover.id}` : `building ${hover.name}`) : "",
	)

	function updateHover(px: number, py: number) {
		const spot = spotAt(px, py)
		if (spot) return (hover = { kind: "spot", id: spot.ID, x: px, y: py })
		const b = buildingAt(px, py)
		hover = b ? { kind: "building", name: b.name, x: px, y: py } : null
	}

	const pointers = new Map<number, [number, number]>()
	type Gesture =
		| { kind: "pan"; x: number; y: number; view: View; moved: boolean }
		| { kind: "pinch"; d: number; mid: [number, number]; view: View }
	let gesture: Gesture | null = null
	// Pointers pressed on the building menu: they pan and pinch the map too, but a press that
	// doesn't move is left to the menu's links (no `click` on the map, no drag after a drag).
	const menuPointers = new Set<number>()
	let menuDragged = false

	function local(e: PointerEvent | WheelEvent): [number, number] {
		const r = canvas!.getBoundingClientRect()
		return [e.clientX - r.left, e.clientY - r.top]
	}

	function startGesture(moved: boolean) {
		const pts = [...pointers.values()]
		if (pts.length === 1)
			gesture = { kind: "pan", x: pts[0][0], y: pts[0][1], view: { ...view }, moved }
		else if (pts.length >= 2) {
			const [a, b] = pts
			gesture = {
				kind: "pinch",
				d: Math.hypot(a[0] - b[0], a[1] - b[1]),
				mid: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2],
				view: { ...view },
			}
		} else gesture = null
	}

	function onpointerdown(e: PointerEvent) {
		if (e.pointerType === "mouse" && e.button !== 0) return
		canvas!.setPointerCapture(e.pointerId)
		stopMotion()
		pointers.set(e.pointerId, local(e))
		startGesture(pointers.size > 1)
	}

	function onmenupointerdown(e: PointerEvent) {
		if (e.pointerType === "mouse" && e.button !== 0) return
		stopMotion()
		menuDragged = false
		menuPointers.add(e.pointerId)
		pointers.set(e.pointerId, local(e))
		startGesture(pointers.size > 1)
		if (gesture?.kind === "pinch") captureMenuPointers()
	}

	/** Once a press on the menu becomes a drag, the menu keeps its pointers until they lift. */
	function captureMenuPointers() {
		menuDragged = true
		for (const id of menuPointers) if (!menuEl?.hasPointerCapture(id)) menuEl?.setPointerCapture(id)
	}

	function onpointermove(e: PointerEvent) {
		const p = local(e)
		if (!pointers.has(e.pointerId)) {
			if (e.pointerType === "mouse") updateHover(...p)
			return
		}
		pointers.set(e.pointerId, p)
		if (gesture?.kind === "pan") {
			const dx = p[0] - gesture.x
			const dy = p[1] - gesture.y
			if (!gesture.moved && Math.hypot(dx, dy) > 4) {
				gesture.moved = true
				hover = null
				if (menuPointers.has(e.pointerId)) captureMenuPointers()
			}
			if (gesture.moved)
				view = clampView({
					...view,
					cx: gesture.view.cx - dx / view.s,
					cy: gesture.view.cy - dy / view.s,
				})
		} else if (gesture?.kind === "pinch" && pointers.size >= 2) {
			const [a, b] = [...pointers.values()]
			const d = Math.hypot(a[0] - b[0], a[1] - b[1])
			const mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]
			const g = gesture.view
			const s = clampScale((g.s * d) / gesture.d)
			const mx = (gesture.mid[0] - W / 2) / g.s + g.cx
			const my = (gesture.mid[1] - H / 2) / g.s + g.cy
			view = clampView({ s, cx: mx - (mid[0] - W / 2) / s, cy: my - (mid[1] - H / 2) / s })
			if (s < g.s) deselectIfZoomedOut()
		}
	}

	function onpointerup(e: PointerEvent) {
		if (!pointers.has(e.pointerId)) return
		const isClick = gesture?.kind === "pan" && !gesture.moved && pointers.size === 1
		pointers.delete(e.pointerId)
		if (isClick && !menuPointers.delete(e.pointerId)) click(...local(e))
		menuPointers.delete(e.pointerId)
		startGesture(true)
		requestDraw() // a settled view can redraw the cached shadows at its exact scale
	}

	function onpointercancel(e: PointerEvent) {
		pointers.delete(e.pointerId)
		menuPointers.delete(e.pointerId)
		startGesture(true)
	}

	$effect(() => {
		if (!canvas) return
		const onWheel = (e: WheelEvent) => {
			e.preventDefault()
			hover = null
			// Trackpad pinches arrive as wheel events with ctrlKey and small deltas: they
			// follow the fingers directly. Wheel notches (lines, or big pixel jumps) are eased.
			const dy = e.deltaMode === WheelEvent.DOM_DELTA_LINE ? e.deltaY * 33 : e.deltaY
			if (e.ctrlKey) {
				stopMotion()
				zoomAt(Math.exp(-dy * 0.01), ...local(e))
			} else smoothZoom(Math.exp(-dy * 0.0015), ...local(e))
		}
		// The building menu floats over the map, so wheeling over it moves the map too.
		const targets: HTMLElement[] = menuEl ? [canvas, menuEl] : [canvas]
		for (const el of targets) el.addEventListener("wheel", onWheel, { passive: false })
		return () => targets.forEach((el) => el.removeEventListener("wheel", onWheel))
	})

	/** The current URL on the home page with `building` set (or removed), keeping the filters. */
	function homeUrl(building: string | null) {
		const url = new URL(
			page.url.pathname === "/" ? page.url.href : new URL("/", page.url.href).href,
		)
		if (building) url.searchParams.set("building", building)
		else url.searchParams.delete("building")
		return url.pathname + url.search
	}

	function click(px: number, py: number) {
		const [x, y] = toMap(px, py)
		hover = null
		// Choosing a spot (meetup form): a dot picks that spot, even while placing a pin.
		const spot = spotAt(px, py)
		if (spot && mapState.onSpotPick) {
			menu = null
			mapState.onSpotPick(spot.ID)
			return
		}
		if (mapState.picking) {
			const b = buildingAt(px, py)
			mapState.picked = {
				x: Math.round(Math.min(MAP_WIDTH, Math.max(0, x))),
				y: Math.round(Math.min(MAP_HEIGHT, Math.max(0, y))),
				building: b && b.name.length <= 50 ? b.name : null,
			}
			return
		}
		if (spot) {
			menu = null
			goto(`/spots/${spot.ID}`)
			return
		}
		const b = buildingAt(px, py)
		// The first click on a building selects it (and zooms in); a click on the selected
		// building drops the pin and opens its menu, leaving the view where it is.
		if (b) {
			if (mapState.selected === b.name) menu = { name: b.name, x, y }
			else {
				menu = null
				goto(homeUrl(b.name), { reset: false })
			}
			return
		}
		menu = null
		if (page.url.pathname === "/" && page.url.searchParams.has("building"))
			goto(homeUrl(null), { reset: false })
	}

	// Close the building menu once the map moves on from its building (another page, the
	// back link, zooming out).
	let lastSelected: string | null = null
	$effect(() => {
		const sel = mapState.selected
		untrack(() => {
			if (menu && lastSelected === menu.name && sel !== menu.name) menu = null
			lastSelected = sel
		})
	})

	// ---- Floating UI positions ----------------------------------------------
	const hoveredSpot = $derived.by(() => {
		const h = hover
		return h?.kind === "spot" ? spots.find((s) => s.ID === h.id) : null
	})
	const hoveredBuilding = $derived(hover?.kind === "building" ? hover.name : null)
	// The menu is a popover (top layer, light dismiss, Esc), centered below the dropped pin.
	// It flips above the pin when there's no room below.
	let menuEl: HTMLDivElement | undefined = $state()
	let menuW = $state(220)
	let menuH = $state(90)
	const PIN_HEIGHT = 38
	const menuPos = $derived.by(() => {
		if (!menu) return null
		const [x, y] = toScreen(menu.x, menu.y)
		const below = y + 10 + menuH <= H - 8
		return {
			left: Math.min(Math.max(x - menuW / 2, 8), W - menuW - 8),
			top: below ? y + 10 : Math.max(8, y - PIN_HEIGHT - 8 - menuH),
			origin: below ? "top" : "bottom",
		}
	})
	// A manual popover: the browser's light dismiss would also swallow the click that
	// should move the pin. Clicks on the map move or close it (`click`), dragging keeps it,
	// and a press anywhere else or Esc closes it.
	$effect(() => {
		const el = menuEl
		if (!el) return
		const isOpen = el.matches(":is(:popover-open, .\\:popover-open)")
		if (!menu) {
			if (isOpen) el.hidePopover?.()
			return
		}
		if (!isOpen) el.showPopover?.()
		const onPress = (e: PointerEvent) => {
			const t = e.target as Node
			if (!el.contains(t) && t !== canvas) menu = null
		}
		const onKey = (e: KeyboardEvent) => e.key === "Escape" && (menu = null)
		document.addEventListener("pointerdown", onPress, true)
		document.addEventListener("keydown", onKey)
		return () => {
			document.removeEventListener("pointerdown", onPress, true)
			document.removeEventListener("keydown", onKey)
		}
	})
	const cursor = $derived(
		hover?.kind === "spot" && mapState.onSpotPick
			? "pointer"
			: mapState.picking
				? "crosshair"
				: hover
					? "pointer"
					: "grab",
	)
</script>

<div class="absolute inset-0 overflow-hidden" bind:clientWidth={W} bind:clientHeight={H}>
	<canvas
		bind:this={canvas}
		class="block h-full w-full touch-none select-none"
		style:cursor
		aria-label="Campus map. Click a building to see its study spots."
		{onpointerdown}
		{onpointermove}
		{onpointerup}
		{onpointercancel}
		onpointerleave={(e) => e.pointerType === "mouse" && !pointers.size && (hover = null)}
	></canvas>

	{#if !loaded}
		<div class="absolute inset-0 grid place-items-center">
			<span class="loading loading-spinner loading-lg text-primary"></span>
		</div>
	{/if}

	<!-- Hover label; over the selected building, a prompt to click it instead -->
	{#if hover && !menu && hoveredBuilding && hoveredBuilding === mapState.selected}
		{#if !mapState.picking}
			<div
				class="pointer-events-none absolute z-10 flex items-center gap-1 rounded-full bg-neutral/90 py-1 pr-2.5 pl-1.5 text-xs font-medium text-neutral-content shadow-lg"
				style:left="{Math.min(hover.x + 14, W - 230)}px"
				style:top="{hover.y + 16}px"
			>
				<Icon name="add" class="size-4" />Click to add a spot or meetup
			</div>
		{/if}
	{:else if hover && !menu}
		<div
			class="pointer-events-none absolute z-10 max-w-64 rounded-field bg-neutral px-2.5 py-1.5 text-sm text-neutral-content shadow-lg"
			style:left="{Math.min(hover.x + 14, W - 260)}px"
			style:top="{hover.y + 16}px"
		>
			{#if hoveredSpot}
				<div class="font-semibold">{spotName(hoveredSpot)}</div>
				<SpotStats spot={hoveredSpot} dark />
			{:else if hoveredBuilding}
				{@const list = spotsByBuilding.get(hoveredBuilding)}
				<div class="font-semibold">{hoveredBuilding}</div>
				{#if list}
					<div class="text-xs opacity-80">
						{list.length} study spot{list.length === 1 ? "" : "s"} · {TONE_LABELS[
							buildingTone.get(hoveredBuilding) ?? "neutral"
						]}
					</div>
				{/if}
			{/if}
		</div>
	{/if}

	<!-- Building menu -->
	<div
		bind:this={menuEl}
		bind:offsetWidth={menuW}
		bind:offsetHeight={menuH}
		popover="manual"
		class="map-menu touch-none flex-col gap-0.5 rounded-box select-none border border-base-300 bg-base-100 p-1 text-base-content shadow-xl"
		style:left="{menuPos?.left ?? 0}px"
		style:top="{menuPos?.top ?? 0}px"
		style:transform-origin="{menuPos?.origin ?? 'top'} center"
		role="group"
		aria-label={menu ? `Actions for ${menu.name}` : "Building actions"}
		onpointerdown={onmenupointerdown}
		onpointermove={(e) => pointers.has(e.pointerId) && onpointermove(e)}
		{onpointerup}
		{onpointercancel}
		onclickcapture={(e) => {
			// Releasing a drag over a link doesn't follow it (keyboard clicks, detail 0, always do).
			if (!menuDragged || e.detail === 0) return
			menuDragged = false
			e.preventDefault()
			e.stopPropagation()
		}}
		ondragstart={(e) => e.preventDefault()}
	>
		{#if menu}
			{#if menu.name.length <= 50}
				<a
					href="/spots/new?x={Math.round(menu.x)}&y={Math.round(
						menu.y,
					)}&building={encodeURIComponent(menu.name)}"
					class="btn btn-ghost btn-sm justify-start gap-2 font-medium"
					onclick={() => (menu = null)}
				>
					<Icon name="add-location" class="size-4.5" />Add a study spot here
				</a>
				<a
					href="/meetups/new?building={encodeURIComponent(menu.name)}{spotsByName.has(menu.name)
						? ''
						: `&x=${Math.round(menu.x)}&y=${Math.round(menu.y)}`}"
					class="btn btn-ghost btn-sm justify-start gap-2 font-medium"
					onclick={() => (menu = null)}
				>
					<Icon name="calendar-add" class="size-4.5" />Schedule a meetup here
				</a>
			{/if}
		{/if}
	</div>

	<!-- Zoom controls -->
	<div
		data-map-obstacle
		class="absolute z-10 flex flex-col overflow-hidden rounded-box border border-base-300 bg-base-100 shadow-lg"
		style:right="{12 + insets.right}px"
		style:top="{insets.top + 72}px"
	>
		<button
			type="button"
			class="btn btn-ghost btn-sm btn-square rounded-none"
			aria-label="Zoom in"
			onclick={() => zoomButton(1.6)}
		>
			<Icon name="add" />
		</button>
		<button
			type="button"
			class="btn btn-ghost btn-sm btn-square rounded-none"
			aria-label="Zoom out"
			onclick={() => zoomButton(1 / 1.6)}
		>
			<Icon name="remove" />
		</button>
		<button
			type="button"
			class="btn btn-ghost btn-sm btn-square rounded-none"
			aria-label="Show all study spots"
			onclick={() => mapCamera.overview()}
		>
			<Icon name="fit-screen" />
		</button>
	</div>

	<!-- Legend -->
	<div
		data-map-obstacle
		class="absolute z-10 hidden flex-wrap gap-x-3 gap-y-1 rounded-box bg-base-100/90 px-3 py-1.5 text-xs shadow backdrop-blur sm:flex"
		style:left="{insets.left + 12}px"
		style:bottom="{insets.bottom + 12}px"
	>
		{#each TONES as tone}
			<span class="flex items-center gap-1.5">
				<span class="size-2.5 rounded-full" style:background={TONE_LINE[tone]}></span>{TONE_LABELS[
					tone
				]}
			</span>
		{/each}
	</div>
</div>

<style>
	/* Popover placement is set inline (left/top); undo the UA centering. */
	.map-menu {
		position: fixed;
		inset: auto;
		margin: 0;
		opacity: 0;
		transition-property: opacity, scale, display, overlay;
		transition-duration: 140ms;
		transition-timing-function: ease-out;
		transition-behavior: allow-discrete;
	}
	.map-menu:is(:popover-open, :global(.\:popover-open)) {
		display: flex;
		opacity: 1;
		scale: 1;
	}
	@starting-style {
		.map-menu:popover-open {
			opacity: 0;
		}
	}
	@media (prefers-reduced-motion: no-preference) {
		.map-menu {
			scale: 0.92;
		}
		@starting-style {
			.map-menu:popover-open {
				scale: 0.92;
			}
		}
	}
</style>
