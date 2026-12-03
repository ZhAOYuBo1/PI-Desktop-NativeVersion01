export const COMMENT_DISPLAY_FONT_SIZE = 16;

/** Convert the fixed on-screen comment size into canvas units at the current zoom. */
export function commentCanvasFontSize(displayScale: number): number {
	return Math.max(1, COMMENT_DISPLAY_FONT_SIZE / Math.max(displayScale, 0.01));
}
