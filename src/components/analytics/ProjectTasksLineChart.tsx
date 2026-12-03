import { FolderKanban } from "lucide-react";
import { useEffect, useState } from "react";
import {
	CartesianGrid,
	Line,
	LineChart,
	ResponsiveContainer,
	Tooltip,
	XAxis,
	YAxis,
} from "recharts";
import type { Project } from "@/types/project";
import type { Task } from "@/types/task";
import type { User } from "@/types/user";
import { computeNiceYTicks } from "./chartUtils";

interface ProjectTasksLineProps {
	tasks: Task[];
	projects?: Project[];
	users?: User[];
	title?: string;
	subtitle?: string;
}

export function ProjectTasksLineChart({
	tasks,
	projects = [],
	users = [],
	title = "Project Tasks & Assignees",
	subtitle = "Hover on a project to view tasks & assignees",
}: ProjectTasksLineProps) {
	const [isMounted, setIsMounted] = useState(false);
	const [hoveredProject, setHoveredProject] = useState<{
		fullName: string;
		taskCount: number;
		completed: number;
		active: number;
		assignees: string[];
		tasks: { title: string; assignee: string; status: string }[];
	} | null>(null);

	useEffect(() => {
		setIsMounted(true);
	}, []);

	const userMap = new Map((users || []).map((u) => [u.id, u.name]));

	// Filter projects: prioritize active projects or projects with tasks
	const projectList =
		projects.length > 0
			? projects.filter(
					(p) =>
						p.status === "active" || tasks.some((t) => t.projectId === p.id),
				)
			: [];

	const displayProjects =
		projectList.length > 0 ? projectList.slice(0, 5) : projects.slice(0, 5);

	const chartData = displayProjects.map((p) => {
		const projectTasks = tasks.filter((t) => t.projectId === p.id);
		const completed = projectTasks.filter(
			(t) => t.status === "completed",
		).length;
		const active = projectTasks.length - completed;

		// Extract unique assignees on this project
		const assigneeIds = Array.from(
			new Set(projectTasks.map((t) => t.assigneeId).filter(Boolean)),
		);
		const assignees = assigneeIds
			.map((id) => userMap.get(id))
			.filter(Boolean) as string[];

		// Short readable name for X-axis
		let shortName = p.name;
		if (shortName.length > 13) {
			const words = shortName.split(" ");
			shortName = words.length > 1 ? `${words[0]} ${words[1]}` : words[0];
			if (shortName.length > 13) {
				shortName = `${shortName.slice(0, 11)}…`;
			}
		}

		return {
			id: p.id,
			fullName: p.name,
			name: shortName,
			taskCount: projectTasks.length,
			completed,
			active,
			assignees,
			tasks: projectTasks.map((t) => ({
				title: t.title,
				status: t.status,
				assignee: userMap.get(t.assigneeId) || "Unassigned",
			})),
		};
	});

	const maxVal = Math.max(...chartData.map((d) => d.taskCount), 0);
	const { yMax, yTicks } = computeNiceYTicks(maxVal);

	const totalTasks = chartData.reduce((acc, d) => acc + d.taskCount, 0);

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
						background: "var(--tint-blue-bg)",
						border: "1px solid #dbeafe",
						color: "#2563eb",
						display: "flex",
						alignItems: "center",
						justifyContent: "center",
					}}
				>
					<FolderKanban size={16} />
				</div>
			</div>

			{/* Recharts LineChart */}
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
				) : chartData.length === 0 ? (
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
						No projects found
					</div>
				) : (
					<ResponsiveContainer width="100%" height={190}>
						<LineChart
							data={chartData}
							margin={{ top: 24, right: 15, left: -22, bottom: 6 }}
							onMouseMove={(state: any) => {
								const payload = state?.activePayload?.[0]?.payload;
								if (payload) {
									setHoveredProject(payload);
								}
							}}
							onMouseLeave={() => setHoveredProject(null)}
						>
							<CartesianGrid stroke="var(--chart-grid)" vertical={false} />
							<XAxis
								dataKey="name"
								tick={{
									fontSize: 9.5,
									fill: "var(--text-muted)",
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
								cursor={{ stroke: "#93c5fd", strokeDasharray: "3 3" }}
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
											<span style={{ color: "#60a5fa" }}>{d.fullName}</span>
											<span
												style={{ color: "var(--text-faint)", margin: "0 5px" }}
											>
												•
											</span>
											<span>
												{d.taskCount} {d.taskCount === 1 ? "task" : "tasks"}
											</span>
										</div>
									);
								}}
							/>
							<Line
								type="linear"
								dataKey="taskCount"
								stroke="#2563eb"
								strokeWidth={2.5}
								dot={{
									r: 5,
									fill: "var(--bg-surface)",
									stroke: "#2563eb",
									strokeWidth: 2.5,
								}}
								activeDot={{
									r: 7,
									fill: "#2563eb",
									stroke: "var(--bg-surface)",
									strokeWidth: 2.5,
								}}
							/>
						</LineChart>
					</ResponsiveContainer>
				)}
			</div>

			{/* Bottom Total / Hovered Project Details */}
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
				{hoveredProject ? (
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
								flexWrap: "wrap",
							}}
						>
							<span
								style={{
									fontWeight: 700,
									fontSize: "12px",
									color: "#2563eb",
								}}
							>
								{hoveredProject.fullName}
							</span>
							<span style={{ fontSize: "11px", color: "var(--text-label)" }}>
								<strong>{hoveredProject.taskCount}</strong> tasks •{" "}
								<span style={{ color: "#059669", fontWeight: 600 }}>
									{hoveredProject.completed} done
								</span>{" "}
								•{" "}
								<span style={{ color: "#2563eb", fontWeight: 600 }}>
									{hoveredProject.active} active
								</span>
							</span>
						</div>
						{hoveredProject.tasks.length > 0 ? (
							<div
								style={{
									display: "flex",
									flexWrap: "wrap",
									gap: "4px 10px",
									fontSize: "11px",
									color: "var(--text-secondary)",
								}}
							>
								{hoveredProject.tasks.slice(0, 2).map((t) => (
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
										<span style={{ color: "var(--text-muted)" }}>
											({t.assignee})
										</span>
									</span>
								))}
								{hoveredProject.tasks.length > 2 && (
									<span
										style={{ color: "var(--text-muted)", fontSize: "10.5px" }}
									>
										+{hoveredProject.tasks.length - 2} more
									</span>
								)}
							</div>
						) : (
							<span style={{ fontSize: "11px", color: "var(--text-faint)" }}>
								No tasks created yet
							</span>
						)}
					</div>
				) : (
					<div style={{ textAlign: "center" }}>
						Tracked across {chartData.length} projects:{" "}
						<strong style={{ color: "var(--text-primary)" }}>
							{totalTasks} deliverables
						</strong>
					</div>
				)}
			</div>
		</div>
	);
}
