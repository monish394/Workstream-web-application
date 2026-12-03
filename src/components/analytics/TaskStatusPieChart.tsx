import { useEffect, useState } from "react";
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from "recharts";
import type { TaskStatusConfig } from "@/types/status";
import type { Task } from "@/types/task";
import { DEFAULT_STATUS_LIST, STATUS_COLORS } from "./chartUtils";

interface PieChartProps {
	tasks: Task[];
	statuses?: TaskStatusConfig[];
	title?: string;
}

export function TaskStatusPieChart({
	tasks,
	statuses,
	title = "Asset Status Overview",
}: PieChartProps) {
	const [isMounted, setIsMounted] = useState(false);

	useEffect(() => {
		setIsMounted(true);
	}, []);

	const activeStatuses =
		statuses && statuses.length > 0
			? statuses.map((s) => ({
					...s,
					color: STATUS_COLORS[s.id] || s.color || "#8b5cf6",
				}))
			: DEFAULT_STATUS_LIST;

	const pieData = activeStatuses
		.map((s) => ({
			id: s.id,
			name:
				s.id === "todo"
					? "Pending"
					: s.id === "in-progress"
						? "In Process"
						: s.label,
			value: tasks.filter((t) => {
				const ts = t.status || (t as any).status_slug || "";
				return (
					ts === s.id ||
					ts === (s as any).slug ||
					(s.id === "in-progress" && ts === "in_progress") ||
					(s.id === "in_progress" && ts === "in-progress")
				);
			}).length,
			color: STATUS_COLORS[s.id] || s.color || "#8b5cf6",
		}))
		.filter((item) => item.value > 0);

	const total = tasks.length;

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
			<div style={{ marginBottom: "8px" }}>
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

			<div
				style={{
					width: "100%",
					height: "190px",
					display: "flex",
					alignItems: "center",
					justifyContent: "center",
				}}
			>
				{!isMounted ? (
					<div style={{ color: "var(--text-faint)", fontSize: "12px" }}>
						Loading chart…
					</div>
				) : total === 0 || pieData.length === 0 ? (
					<div
						style={{
							display: "flex",
							flexDirection: "column",
							alignItems: "center",
							gap: "8px",
							color: "var(--text-faint)",
						}}
					>
						<div
							style={{
								width: 120,
								height: 120,
								borderRadius: "50%",
								background: "var(--bg-subtle)",
								border: "2px dashed var(--border-strong)",
								display: "flex",
								alignItems: "center",
								justifyContent: "center",
								fontSize: "12px",
								color: "var(--text-faint)",
							}}
						>
							No tasks
						</div>
					</div>
				) : (
					<ResponsiveContainer width="100%" height={190}>
						<PieChart>
							<Pie
								data={pieData}
								dataKey="value"
								nameKey="name"
								cx="50%"
								cy="50%"
								outerRadius={80}
								stroke="#ffffff"
								strokeWidth={2}
								isAnimationActive={true}
							>
								{pieData.map((entry) => (
									<Cell key={entry.id} fill={entry.color} />
								))}
							</Pie>
							<Tooltip
								// eslint-disable-next-line @typescript-eslint/no-explicit-any
								formatter={
									((value: unknown, name: string) => [
										`${Number(value) || 0} tasks (${
											total > 0
												? Math.round(((Number(value) || 0) / total) * 100)
												: 0
										}%)`,
										name,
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
						</PieChart>
					</ResponsiveContainer>
				)}
			</div>

			{/* Multi-Column Legend */}
			<div
				style={{
					display: "grid",
					gridTemplateColumns: "repeat(2, 1fr)",
					gap: "8px 14px",
					marginTop: "10px",
					paddingTop: "12px",
					borderTop: "1px solid var(--border-subtle)",
				}}
			>
				{activeStatuses.map((s) => {
					const count = tasks.filter((t) => t.status === s.id).length;
					const displayLabel =
						s.id === "todo"
							? "Pending"
							: s.id === "in-progress"
								? "In Process"
								: s.label;
					const color = STATUS_COLORS[s.id] || s.color || "#8b5cf6";
					return (
						<div
							key={s.id}
							style={{
								display: "flex",
								alignItems: "center",
								gap: "8px",
								fontSize: "12px",
								color: "var(--text-label)",
								fontWeight: 500,
							}}
						>
							<span
								style={{
									width: "10px",
									height: "10px",
									borderRadius: "50%",
									background: color,
									flexShrink: 0,
								}}
							/>
							<span
								style={{
									overflow: "hidden",
									textOverflow: "ellipsis",
									whiteSpace: "nowrap",
								}}
							>
								{displayLabel}
							</span>
							<span
								style={{
									marginLeft: "auto",
									color: "var(--text-faint)",
									fontSize: "11px",
									fontWeight: 600,
								}}
							>
								{count}
							</span>
						</div>
					);
				})}
			</div>
		</div>
	);
}
