import { ArrowRight, Bell } from "lucide-react";
import type { GetServerSideProps } from "next";
import Link from "next/link";
import { getServerSession } from "next-auth/next";
import { useSession } from "next-auth/react";
import { ActivityTrendChart } from "@/components/analytics/ActivityTrendChart";
import { MemberPriorityChart } from "@/components/analytics/MemberPriorityChart";
import { TaskStatusPieChart } from "@/components/analytics/TaskStatusPieChart";
import { Badge, PageLoader } from "@/components/layouts/AppLayout";
import { useActivities } from "@/hooks/activity";
import { useDashboardAnalytics } from "@/hooks/analytics";
import { useProjects } from "@/hooks/projects";
import { useStatuses } from "@/hooks/statuses";
import { useTasks } from "@/hooks/tasks";
import { authOptions } from "@/lib/auth";

export default function MemberDashboard() {
	const { data: session } = useSession();
	const currentUserId = session?.user?.id || "";
	const currentUserName = session?.user?.name || "Member";

	const { data: analytics, isLoading: anLoading } = useDashboardAnalytics();
	const { tasks: allTasks = [], isLoading: tLoading } = useTasks();
	const { projects: allProjects = [], isLoading: pLoading } = useProjects();
	const { activities: allActivities = [], isLoading: aLoading } =
		useActivities();
	const { statuses = [] } = useStatuses();

	if (tLoading || pLoading || aLoading || anLoading) {
		return <PageLoader />;
	}

	const now = new Date();

	// Personal data scope: ONLY tasks assigned to the logged-in member
	const myTasks = currentUserId
		? allTasks.filter(
				(t) =>
					String(t.assigneeId || (t as any).assignee_id) ===
					String(currentUserId),
			)
		: [];

	const myCompleted =
		analytics?.completedTasks ??
		myTasks.filter(
			(t) => t.status === "completed" || (t as any).status_slug === "completed",
		).length;
	const myInProgress =
		analytics?.inProgressTasks ??
		myTasks.filter(
			(t) =>
				t.status === "in-progress" ||
				t.status === "in_progress" ||
				(t as any).status_slug === "in-progress" ||
				(t as any).status_slug === "in_progress",
		).length;
	const myTodo =
		analytics?.todoTasks ??
		myTasks.filter(
			(t) => t.status === "todo" || (t as any).status_slug === "todo",
		).length;

	// Overdue personal tasks
	const myOverdue = myTasks.filter((t) => {
		if (t.status === "completed" || (t as any).status_slug === "completed")
			return false;
		const due = t.dueDate || (t as any).due_date;
		return due && new Date(due) < now;
	});
	const myOverdueCount = analytics?.overdueTasks ?? myOverdue.length;

	// Projects I am added to (safely checking memberIds, member_ids, and created_by)
	const projectsImOn = currentUserId
		? allProjects.filter((p) => {
				const ids = Array.isArray(p.memberIds)
					? p.memberIds
					: Array.isArray((p as any).member_ids)
						? (p as any).member_ids
						: [];
				return (
					ids.some((id: any) => String(id) === String(currentUserId)) ||
					String(p.createdBy || (p as any).created_by) === String(currentUserId)
				);
			})
		: [];

	// Personal priority breakdown
	const myHighPriority =
		analytics?.priorityBreakdown?.high ??
		myTasks.filter((t) => t.priority === "high").length;
	const myMedPriority =
		analytics?.priorityBreakdown?.medium ??
		myTasks.filter((t) => t.priority === "medium").length;
	const myLowPriority =
		analytics?.priorityBreakdown?.low ??
		myTasks.filter((t) => t.priority === "low").length;

	// Personal activities only — including tasks assigned to member by admin, sorted newest first
	const myActivities = allActivities
		.filter(
			(a) =>
				!currentUserId ||
				!a.userId ||
				a.userId === currentUserId ||
				a.targetUserId === currentUserId ||
				myTasks.some((t) => t.id === a.taskId),
		)
		.sort(
			(a, b) =>
				new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
		);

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
							My Workspace Dashboard
						</h1>
						<span
							style={{
								fontSize: "11px",
								fontWeight: 700,
								background: "var(--tint-teal-bg)",
								color: "#0d9488",
								border: "1px solid var(--tint-teal-border)",
								padding: "3px 8px",
								borderRadius: "6px",
								textTransform: "uppercase",
								letterSpacing: "0.05em",
							}}
						>
							Personal Scope
						</span>
					</div>
					<p
						style={{
							color: "var(--text-muted)",
							fontSize: "13.5px",
							marginTop: "4px",
						}}
					>
						Welcome back, {currentUserName}. Track your assigned workload,
						upcoming milestones, and personal progress.
					</p>
				</div>

				<div style={{ display: "flex", gap: "10px" }}>
					<Link
						href="/member/tasks"
						className="btn-teal"
						style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}
					>
						My Tasks Board <ArrowRight size={14} />
					</Link>
					<Link href="/member/projects" className="btn-secondary">
						My Projects
					</Link>
				</div>
			</div>

			{/* 4 Personal KPI Cards as per Spec M1 */}
			<div
				style={{
					display: "grid",
					gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
					gap: "16px",
				}}
			>
				{/* My Tasks */}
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
						My Tasks
					</span>
					<div
						style={{
							fontSize: "32px",
							fontWeight: 800,
							color: "var(--text-primary)",
							margin: "6px 0 4px",
						}}
					>
						{myTasks.length}
					</div>
					<div style={{ fontSize: "12px", color: "#0d9488", fontWeight: 600 }}>
						Assigned directly to you
					</div>
				</div>

				{/* My Completed */}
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
						My Completed
					</span>
					<div
						style={{
							fontSize: "32px",
							fontWeight: 800,
							color: "#10b981",
							margin: "6px 0 4px",
						}}
					>
						{myCompleted}
					</div>
					<div style={{ fontSize: "12px", color: "#10b981", fontWeight: 600 }}>
						{myTasks.length > 0
							? Math.round((myCompleted / myTasks.length) * 100)
							: 0}
						% completion rate
					</div>
				</div>

				{/* My Overdue */}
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
						My Overdue
					</span>
					<div
						style={{
							fontSize: "32px",
							fontWeight: 800,
							color:
								myOverdueCount > 0
									? "var(--tint-red-text)"
									: "var(--text-primary)",
							margin: "6px 0 4px",
						}}
					>
						{myOverdueCount}
					</div>
					<div
						style={{
							fontSize: "12px",
							color:
								myOverdueCount > 0
									? "var(--tint-red-text)"
									: "var(--text-muted)",
						}}
					>
						{myOverdueCount > 0 ? "Past delivery target" : "No overdue tasks"}
					</div>
				</div>

				{/* Projects I'm On */}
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
						Projects I'm On
					</span>
					<div
						style={{
							fontSize: "32px",
							fontWeight: 800,
							color: "var(--text-primary)",
							margin: "6px 0 4px",
						}}
					>
						{projectsImOn.length}
					</div>
					<div style={{ fontSize: "12px", color: "#0d9488" }}>
						Active collaborations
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
					tasks={myTasks}
					statuses={statuses}
					title="My Task Status Overview"
				/>

				{/* 2. My Tasks by Priority Breakdown */}
				<MemberPriorityChart
					tasks={myTasks}
					projects={allProjects}
					title="My Tasks by Priority"
					subtitle="Urgency & deadline risk breakdown"
				/>

				{/* 3. My Activity Trend (7-Day) */}
				<ActivityTrendChart
					activities={myActivities}
					title="My Activity Trend"
					subtitle="Your task updates & events (last 7 days)"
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
				{/* My Task Status */}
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
						My Task Status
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
									? myTodo
									: s.id === "in-progress"
										? myInProgress
										: s.id === "completed"
											? myCompleted
											: myTasks.filter((t) => {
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
									color: "#6d28d9",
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
											color:
												s.id === "todo"
													? "#64748b"
													: s.id === "in-progress"
														? "#7c3aed"
														: st.color,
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

					{/* My Tasks by Priority */}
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
							My Tasks by Priority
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
									<span>{myHighPriority} tasks</span>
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
											width: `${myTasks.length > 0 ? (myHighPriority / myTasks.length) * 100 : 0}%`,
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
									<span>{myMedPriority} tasks</span>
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
											width: `${myTasks.length > 0 ? (myMedPriority / myTasks.length) * 100 : 0}%`,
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
									<span>{myLowPriority} tasks</span>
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
											width: `${myTasks.length > 0 ? (myLowPriority / myTasks.length) * 100 : 0}%`,
											height: "100%",
											background: "#2563eb",
										}}
									/>
								</div>
							</div>
						</div>
					</div>
				</div>

				{/* My Assigned / Overdue List (as per M1) */}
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
							My Assigned / Overdue
						</h3>
						<Link
							href="/member/tasks"
							style={{
								fontSize: "12.5px",
								fontWeight: 600,
								color: "#0d9488",
								display: "inline-flex",
								alignItems: "center",
								gap: "4px",
							}}
						>
							Open Task List <ArrowRight size={13} />
						</Link>
					</div>

					<div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
						{myTasks.length === 0 ? (
							<div
								style={{
									padding: "24px 16px",
									textAlign: "center",
									color: "var(--text-muted)",
									fontSize: "13px",
									background: "var(--bg-subtle)",
									borderRadius: "8px",
								}}
							>
								No assigned tasks yet. You're all caught up!
							</div>
						) : (
							myTasks.slice(0, 5).map((task) => {
								const proj = allProjects.find((p) => p.id === task.projectId);
								const isOverdue =
									new Date(task.dueDate) < now && task.status !== "completed";

								return (
									<div
										key={task.id}
										style={{
											padding: "10px 12px",
											background: isOverdue
												? "var(--tint-red-bg)"
												: "var(--bg-subtle)",
											border: isOverdue
												? "1px solid var(--tint-red-border)"
												: "1px solid var(--border-color)",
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
													color: isOverdue
														? "var(--tint-red-text)"
														: "var(--text-primary)",
												}}
											>
												{task.title}
											</div>
											<div
												style={{
													fontSize: "11.5px",
													color: "var(--text-muted)",
													marginTop: "2px",
												}}
											>
												{proj?.name} • Due{" "}
												{new Date(task.dueDate).toLocaleDateString([], {
													month: "short",
													day: "numeric",
												})}
											</div>
										</div>
										<Badge label={task.status} />
									</div>
								);
							})
						)}
					</div>
				</div>
			</div>

			{/* Recent Activity (as per M1) */}
			<div className="glass-card" style={{ padding: "22px" }}>
				<div
					style={{
						display: "flex",
						justifyContent: "space-between",
						alignItems: "center",
						marginBottom: "16px",
					}}
				>
					<h3
						style={{
							fontSize: "15px",
							fontWeight: 700,
							color: "var(--text-primary)",
						}}
					>
						Recent Activity
					</h3>
					<Link
						href="/member/activities"
						style={{
							fontSize: "12.5px",
							fontWeight: 600,
							color: "#0d9488",
							display: "inline-flex",
							alignItems: "center",
							gap: "4px",
						}}
					>
						View All <ArrowRight size={13} />
					</Link>
				</div>

				<div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
					{myActivities.length === 0 ? (
						<div
							style={{
								padding: "32px 16px",
								textAlign: "center",
								color: "var(--text-muted)",
								fontSize: "13px",
								background: "var(--bg-subtle)",
								borderRadius: "8px",
							}}
						>
							No activity recorded for your workspace tasks yet.
						</div>
					) : (
						myActivities.slice(0, 10).map((act) => {
							const isMyDirectActivity = Boolean(
								act.actorName &&
									currentUserName &&
									act.actorName.trim().toLowerCase() ===
										currentUserName.trim().toLowerCase(),
							);
							return (
								<div
									key={act.id}
									style={{
										display: "flex",
										alignItems: "center",
										gap: "12px",
										padding: "12px 16px",
										background: isMyDirectActivity
											? "var(--tint-teal-bg)"
											: "var(--bg-surface)",
										border: isMyDirectActivity
											? "1.5px solid var(--tint-teal-border)"
											: "1px solid var(--border-color)",
										borderRadius: "10px",
										boxShadow: isMyDirectActivity
											? "0 2px 8px rgba(13, 148, 136, 0.08)"
											: "none",
										transition: "all 0.15s ease",
									}}
								>
									<div
										style={{
											width: "34px",
											height: "34px",
											borderRadius: "8px",
											background: isMyDirectActivity
												? "var(--tint-teal-bg)"
												: "var(--bg-muted)",
											display: "flex",
											alignItems: "center",
											justifyContent: "center",
											flexShrink: 0,
										}}
									>
										<Bell
											size={16}
											color={isMyDirectActivity ? "#0d9488" : "#64748b"}
										/>
									</div>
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
											{isMyDirectActivity ? (
												<span
													style={{
														fontSize: "10px",
														fontWeight: 800,
														background: "#0d9488",
														color: "#ffffff",
														padding: "1px 6px",
														borderRadius: "4px",
														letterSpacing: "0.04em",
													}}
												>
													YOU
												</span>
											) : act.actorName ? (
												<span
													style={{
														fontSize: "10px",
														fontWeight: 800,
														background: "var(--bg-muted)",
														color: "var(--text-label)",
														padding: "1px 6px",
														borderRadius: "4px",
														letterSpacing: "0.04em",
													}}
												>
													{act.actorName}
												</span>
											) : null}
											<span>{act.message}</span>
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
											{act.taskId && (
												<>
													<span>•</span>
													<Link
														href={`/member/tasks/${act.taskId}`}
														style={{
															color: "#0d9488",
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
						})
					)}
				</div>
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

		return {
			props: {},
		};
	} catch (err) {
		console.error("Member dashboard getServerSideProps error:", err);
		return {
			redirect: {
				destination: "/auth/login",
				permanent: false,
			},
		};
	}
};
