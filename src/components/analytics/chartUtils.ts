export const STATUS_COLORS: Record<string, string> = {
	completed: "#10b981", // Green
	"in-progress": "#2563eb", // Blue
	todo: "#ef4444", // Red / Pending
	pending: "#ef4444",
};

export const DEFAULT_STATUS_LIST = [
	{ id: "completed", label: "Completed", color: "#10b981" },
	{ id: "in-progress", label: "In Process", color: "#2563eb" },
	{ id: "todo", label: "Pending", color: "#ef4444" },
];

export const MEMBER_PALETTE = [
	"#2563eb", // Blue
	"#7c3aed", // Violet
	"#0891b2", // Cyan
	"#10b981", // Emerald
	"#f59e0b", // Amber
	"#ec4899", // Pink
];

/**
 * Computes even, predictable Y-axis ticks with generous headroom.
 * Guarantees round numbers (e.g. 0, 2, 4, 6 instead of 0, 2, 4, 5).
 */
export function computeNiceYTicks(maxVal: number): {
	yMax: number;
	yTicks: number[];
} {
	if (maxVal <= 0) {
		return { yMax: 2, yTicks: [0, 1, 2] };
	}

	let step = 2;
	if (maxVal <= 4) {
		step = 2; // e.g. for maxVal 3 -> 0, 2, 4, 6
	} else if (maxVal <= 8) {
		step = 2; // e.g. for maxVal 5 -> 0, 2, 4, 6, 8
	} else if (maxVal <= 16) {
		step = 4; // e.g. 0, 4, 8, 12, 16
	} else if (maxVal <= 30) {
		step = 5; // e.g. 0, 5, 10, 15, 20, 25
	} else if (maxVal <= 60) {
		step = 10;
	} else {
		step = Math.ceil(maxVal / 5 / 10) * 10;
	}

	// Always provide at least 3 intervals (e.g. 0, 2, 4, 6 for small values)
	const minIntervals = maxVal >= 3 ? 3 : 2;
	const yMax = Math.max(
		step * minIntervals,
		Math.ceil((maxVal + 0.5) / step) * step,
	);

	const yTicks: number[] = [];
	for (let v = 0; v <= yMax; v += step) {
		yTicks.push(v);
	}

	return { yMax, yTicks };
}
