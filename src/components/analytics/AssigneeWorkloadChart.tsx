import { Users } from "lucide-react";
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
import type { Task } from "@/types/task";
import type { User } from "@/types/user";
import { computeNiceYTicks, MEMBER_PALETTE } from "./chartUtils";

interface AssigneeWorkloadProps {
	tasks: Task[];
	users?: User[];
	currentUserId?: string;
	title?: string;
	subtitle?: string;
}

export function AssigneeWorkloadChart({
	tasks,
	users = [],
	currentUserId,
	title = "Workload per Assignee",
	subtitle = "Deliverables assigned per team member",
}: AssigneeWorkloadProps) {
	const [isMounted, setIsMounted] = useState(false);

	useEffect(() => {
		setIsMounted(true);
	}, []);

	const memberList =
		users.length > 0
			? users
			: Array.from(new Set(tasks.map((t) => t.assigneeId))).map((id) => ({
					id,
					name: id.slice(0, 8),
					email: "",
					role: "member" as const,
					avatar: "",
					createdAt: "",
				}));

	const chartData = memberList
		.map((u, index) => {
			const assignedTasks = tasks.filter((t) => t.assigneeId === u.id);
			const completed = assignedTasks.filter(
				(t) => t.status === "completed",
			).length;
			const active = assignedTasks.length - completed;
			const isCurrentUser = Boolean(currentUserId && u.id === currentUserId);

			const parts = u.name.trim().split(" ");
			const firstName = parts[0];
			const lastInitial =
				parts.length > 1 && parts[1] ? ` ${parts[1][0]}.` : "";
			const displayName = isCurrentUser
				? `${firstName} (You)`
				: `${firstName}${lastInitial}`;

			const color = isCurrentUser
				? "#2563eb"
				: MEMBER_PALETTE[index % MEMBER_PALETTE.length];

			return {
				id: u.id,
				fullName: u.name,
				name: displayName,
				count: assignedTasks.length,
				active,
				completed,
				isCurrentUser,
				color,
			};
		})
		.sort((a, b) => b.count - a.count)
		.slice(0, 6);

	const maxVal = Math.max(...chartData.map((d) => d.count), 0);
	const { yMax, yTicks } = computeNiceYTicks(maxVal);

	const totalAssigned = chartData.reduce((acc, d) => acc + d.count, 0);
	const activeAssignees = chartData.filter((d) => d.count > 0).length;
	const avgWorkload =
		activeAssignees > 0 ? (totalAssigned / activeAssignees).toFixed(1) : "0";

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
					<Users size={16} />
				</div>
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
							data={chartData}
							margin={{ top: 22, right: 12, left: -22, bottom: 20 }}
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
								// eslint-disable-next-line @typescript-eslint/no-explicit-any
								formatter={
									((
										value: unknown,
										_: unknown,
										item: {
											payload?: {
												fullName?: string;
												active?: number;
												completed?: number;
											};
										},
									) => [
										`${Number(value) || 0} tasks (${
											item?.payload?.active || 0
										} active, ${item?.payload?.completed || 0} completed)`,
										item?.payload?.fullName || "Assignee",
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

			<div
				style={{
					fontSize: "11.5px",
					color: "var(--text-muted)",
					textAlign: "center",
					marginTop: "8px",
					paddingTop: "10px",
					borderTop: "1px solid var(--border-subtle)",
				}}
			>
				Active assignees:{" "}
				<strong style={{ color: "var(--text-primary)" }}>
					{activeAssignees} members
				</strong>
				{" • "}
				Average:{" "}
				<strong style={{ color: "var(--text-primary)" }}>
					{avgWorkload} tasks/member
				</strong>
			</div>
		</div>
	);
}
