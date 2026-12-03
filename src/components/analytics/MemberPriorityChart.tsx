import { Zap } from "lucide-react";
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
import type { Project } from "@/types/project";
import type { Task } from "@/types/task";
import { computeNiceYTicks } from "./chartUtils";

interface MemberPriorityProps {
	tasks: Task[];
	projects?: Project[];
	title?: string;
	subtitle?: string;
}

export function MemberPriorityChart({
	tasks,
	projects = [],
	title = "My Tasks by Priority",
	subtitle = "Urgency & deadline risk breakdown",
}: MemberPriorityProps) {
	const [isMounted, setIsMounted] = useState(false);
	const [hoveredPriority, setHoveredPriority] = useState<{
		fullName: string;
		count: number;
		color: string;
		tasks: {
			title: string;
			status: string;
			dueDate: string;
			projectName: string;
		}[];
	} | null>(null);

	useEffect(() => {
		setIsMounted(true);
	}, []);

	const projMap = new Map((projects || []).map((p) => [p.id, p.name]));

	const priorityTiers = [
		{ id: "high", label: "High", fullName: "High Priority", color: "#ef4444" },
		{
			id: "medium",
			label: "Medium",
			fullName: "Medium Priority",
			color: "#f59e0b",
		},
		{ id: "low", label: "Low", fullName: "Low Priority", color: "#3b82f6" },
	];

	const chartData = priorityTiers.map((tier) => {
		const tierTasks = tasks.filter((t) => t.priority === tier.id);
		return {
			id: tier.id,
			name: tier.label,
			fullName: tier.fullName,
			count: tierTasks.length,
			color: tier.color,
			tasks: tierTasks.map((t) => ({
				title: t.title,
				status: t.status,
				dueDate: t.dueDate,
				projectName: projMap.get(t.projectId) || "Project",
			})),
		};
	});

	const maxVal = Math.max(...chartData.map((d) => d.count), 0);
	const { yMax, yTicks } = computeNiceYTicks(maxVal);

	const now = new Date();
	const overdueCount = tasks.filter(
		(t) => t.status !== "completed" && new Date(t.dueDate) < now,
	).length;
	const highCount = chartData.find((d) => d.id === "high")?.count || 0;
	const medCount = chartData.find((d) => d.id === "medium")?.count || 0;
	const lowCount = chartData.find((d) => d.id === "low")?.count || 0;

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
			{/* Header */}
			<div
				style={{
					display: "flex",
					justifyContent: "space-between",
					alignItems: "flex-start",
					marginBottom: "8px",
				}}
			>
				<div>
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
					<p
						style={{
							fontSize: "11px",
							color: "var(--text-faint)",
							margin: "3px 0 0 0",
						}}
					>
						{subtitle}
					</p>
				</div>

				<div
					style={{
						width: "32px",
						height: "32px",
						borderRadius: "8px",
						background: "var(--tint-amber-bg)",
						border: "1px solid #fef3c7",
						color: "#d97706",
						display: "flex",
						alignItems: "center",
						justifyContent: "center",
					}}
				>
					<Zap size={16} />
				</div>
			</div>

			{/* Recharts BarChart */}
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
							data={chartData}
							margin={{ top: 24, right: 12, left: -22, bottom: 20 }}
							onMouseMove={(state: any) => {
								const payload = state?.activePayload?.[0]?.payload;
								if (payload) {
									setHoveredPriority(payload);
								}
							}}
							onMouseLeave={() => setHoveredPriority(null)}
						>
							<CartesianGrid stroke="var(--chart-grid)" vertical={false} />
							<XAxis
								dataKey="name"
								tick={{
									fontSize: 10,
									fill: "var(--text-label)",
									fontWeight: 600,
								}}
								axisLine={{ stroke: "var(--border-color)" }}
								tickLine={false}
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
								wrapperStyle={{ pointerEvents: "none", zIndex: 20 }}
								position={{ y: 0 }}
								cursor={{ fill: "rgba(148, 163, 184, 0.1)" }}
								content={({ active, payload }) => {
									if (!active || !payload?.length) return null;
									const d = payload[0].payload;
									return (
										<div
											style={{
												backgroundColor: "rgba(15, 23, 42, 0.92)",
												borderRadius: "999px",
												padding: "4px 10px",
												fontSize: "11px",
												fontWeight: 600,
												boxShadow: "0 4px 12px rgba(0,0,0,0.18)",
												border: "1px solid #334155",
												color: "#ffffff",
												whiteSpace: "nowrap",
											}}
										>
											<span style={{ color: d.color }}>{d.fullName}</span>
											<span
												style={{ color: "var(--text-faint)", margin: "0 5px" }}
											>
												•
											</span>
											<span>
												{d.count}{" "}
												{d.count === 1 ? "deliverable" : "deliverables"}
											</span>
										</div>
									);
								}}
							/>
							<Bar
								dataKey="count"
								maxBarSize={44}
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
								{chartData.map((entry) => (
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

			{/* Bottom Total / Hovered Priority Deliverables */}
			<div
				style={{
					fontSize: "11.5px",
					color: "var(--text-muted)",
					marginTop: "8px",
					paddingTop: "10px",
					borderTop: "1px solid var(--border-subtle)",
					minHeight: "36px",
				}}
			>
				{hoveredPriority ? (
					<div
						style={{
							display: "flex",
							flexDirection: "column",
							gap: "4px",
							background: "var(--bg-subtle)",
							border: "1px solid var(--border-color)",
							borderRadius: "8px",
							padding: "8px 10px",
						}}
					>
						<div
							style={{
								display: "flex",
								justifyContent: "space-between",
								alignItems: "center",
								gap: "8px",
							}}
						>
							<span
								style={{
									fontWeight: 700,
									fontSize: "12px",
									color: hoveredPriority.color,
								}}
							>
								{hoveredPriority.fullName}
							</span>
							<span style={{ fontSize: "11px", color: "var(--text-label)" }}>
								<strong>{hoveredPriority.count}</strong> assigned
							</span>
						</div>
						{hoveredPriority.tasks.length > 0 ? (
							<div
								style={{
									display: "flex",
									flexWrap: "wrap",
									gap: "4px 10px",
									fontSize: "11px",
									color: "var(--text-secondary)",
								}}
							>
								{hoveredPriority.tasks.slice(0, 2).map((t) => {
									const isPast =
										t.status !== "completed" && new Date(t.dueDate) < now;
									return (
										<span
											key={t.title}
											style={{
												maxWidth: "100%",
												overflow: "hidden",
												textOverflow: "ellipsis",
												whiteSpace: "nowrap",
											}}
										>
											• {t.title}{" "}
											<span style={{ color: isPast ? "#dc2626" : "#64748b" }}>
												({t.projectName}
												{isPast ? " • Overdue" : ""})
											</span>
										</span>
									);
								})}
								{hoveredPriority.tasks.length > 2 && (
									<span
										style={{ color: "var(--text-muted)", fontSize: "10.5px" }}
									>
										+{hoveredPriority.tasks.length - 2} more
									</span>
								)}
							</div>
						) : (
							<span style={{ fontSize: "11px", color: "var(--text-faint)" }}>
								No tasks in this priority tier
							</span>
						)}
					</div>
				) : (
					<div style={{ textAlign: "center" }}>
						<span>
							<strong style={{ color: "#ef4444" }}>{highCount}</strong> High •{" "}
							<strong style={{ color: "#d97706" }}>{medCount}</strong> Med •{" "}
							<strong style={{ color: "#2563eb" }}>{lowCount}</strong> Low
						</span>
						{overdueCount > 0 ? (
							<span
								style={{
									color: "#dc2626",
									fontWeight: 700,
									marginLeft: "6px",
								}}
							>
								• {overdueCount} overdue
							</span>
						) : (
							<span
								style={{
									color: "#10b981",
									fontWeight: 600,
									marginLeft: "6px",
								}}
							>
								• All on schedule
							</span>
						)}
					</div>
				)}
			</div>
		</div>
	);
}
