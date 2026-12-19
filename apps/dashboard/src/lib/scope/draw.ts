/**
 * The scope's series colours and its canvas drawing that needs no store: phase bands behind the
 * curves, landmarks as dashed lines with labels above the plot. LiveScope and roastwarden.com's
 * roast demo (src/demo) both draw with these, so the demo looks like the app.
 */
import type uPlot from 'uplot';
import type { ChartPalette } from '#lib/constants/chartPalettes.js';
import { landmarkColors, eventLabels } from '#lib/constants/landmarks.js';
import { fmtClock, stackLabels, type PhaseBand, type PhaseKind } from './scopeData.js';

export const SERIES_COLORS = {
	bt: '#f59e0b',
	et: '#60a5fa',
	sp: '#f97316',
	rorBt: '#34d399',
	rorEt: '#2dd4bf',
	heater: '#ef4444',
	fan: '#22c55e',
	profBt: '#fbbf24',
	profEt: '#93c5fd',
	projBt: '#f59e0b',
	projRor: '#34d399',
	profRor: '#86efac',
	model: '#e879f9',
	profHeater: '#fca5a5',
	profFan: '#c4b5fd'
} as const;

export type ScopeSeriesKey = keyof typeof SERIES_COLORS;

export const SERIES_LABELS: Record<ScopeSeriesKey, string> = {
	bt: 'BT',
	et: 'ET',
	sp: 'SP',
	rorBt: 'RoR BT',
	rorEt: 'RoR ET',
	heater: 'Heater',
	fan: 'Fan',
	profBt: 'Profile BT',
	profEt: 'Profile ET',
	projBt: 'BT →',
	projRor: 'RoR →',
	profRor: 'Profile RoR',
	model: 'BT model',
	profHeater: 'Profile Gas',
	profFan: 'Profile Aire'
};

const PHASE_FILL: Record<PhaseKind, string> = {
	drying: 'rgba(234, 179, 8, 0.07)',
	maillard: 'rgba(249, 115, 22, 0.08)',
	development: 'rgba(239, 68, 68, 0.08)',
	cooling: 'rgba(96, 165, 250, 0.07)'
};

/** A landmark on the scope's time base. */
export interface ScopeMark {
	t: number;
	type: string;
	/** °C, or null */
	temp: number | null;
	label?: string | null;
}

/** Phase bands behind the curves, each labelled with its length and share when it has room. */
export function drawPhaseBands(
	u: uPlot,
	bands: PhaseBand[],
	pct: Record<PhaseKind, number>,
	pal: ChartPalette
): void {
	if (bands.length === 0) return;
	const { ctx, bbox } = u;
	const dpr = devicePixelRatio;
	ctx.save();
	for (const b of bands) {
		const x0 = Math.max(bbox.left, u.valToPos(b.from, 'x', true));
		const x1 = Math.min(bbox.left + bbox.width, u.valToPos(b.to, 'x', true));
		if (x1 <= x0) continue;
		ctx.fillStyle = PHASE_FILL[b.kind];
		ctx.fillRect(x0, bbox.top, x1 - x0, bbox.height);
		ctx.fillStyle = pal.mutedText;
		ctx.font = `${11 * dpr}px ${pal.font}`;
		ctx.textBaseline = 'top';
		ctx.textAlign = 'left';
		const p = pct[b.kind];
		const label =
			b.kind === 'cooling'
				? 'Cooling'
				: `${b.label} ${fmtClock(b.to - b.from)}${p ? ` · ${p}%` : ''}`;
		if (x1 - x0 > 60 * dpr) ctx.fillText(label, x0 + 6 * dpr, bbox.top + 4 * dpr);
	}
	ctx.restore();
}

/**
 * Landmarks: dashed verticals with labels above the plot. Labels of landmarks close together
 * stack in up to three rows; without room the temperature goes, then the label (the dashed
 * line stays). `tempText` formats a °C value for display (the unit setting). Call inside a clip
 * that reaches 38 px above the plot.
 */
const ARTISAN_NAMES: Record<string, string> = {
	charge: 'CARGAR',
	turning_point: 'TP',
	drying_end: 'SF',
	first_crack_start: 'FCs',
	first_crack_end: 'FCe',
	second_crack_start: 'SCs',
	second_crack_end: 'SCe',
	drop: 'DESCARGAR',
	cool_end: 'ENFRIAR'
};

