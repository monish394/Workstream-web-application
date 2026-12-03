import { CheckCircle2, FolderKanban, Plus } from "lucide-react";
import type { GetServerSideProps } from "next";
import Link from "next/link";
import { getServerSession } from "next-auth/next";
import { useSession } from "next-auth/react";
import { useState } from "react";
import { MemberPriorityChart } from "@/components/analytics/MemberPriorityChart";
import { ProjectTasksLineChart } from "@/components/analytics/ProjectTasksLineChart";
import { TaskStatusPieChart } from "@/components/analytics/TaskStatusPieChart";
import { Avatar, Badge, PageLoader } from "@/components/layouts/AppLayout";
import { useActivities } from "@/hooks/activity";
import { useDashboardAnalytics } from "@/hooks/analytics";
import { useProjects } from "@/hooks/projects";
import { useStatuses } from "@/hooks/statuses";
import { useTasks } from "@/hooks/tasks";
import { useUsers } from "@/hooks/users";
import { authOptions } from "@/lib/auth";

export default function AdminDashboard() {
	const { data: session } = useSession();
	const [activityFilter, setActivityFilter] = useState<
		"all" | "mine" | "status" | "comments"
	>("all");
	const { data: analytics, isLoading: anLoading } = useDashboardAnalytics();
	const { projects = [], isLoading: pLoading } = useProjects();
	const { tasks = [], isLoading: tLoading } = useTasks();
	const { users = [], isLoading: uLoading } = useUsers();
	const { activities = [], isLoading: aLoading } = useActivities();
	const { statuses = [], isLoading: sLoading } = useStatuses();

	if (pLoading || tLoading || uLoading || aLoading || sLoading || anLoading) {
		return <PageLoader />;
	}

	const now = new Date();
	const totalProjects = analytics?.totalProjects ?? projects.length;
	const totalTasks = analytics?.totalTasks ?? tasks.length;
	const completedTasks =
		analytics?.completedTasks ??
		tasks.filter(
			(t) => t.status === "completed" || (t as any).status_slug === "completed",
		).length;
	const inProgressTasks =
		analytics?.inProgressTasks ??
		tasks.filter(
			(t) =>
				t.status === "in-progress" ||
				t.status === "in_progress" ||
				(t as any).status_slug === "in-progress" ||
				(t as any).status_slug === "in_progress",
		).length;
	const todoTasks =
		analytics?.todoTasks ??
		tasks.filter(
			(t) => t.status === "todo" || (t as any).status_slug === "todo",
		).length;

	// Overdue tasks: dueDate < now and status != completed
	const overdueTasks = tasks.filter((t) => {
		if (t.status === "completed" || (t as any).status_slug === "completed")
			return false;
		const due = t.dueDate || (t as any).due_date;
		return due && new Date(due) < now;
	});
	const overdueCount = analytics?.overdueTasks ?? overdueTasks.length;

	const highPriorityTasks =
		analytics?.priorityBreakdown?.high ??
		tasks.filter((t) => t.priority === "high").length;
	const medPriorityTasks =
		analytics?.priorityBreakdown?.medium ??
		tasks.filter((t) => t.priority === "medium").length;
	const lowPriorityTasks =
		analytics?.priorityBreakdown?.low ??
		tasks.filter((t) => t.priority === "low").length;

	// Empty state check
	if (totalProjects === 0) {
		return (
			<div
				className="glass-card"
				style={{
					padding: "64px 24px",
					textAlign: "center",
					display: "flex",
					flexDirection: "column",
					alignItems: "center",
					gap: "16px",
				}}
			>
				<div
					style={{
						width: "56px",
						height: "56px",
						borderRadius: "14px",
						background: "var(--tint-purple-bg)",
						color: "#7c3aed",
						display: "flex",
						alignItems: "center",
						justifyContent: "center",
					}}
				>
					<FolderKanban size={28} />
				</div>
				<h2
					style={{
						fontSize: "20px",
						fontWeight: 800,
						color: "var(--text-primary)",
					}}
				>
					Welcome to Admin Workspace
				</h2>
				<p
					style={{
						color: "var(--text-muted)",
						maxWidth: "420px",
						fontSize: "14px",
						lineHeight: 1.5,
					}}
				>
					No project data yet. Get started by creating your first organizational
					initiative and adding team members.
				</p>
				<Link
					href="/admin/projects"
					className="btn-primary"
					style={{
						marginTop: "8px",
						display: "inline-flex",
						alignItems: "center",
						gap: "6px",
					}}
				>
					<Plus size={15} /> Create your first project
				</Link>
			</div>
		);
	}

	return (
		<div style={{ display: "flex", flexDirection: "column", gap: "24px" }}>
			{/* Header */}
			<div
				style={{
					display: "flex",
					justifyContent: "space-between",
					alignItems: "center",
					flexWrap: "wrap",
					gap: "16px",
				}}
			>
				<div>
					<div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
						<h1
							style={{
								fontSize: "24px",
								fontWeight: 800,
								color: "var(--text-primary)",
							}}
						>
							Admin Workspace Dashboard
						</h1>
						<span
							style={{
								fontSize: "11px",
								fontWeight: 700,
								background: "var(--tint-purple-bg)",
								color: "#7c3aed",
								border: "1px solid var(--tint-purple-border)",
								padding: "3px 8px",
								borderRadius: "6px",
								textTransform: "uppercase",
								letterSpacing: "0.05em",
							}}
						>
							Workspace Scope
						</span>
					</div>
					<p
						style={{
							color: "var(--text-muted)",
							fontSize: "13.5px",
							marginTop: "4px",
						}}
					>
						High-level visibility across all organization projects, team
						members, deliverables, and overdue tasks.
					</p>
				</div>

				<div style={{ display: "flex", gap: "10px" }}>
					<Link
						href="/admin/projects?create=true"
						className="btn-primary"
						style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}
					>
						<Plus size={15} /> Create Project
					</Link>
					<Link href="/admin/members" className="btn-secondary">
						Manage Members
					</Link>
				</div>
			</div>

			{/* 4 KPI Cards as per Spec A1 */}
			<div
				style={{
					display: "grid",
					gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
					gap: "16px",
				}}
			>
				{/* Total Projects */}
				<div className="glass-card" style={{ padding: "20px" }}>
					<span
						style={{
							fontSize: "12px",
							fontWeight: 700,
							color: "var(--text-muted)",
							textTransform: "uppercase",
							letterSpacing: "0.04em",
						}}
					>
						Total Projects
					</span>
					<div
						style={{
							fontSize: "32px",
							fontWeight: 800,
							color: "var(--text-primary)",
							margin: "6px 0 4px",
						}}
					>
						{totalProjects}
					</div>
					<div style={{ fontSize: "12px", color: "#10b981", fontWeight: 600 }}>
						● {projects.filter((p) => p.status === "active").length} active
					</div>
				</div>

				{/* Total Tasks */}
				<div className="glass-card" style={{ padding: "20px" }}>
					<span
						style={{
							fontSize: "12px",
							fontWeight: 700,
							color: "var(--text-muted)",
							textTransform: "uppercase",
							letterSpacing: "0.04em",
						}}
					>
						Total Tasks
					</span>
					<div
						style={{
							fontSize: "32px",
							fontWeight: 800,
							color: "var(--text-primary)",
							margin: "6px 0 4px",
						}}
					>
						{totalTasks}
					</div>
					<div style={{ fontSize: "12px", color: "var(--text-muted)" }}>
						Across all projects
					</div>
				</div>

				{/* Completed */}
				<div className="glass-card" style={{ padding: "20px" }}>
					<span
						style={{
							fontSize: "12px",
							fontWeight: 700,
							color: "var(--text-muted)",
							textTransform: "uppercase",
							letterSpacing: "0.04em",
						}}
					>
						Completed
					</span>
					<div
						style={{
							fontSize: "32px",
							fontWeight: 800,
							color: "#10b981",
							margin: "6px 0 4px",
						}}
					>
						{completedTasks}
					</div>
					<div style={{ fontSize: "12px", color: "#10b981", fontWeight: 600 }}>
						{totalTasks > 0
							? Math.round((completedTasks / totalTasks) * 100)
							: 0}
						% completion rate
					</div>
				</div>

				{/* Overdue */}
				<div className="glass-card" style={{ padding: "20px" }}>
					<span
						style={{
							fontSize: "12px",
							fontWeight: 700,
							color: "var(--text-muted)",
							textTransform: "uppercase",
							letterSpacing: "0.04em",
						}}
					>
						Overdue
					</span>
					<div
						style={{
							fontSize: "32px",
							fontWeight: 800,
							color: overdueCount > 0 ? "#dc2626" : "var(--text-primary)",
							margin: "6px 0 4px",
						}}
					>
						{overdueCount}
					</div>
					<div
						style={{
							fontSize: "12px",
							color: overdueCount > 0 ? "#dc2626" : "#64748b",
						}}
					>
						{overdueCount > 0
							? "Requires immediate attention"
							: "All deliverables on schedule"}
					</div>
				</div>
			</div>

			{/* Analytics Section - Matching Reference Layout (Pie Chart | Activity Trend | Work Request Status) */}
			<div
				style={{
					display: "grid",
					gridTemplateColumns: "repeat(auto-fit, minmax(310px, 1fr))",
					gap: "20px",
				}}
			>
				{/* 1. Asset/Task Status Overview Pie Chart */}
				<TaskStatusPieChart
					tasks={tasks}
					statuses={statuses}
					title="Asset Status Overview"
				/>

				{/* 2. Project Tasks & Assignees Line Chart */}
				<ProjectTasksLineChart
					tasks={tasks}
					projects={projects}
					users={users}
					title="Project Deliverables"
					subtitle="Hover on a project to view tasks & assignees"
				/>

				{/* 3. Tasks by Priority Breakdown */}
				<MemberPriorityChart
					tasks={tasks}
					projects={projects}
					title="Tasks by Priority"
					subtitle="Urgency & deadline risk breakdown"
				/>
			</div>

			{/* Task Status Breakdown & Priority Section */}
			<div
				style={{
					display: "grid",
					gridTemplateColumns: "repeat(auto-fit, minmax(340px, 1fr))",
					gap: "20px",
				}}
			>
				{/* Task Status */}
				<div
					className="glass-card"
					style={{
						padding: "22px",
						display: "flex",
						flexDirection: "column",
						gap: "16px",
					}}
				>
					<h3
						style={{
							fontSize: "15px",
							fontWeight: 700,
							color: "var(--text-primary)",
						}}
					>
						Task Status Overview
					</h3>

					<div
						style={{
							display: "grid",
							gridTemplateColumns: "repeat(auto-fit, minmax(110px, 1fr))",
							gap: "10px",
						}}
					>
						{(statuses.length > 0
							? statuses
							: [
									{ id: "todo", label: "Todo", color: "var(--text-muted)" },
									{ id: "in-progress", label: "In Progress", color: "#7c3aed" },
									{ id: "completed", label: "Completed", color: "#059669" },
								]
						).map((s) => {
							const count =
								s.id === "todo"
									? todoTasks
									: s.id === "in-progress"
										? inProgressTasks
										: s.id === "completed"
											? completedTasks
											: tasks.filter((t) => {
													const ts = t.status || (t as any).status_slug || "";
													return ts === s.id;
												}).length;
							const styleMap: Record<
								string,
								{ bg: string; border: string; color: string; prefix: string }
							> = {
								todo: {
									bg: "var(--bg-subtle)",
									border: "var(--border-color)",
									color: "var(--text-primary)",
									prefix: "○ ",
								},
								"in-progress": {
									bg: "var(--tint-purple-bg)",
									border: "var(--tint-purple-border)",
									color: "#7c3aed",
									prefix: "◔ ",
								},
								completed: {
									bg: "var(--tint-green-bg)",
									border: "var(--tint-green-border)",
									color: "#059669",
									prefix: "● ",
								},
							};
							const st = styleMap[s.id] || {
								bg: "var(--bg-subtle)",
								border: "var(--border-color)",
								color: s.color || "#4f46e5",
								prefix: "◆ ",
							};
							return (
								<div
									key={s.id}
									style={{
										background: st.bg,
										padding: "14px 10px",
										borderRadius: "8px",
										border: `1px solid ${st.border}`,
										textAlign: "center",
									}}
								>
									<span
										style={{
											fontSize: "11px",
											fontWeight: 700,
											color: s.id === "todo" ? "#64748b" : st.color,
											textTransform: "uppercase",
										}}
									>
										{st.prefix}
										{s.label}
									</span>
									<div
										style={{
											fontSize: "22px",
											fontWeight: 800,
											color: st.color,
											marginTop: "4px",
										}}
									>
										{count}
									</div>
								</div>
							);
						})}
					</div>

					{/* Tasks by Priority */}
					<div style={{ marginTop: "6px" }}>
						<h4
							style={{
								fontSize: "12.5px",
								fontWeight: 700,
								color: "var(--text-label)",
								textTransform: "uppercase",
								letterSpacing: "0.04em",
								marginBottom: "8px",
							}}
						>
							Tasks by Priority
						</h4>
						<div
							style={{ display: "flex", flexDirection: "column", gap: "8px" }}
						>
							<div>
								<div
									style={{
										display: "flex",
										justifyContent: "space-between",
										fontSize: "12px",
										color: "var(--text-label)",
										marginBottom: "3px",
									}}
								>
									<span style={{ fontWeight: 600, color: "#dc2626" }}>
										High Priority
									</span>
									<span>{highPriorityTasks} tasks</span>
								</div>
								<div
									style={{
										height: "6px",
										background: "var(--bg-muted)",
										borderRadius: "999px",
										overflow: "hidden",
									}}
								>
									<div
										style={{
											width: `${totalTasks > 0 ? (highPriorityTasks / totalTasks) * 100 : 0}%`,
											height: "100%",
											background: "#dc2626",
										}}
									/>
								</div>
							</div>

							<div>
								<div
									style={{
										display: "flex",
										justifyContent: "space-between",
										fontSize: "12px",
										color: "var(--text-label)",
										marginBottom: "3px",
									}}
								>
									<span style={{ fontWeight: 600, color: "#d97706" }}>
										Medium Priority
									</span>
									<span>{medPriorityTasks} tasks</span>
								</div>
								<div
									style={{
										height: "6px",
										background: "var(--bg-muted)",
										borderRadius: "999px",
										overflow: "hidden",
									}}
								>
									<div
										style={{
											width: `${totalTasks > 0 ? (medPriorityTasks / totalTasks) * 100 : 0}%`,
											height: "100%",
											background: "#d97706",
										}}
									/>
								</div>
							</div>

							<div>
								<div
									style={{
										display: "flex",
										justifyContent: "space-between",
										fontSize: "12px",
										color: "var(--text-label)",
										marginBottom: "3px",
									}}
								>
									<span style={{ fontWeight: 600, color: "#2563eb" }}>
										Low Priority
									</span>
									<span>{lowPriorityTasks} tasks</span>
								</div>
								<div
									style={{
										height: "6px",
										background: "var(--bg-muted)",
										borderRadius: "999px",
										overflow: "hidden",
									}}
								>
									<div
										style={{
											width: `${totalTasks > 0 ? (lowPriorityTasks / totalTasks) * 100 : 0}%`,
											height: "100%",
											background: "#2563eb",
										}}
									/>
								</div>
							</div>
						</div>
					</div>
				</div>

				{/* Overdue Tasks List (as per A1) */}
				<div
					className="glass-card"
					style={{
						padding: "22px",
						display: "flex",
						flexDirection: "column",
						gap: "14px",
					}}
				>
					<div
						style={{
							display: "flex",
							justifyContent: "space-between",
							alignItems: "center",
						}}
					>
						<h3
							style={{
								fontSize: "15px",
								fontWeight: 700,
								color: "var(--text-primary)",
							}}
						>
							Overdue & Urgent Tasks
						</h3>
						<span
							style={{
								fontSize: "12px",
								fontWeight: 700,
								color: overdueTasks.length > 0 ? "#dc2626" : "#10b981",
							}}
						>
							{overdueTasks.length} Overdue
						</span>
					</div>

					{overdueTasks.length === 0 ? (
						<div
							style={{
								padding: "32px 16px",
								textAlign: "center",
								color: "var(--text-muted)",
								fontSize: "13px",
								background: "var(--bg-subtle)",
								borderRadius: "8px",
								display: "flex",
								alignItems: "center",
								justifyContent: "center",
								gap: "8px",
							}}
						>
							<CheckCircle2 size={16} color="#10b981" /> Outstanding! All
							organization tasks are currently on schedule.
						</div>
					) : (
						<div
							style={{ display: "flex", flexDirection: "column", gap: "8px" }}
						>
							{overdueTasks.slice(0, 4).map((task) => {
								const assignee = users.find((u) => u.id === task.assigneeId);
								const proj = projects.find((p) => p.id === task.projectId);
								const daysPast = Math.max(
									1,
									Math.round(
										(now.getTime() - new Date(task.dueDate).getTime()) /
											86400000,
									),
								);

								return (
									<div
										key={task.id}
										style={{
											padding: "10px 12px",
											background: "var(--tint-red-bg)",
											border: "1px solid var(--tint-red-border)",
											borderRadius: "8px",
											display: "flex",
											alignItems: "center",
											justifyContent: "space-between",
											gap: "10px",
										}}
									>
										<div>
											<div
												style={{
													fontSize: "13px",
													fontWeight: 700,
													color: "var(--tint-red-text)",
												}}
											>
												{task.title}
											</div>
											<div
												style={{
													fontSize: "11.5px",
													color: "var(--tint-red-text)",
													marginTop: "2px",
												}}
											>
												{proj?.name} • Assigned to{" "}
												{assignee?.name || "Unassigned"}
											</div>
										</div>
										<span
											style={{
												fontSize: "11px",
												fontWeight: 700,
												color: "#dc2626",
												background: "var(--bg-surface)",
												padding: "2px 8px",
												borderRadius: "4px",
												border: "1px solid var(--tint-red-border)",
												whiteSpace: "nowrap",
											}}
										>
											{daysPast} {daysPast === 1 ? "day" : "days"} overdue
										</span>
									</div>
								);
							})}
						</div>
					)}
				</div>
			</div>

			{/* Unified All Activities Feed */}
			<div className="glass-card" style={{ padding: "22px" }}>
				<div
					style={{
						display: "flex",
						justifyContent: "space-between",
						alignItems: "center",
						flexWrap: "wrap",
						gap: "12px",
						marginBottom: "16px",
					}}
				>
					<div>
						<div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
							<h3
								style={{
									fontSize: "16px",
									fontWeight: 800,
									color: "var(--text-primary)",
								}}
							>
								Workspace Activity Stream
							</h3>
							<span
								style={{
									fontSize: "11px",
									fontWeight: 700,
									background: "var(--tint-purple-bg)",
									color: "#7c3aed",
									padding: "2px 8px",
									borderRadius: "999px",
									border: "1px solid var(--tint-purple-border)",
								}}
							>
								Live
							</span>
						</div>
						<p
							style={{
								fontSize: "12px",
								color: "var(--text-muted)",
								marginTop: "2px",
							}}
						>
							All real-time actions, status updates, and comments across your
							workspace.
						</p>
					</div>

					<div
						style={{
							display: "flex",
							alignItems: "center",
							gap: "10px",
							flexWrap: "wrap",
						}}
					>
						{/* Quick Filter Tabs */}
						<div
							style={{
								display: "flex",
								background: "var(--bg-muted)",
								padding: "3px",
								borderRadius: "8px",
								gap: "2px",
								flexWrap: "wrap",
							}}
						>
							<button
								type="button"
								onClick={() => setActivityFilter("all")}
								style={{
									border: "none",
									padding: "4px 10px",
									fontSize: "12px",
									fontWeight: 600,
									borderRadius: "6px",
									cursor: "pointer",
									background:
										activityFilter === "all"
											? "var(--bg-surface)"
											: "transparent",
									color:
										activityFilter === "all"
											? "var(--text-primary)"
											: "var(--text-muted)",
									boxShadow:
										activityFilter === "all"
											? "0 1px 2px rgba(0,0,0,0.08)"
											: "none",
								}}
							>
								All
							</button>
							<button
								type="button"
								onClick={() => setActivityFilter("mine")}
								style={{
									border: "none",
									padding: "4px 10px",
									fontSize: "12px",
									fontWeight: 600,
									borderRadius: "6px",
									cursor: "pointer",
									background:
										activityFilter === "mine"
											? "var(--bg-surface)"
											: "transparent",
									color: activityFilter === "mine" ? "#7c3aed" : "#64748b",
									boxShadow:
										activityFilter === "mine"
											? "0 1px 2px rgba(0,0,0,0.08)"
											: "none",
								}}
							>
								Involving You
							</button>
							<button
								type="button"
								onClick={() => setActivityFilter("status")}
								style={{
									border: "none",
									padding: "4px 10px",
									fontSize: "12px",
									fontWeight: 600,
									borderRadius: "6px",
									cursor: "pointer",
									background:
										activityFilter === "status"
											? "var(--bg-surface)"
											: "transparent",
									color:
										activityFilter === "status"
											? "var(--text-primary)"
											: "var(--text-muted)",
									boxShadow:
										activityFilter === "status"
											? "0 1px 2px rgba(0,0,0,0.08)"
											: "none",
								}}
							>
								Status
							</button>
							<button
								type="button"
								onClick={() => setActivityFilter("comments")}
								style={{
									border: "none",
									padding: "4px 10px",
									fontSize: "12px",
									fontWeight: 600,
									borderRadius: "6px",
									cursor: "pointer",
									background:
										activityFilter === "comments"
											? "var(--bg-surface)"
											: "transparent",
									color:
										activityFilter === "comments"
											? "var(--text-primary)"
											: "var(--text-muted)",
									boxShadow:
										activityFilter === "comments"
											? "0 1px 2px rgba(0,0,0,0.08)"
											: "none",
								}}
							>
								Comments
							</button>
						</div>

						<Link
							href="/admin/activities"
							style={{
								fontSize: "12.5px",
								fontWeight: 600,
								color: "#7c3aed",
								textDecoration: "none",
								whiteSpace: "nowrap",
								display: "inline-flex",
								alignItems: "center",
							}}
						>
							View Full Audit Log →
						</Link>
					</div>
				</div>

				{/* Activity Feed List - Sorted Newest First */}
				{(() => {
					const currentUserId = session?.user?.id;
					const sorted = [...activities].sort(
						(a, b) =>
							new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
					);

					const filtered = sorted.filter((act) => {
						if (activityFilter === "mine") {
							return (
								act.userId === currentUserId ||
								act.targetUserId === currentUserId
							);
						}
						if (activityFilter === "status") {
							return (
								act.type === "status_changed" || act.type === "task_completed"
							);
						}
						if (activityFilter === "comments") {
							return act.type === "comment_added";
						}
						return true;
					});

					if (filtered.length === 0) {
						return (
							<div
								style={{
									padding: "36px 20px",
									textAlign: "center",
									color: "var(--text-muted)",
									fontSize: "13px",
									background: "var(--bg-subtle)",
									borderRadius: "8px",
								}}
							>
								No activities match the selected filter.
							</div>
						);
					}

					return (
						<div
							style={{
								display: "flex",
								flexDirection: "column",
								gap: "10px",
								maxHeight: "520px",
								overflowY: "auto",
								paddingRight: "4px",
							}}
						>
							{filtered.slice(0, 15).map((act) => {
								const u = users.find((user) => user.id === act.userId);
								const p = projects.find((proj) => proj.id === act.projectId);
								const isMyActivity =
									act.userId === currentUserId ||
									act.targetUserId === currentUserId;

								return (
									<div
										key={act.id}
										style={{
											display: "flex",
											alignItems: "center",
											gap: "12px",
											padding: "12px 16px",
											background: isMyActivity
												? "var(--tint-purple-bg)"
												: "var(--bg-surface)",
											border: isMyActivity
												? "1.5px solid var(--tint-purple-border)"
												: "1px solid var(--border-color)",
											borderRadius: "10px",
											boxShadow: isMyActivity
												? "0 2px 8px rgba(124, 58, 237, 0.08)"
												: "none",
											transition: "all 0.15s ease",
										}}
									>
										<Avatar name={u?.name || "User"} size={32} />
										<div style={{ flex: 1, minWidth: 0 }}>
											<div
												style={{
													fontSize: "13px",
													color: "var(--text-primary)",
													display: "flex",
													alignItems: "center",
													flexWrap: "wrap",
													gap: "6px",
												}}
											>
												<strong
													style={{
														color: isMyActivity
															? "var(--tint-purple-text)"
															: "var(--text-primary)",
													}}
												>
													{u?.name || "Team Member"}
												</strong>
												{isMyActivity && (
													<span
														style={{
															fontSize: "10px",
															fontWeight: 800,
															background: "#7c3aed",
															color: "#ffffff",
															padding: "1px 6px",
															borderRadius: "4px",
															letterSpacing: "0.04em",
														}}
													>
														YOU
													</span>
												)}
												<span style={{ color: "var(--text-secondary)" }}>
													{act.message}
												</span>
											</div>
											<div
												style={{
													fontSize: "11px",
													color: "var(--text-muted)",
													marginTop: "3px",
													display: "flex",
													alignItems: "center",
													gap: "8px",
												}}
											>
												<span>
													{new Date(act.createdAt).toLocaleString([], {
														dateStyle: "medium",
														timeStyle: "short",
													})}
												</span>
												{p && (
													<>
														<span>•</span>
														<span
															style={{
																color: "var(--text-muted)",
																fontWeight: 500,
															}}
														>
															{p.name}
														</span>
													</>
												)}
												{act.taskId && (
													<>
														<span>•</span>
														<Link
															href={`/admin/tasks/${act.taskId}`}
															style={{
																color: "#7c3aed",
																fontWeight: 600,
																textDecoration: "none",
															}}
														>
															View Task →
														</Link>
													</>
												)}
											</div>
										</div>
										<Badge label={act.type.replace("_", " ")} />
									</div>
								);
							})}
						</div>
					);
				})()}
			</div>
		</div>
	);
}

export const getServerSideProps: GetServerSideProps = async (context) => {
	try {
		const session = await getServerSession(
			context.req,
			context.res,
			authOptions,
		);

		if (!session?.user) {
			return {
				redirect: {
					destination: "/auth/login",
					permanent: false,
				},
			};
		}

		if (session.user.role !== "admin") {
			return {
				redirect: {
					destination: "/member/dashboard",
					permanent: false,
				},
			};
		}

		return {
			props: {},
		};
	} catch (err) {
		console.error("Admin dashboard getServerSideProps error:", err);
		return {
			redirect: {
				destination: "/auth/login",
				permanent: false,
			},
		};
	}
};
