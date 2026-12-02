/**
 * `closedby="any"` isn't supported everywhere (Safari). Where it's missing, close the dialog on
 * a press and release that both land outside its box. Returns a cleanup function.
 */
export function lightDismissFallback(dialog: HTMLDialogElement) {
	if ('closedBy' in HTMLDialogElement.prototype) return () => {};
	const outside = (e: PointerEvent) => {
		const r = dialog.getBoundingClientRect();
		return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
	};
	let pressedOutside = false;
	const down = (e: PointerEvent) => (pressedOutside = outside(e));
	const up = (e: PointerEvent) => pressedOutside && outside(e) && dialog.close();
	dialog.addEventListener('pointerdown', down);
	dialog.addEventListener('pointerup', up);
	return () => {
		dialog.removeEventListener('pointerdown', down);
		dialog.removeEventListener('pointerup', up);
	};
}