export function drawLandmarks(
	u: uPlot,
	marks: ScopeMark[],
	pal: ChartPalette,
	tempText: (c: number) => string
): void {
	const { ctx, bbox } = u;
	const dpr = devicePixelRatio;
	ctx.font = `${10 * dpr}px ${pal.font}`;

	const sorted = [...marks].sort((a, b) => a.t - b.t);

	for (const mk of sorted) {
		const x = u.valToPos(mk.t, 'x', true);
		if (x < bbox.left || x > bbox.left + bbox.width) continue;

		// 1. Etiquetas tipo cajita Artisan sobre los escalones de Gas y Aire
		if (mk.type === 'custom' && mk.label && (mk.label.startsWith('Gas ') || mk.label.startsWith('Aire '))) {
			const isGas = mk.label.startsWith('Gas ');
			const cleanText = mk.label.replace(/^Gas\s+/, '').replace(/^Aire\s+/, '');
			const numVal = parseFloat(cleanText.replace(/[^0-9.]/g, ''));
			if (!Number.isFinite(numVal)) continue;
			const yStep = u.valToPos(toDisplay(Math.min(100, Math.max(0, numVal))), 'temp', true);
			const padX = 4 * dpr;
			const boxH = 14 * dpr;
			const tw = ctx.measureText(cleanText).width;
			const boxW = tw + padX * 2;
			const bx = Math.min(bbox.left + bbox.width - boxW - 2 * dpr, x + 3 * dpr);
			const by = Math.max(bbox.top + 2 * dpr, yStep - boxH - 3 * dpr);

			ctx.fillStyle = isGas ? 'rgba(185, 28, 28, 0.9)' : 'rgba(21, 128, 61, 0.9)';
			ctx.strokeStyle = isGas ? '#f87171' : '#4ade80';
			ctx.lineWidth = 1 * dpr;
			ctx.beginPath();
			ctx.roundRect(bx, by, boxW, boxH, 3 * dpr);
			ctx.fill();
			ctx.stroke();

			ctx.fillStyle = '#ffffff';
			ctx.textAlign = 'left';
			ctx.textBaseline = 'middle';
			ctx.fillText(cleanText, bx + padX, by + boxH / 2);
			continue;
		}

		// 2. Hitos del tueste con conector diagonal sobre la curva BT (estilo Artisan Scope)
		const code = ARTISAN_NAMES[mk.type] ?? mk.label ?? eventLabels[mk.type] ?? mk.type;
		const timeStr = mk.type === 'charge' ? '' : ` ${fmtClock(mk.t)}`;
		const bottomLabel = `${code}${timeStr}`;
		let btVal = mk.temp;
		if (btVal == null && u.data?.[0]?.length && u.data?.[1]?.length) {
			const xs = u.data[0];
			const ys = u.data[1];
			let bestDiff = Infinity;
			for (let k = 0; k < xs.length; k++) {
				if (ys[k] == null) continue;
				const d = Math.abs(xs[k] - mk.t);
				if (d < bestDiff) {
					bestDiff = d;
					btVal = ys[k] as number;
				}
			}
		}
		const topTemp = btVal != null ? tempText(btVal) : '';

		if (btVal != null) {
			const yBt = u.valToPos(btVal, 'temp', true);
			const dx = 6 * dpr;
			const dyTop = 18 * dpr;
			const dyBot = 18 * dpr;

			// Líneas diagonales estilo Artisan hacia arriba (temp) y abajo (evento + reloj)
			ctx.strokeStyle = 'rgba(255, 255, 255, 0.78)';
			ctx.lineWidth = 1.1 * dpr;
			ctx.beginPath();
			ctx.moveTo(x + dx, yBt - dyTop);
			ctx.lineTo(x, yBt);
			ctx.lineTo(x + dx, yBt + dyBot);
			ctx.stroke();

			// Punto blanco en la curva BT
			ctx.fillStyle = '#ffffff';
			ctx.beginPath();
			ctx.arc(x, yBt, 2.5 * dpr, 0, Math.PI * 2);
			ctx.fill();

			ctx.textAlign = 'center';
			ctx.fillStyle = '#f8fafc';
			if (topTemp) {
				ctx.textBaseline = 'bottom';
				ctx.fillText(topTemp, x + dx, yBt - dyTop - 2 * dpr);
			}
			ctx.textBaseline = 'top';
			ctx.fillText(bottomLabel, x + dx, yBt + dyBot + 2 * dpr);
		} else {
			ctx.strokeStyle = landmarkColors[mk.type] ?? pal.mutedText;
			ctx.lineWidth = 1 * dpr;
			ctx.setLineDash([4 * dpr, 4 * dpr]);
			ctx.beginPath();
			ctx.moveTo(x, bbox.top);
			ctx.lineTo(x, bbox.top + bbox.height);
			ctx.stroke();
			ctx.setLineDash([]);
			ctx.fillStyle = pal.labelText;
			ctx.textAlign = 'center';
			ctx.textBaseline = 'bottom';
			ctx.fillText(bottomLabel, x, bbox.top - 4 * dpr);
		}
	}

	const drawStepLabels = (seriesIdx: number, unit: string, bg: string, border: string) => {
		const xs = u.data?.[0];
		const ys = u.data?.[seriesIdx];
		if (!xs?.length || !ys?.length) return;
		let prev: number | null = null;
		for (let i = 0; i < xs.length; i++) {
			const raw = ys[i];
			if (raw == null || !Number.isFinite(raw)) continue;
			const val = Math.round((raw as number) * 10) / 10;
			if (prev !== null && val === prev) continue;
			prev = val;
			const x = u.valToPos(xs[i] as number, 'x', true);
			if (x < bbox.left || x > bbox.left + bbox.width) continue;
			const yStep = u.valToPos(Math.min(100, Math.max(0, val)), 'temp', true);
			const labelTxt = `${val} ${unit}`;
			const padX = 4 * dpr;
			const boxH = 14 * dpr;
			const tw = ctx.measureText(labelTxt).width;
			const boxW = tw + padX * 2;
			const bx = Math.min(bbox.left + bbox.width - boxW - 2 * dpr, x + 3 * dpr);
			const by = Math.max(bbox.top + 2 * dpr, yStep - boxH - 3 * dpr);

			ctx.fillStyle = bg;
			ctx.strokeStyle = border;
			ctx.lineWidth = 1 * dpr;
			ctx.fillRect(bx, by, boxW, boxH);
			ctx.strokeRect(bx, by, boxW, boxH);

			ctx.fillStyle = '#ffffff';
			ctx.textAlign = 'left';
			ctx.textBaseline = 'middle';
			ctx.fillText(labelTxt, bx + padX, by + boxH / 2);
		}
	};
	drawStepLabels(6, 'mbar', 'rgba(185, 28, 28, 0.92)', '#f87171');
	drawStepLabels(7, 'rpm', 'rgba(21, 128, 61, 0.92)', '#4ade80');
}
