import { useEffect, useState } from "react";
import {
	Bar,
	BarChart,
	CartesianGrid,
	Cell,
	LabelList,
	ResponsiveContainer,
	Tooltip,
	XAxis,
	YAxis,
} from "recharts";
import type { TaskStatusConfig } from "@/types/status";
import type { Task } from "@/types/task";
import {
	computeNiceYTicks,
	DEFAULT_STATUS_LIST,
	STATUS_COLORS,
} from "./chartUtils";

interface StatusBarChartProps {
	tasks: Task[];
	statuses?: TaskStatusConfig[];
	title?: string;
}

export function TaskStatusBarChart({
	tasks,
	statuses,
	title = "Work Request Status",
}: StatusBarChartProps) {
	const [isMounted, setIsMounted] = useState(false);

	useEffect(() => {
		setIsMounted(true);
	}, []);

	const baseOrder = ["completed", "in-progress", "todo"];
	const allStatuses =
		statuses && statuses.length > 0 ? statuses : DEFAULT_STATUS_LIST;

	const sortedStatuses = [...allStatuses].sort((a, b) => {
		const aIdx = baseOrder.indexOf(a.id);
		const bIdx = baseOrder.indexOf(b.id);
		if (aIdx !== -1 && bIdx !== -1) return aIdx - bIdx;
		if (aIdx !== -1) return -1;
		if (bIdx !== -1) return 1;
		return 0;
	});

	const barData = sortedStatuses.map((s) => {
		let label = s.label;
		if (s.id === "in-progress") label = "In Process";
		if (s.id === "todo") label = "Pending";

		let color = STATUS_COLORS[s.id] || s.color || "#8b5cf6";
		if (s.id === "completed") color = "#10b981";
		if (s.id === "in-progress") color = "#2563eb";
		if (s.id === "todo") color = "#ef4444";

		return {
			id: s.id,
			name: label,
			count: tasks.filter((t) => {
				const ts = t.status || (t as any).status_slug || "";
				return (
					ts === s.id ||
					ts === (s as any).slug ||
					(s.id === "in-progress" && ts === "in_progress") ||
					(s.id === "in_progress" && ts === "in-progress")
				);
			}).length,
			color,
		};
	});

	const maxVal = Math.max(...barData.map((d) => d.count), 0);
	const { yMax, yTicks } = computeNiceYTicks(maxVal);

	const maxBarSize = allStatuses.length > 5 ? 28 : 44;

	return (
		<div
			style={{
				background: "var(--bg-surface)",
				borderRadius: "18px",
				border: "1px solid var(--border-color)",
				boxShadow: "0 2px 10px rgba(0,0,0,0.03)",
				padding: "20px 22px",
				display: "flex",
				flexDirection: "column",
				justifyContent: "space-between",
				minHeight: "330px",
			}}
		>
			<div style={{ textAlign: "center", marginBottom: "8px" }}>
				<h3
					style={{
						fontSize: "15px",
						fontWeight: 700,
						color: "var(--text-primary)",
						margin: 0,
					}}
				>
					{title}
				</h3>
			</div>

			<div style={{ width: "100%", height: "190px" }}>
				{!isMounted ? (
					<div
						style={{
							height: "100%",
							display: "flex",
							alignItems: "center",
							justifyContent: "center",
							color: "var(--text-faint)",
							fontSize: "12px",
						}}
					>
						Loading chart…
					</div>
				) : (
					<ResponsiveContainer width="100%" height={190}>
						<BarChart
							data={barData}
							margin={{ top: 22, right: 12, left: -22, bottom: 20 }}
						>
							<CartesianGrid stroke="var(--chart-grid)" vertical={false} />
							<XAxis
								dataKey="name"
								tick={false}
								axisLine={{ stroke: "var(--border-color)" }}
								tickLine={false}
								label={{
									value: "Tasks",
									position: "insideBottom",
									offset: -10,
									fontSize: 10,
									fill: "var(--text-muted)",
									fontWeight: 600,
								}}
							/>
							<YAxis
								domain={[0, yMax]}
								ticks={yTicks}
								allowDecimals={false}
								tick={{ fontSize: 9.5, fill: "var(--text-faint)" }}
								axisLine={false}
								tickLine={false}
							/>
							<Tooltip
								// eslint-disable-next-line @typescript-eslint/no-explicit-any
								formatter={
									((
										value: unknown,
										_: unknown,
										item: { payload?: { name?: string } },
									) => [
										`${Number(value) || 0} tasks`,
										item?.payload?.name,
									]) as never
								}
								contentStyle={{
									backgroundColor: "#0f172a",
									border: "none",
									borderRadius: "8px",
									color: "#ffffff",
									fontSize: "12px",
									padding: "6px 10px",
								}}
								itemStyle={{ color: "#ffffff" }}
							/>
							<Bar
								dataKey="count"
								maxBarSize={maxBarSize}
								shape={(props: any) => {
									const { fill, x, y, width, height, value } = props;
									if (!value || Number(value) <= 0) {
										return <g key={`empty-${props.index}`} />;
									}
									const renderHeight = Math.max(height, 8);
									const renderY = y - (renderHeight - height);
									return (
										<rect
											key={`bar-${props.index}`}
											x={x}
											y={renderY}
											width={width}
											height={renderHeight}
											fill={fill}
											rx={6}
											ry={6}
										/>
									);
								}}
							>
								{barData.map((entry) => (
									<Cell key={entry.id} fill={entry.color} />
								))}
								<LabelList
									dataKey="count"
									position="top"
									formatter={(val: unknown) =>
										Number(val) > 0 ? String(val) : ""
									}
									style={{
										fontSize: "11px",
										fontWeight: 700,
										fill: "var(--text-label)",
									}}
								/>
							</Bar>
						</BarChart>
					</ResponsiveContainer>
				)}
			</div>

			{/* Legend: ● Completed  ● In Process  ● Pending */}
			<div
				style={{
					display: "flex",
					alignItems: "center",
					justifyContent: "center",
					flexWrap: "wrap",
					gap: "12px",
					marginTop: "10px",
					paddingTop: "12px",
					borderTop: "1px solid var(--border-subtle)",
				}}
			>
				{barData.map((item) => (
					<div
						key={item.id}
						style={{
							display: "flex",
							alignItems: "center",
							gap: "5px",
							fontSize: "11.5px",
							fontWeight: 600,
							color: "var(--text-label)",
						}}
					>
						<span
							style={{
								width: "9px",
								height: "9px",
								borderRadius: "50%",
								background: item.color,
							}}
						/>
						<span>{item.name}</span>
					</div>
				))}
			</div>
		</div>
	);
}
