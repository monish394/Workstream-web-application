import {
	ArrowRight,
	CheckCircle2,
	ExternalLink,
	Eye,
	Info,
	Lock,
	Search,
	UserCheck,
} from "lucide-react";
import type { GetServerSideProps } from "next";
import Link from "next/link";
import { getServerSession } from "next-auth/next";
import { useSession } from "next-auth/react";
import { useMemo, useState } from "react";
import ConfirmModal from "@/components/common/ConfirmModal";
import { Avatar, Badge, PageLoader } from "@/components/layouts/AppLayout";
import { useProjects } from "@/hooks/projects";
import {
	getStatusesForProject,
	useStatuses,
	validateOneStepForwardTransition,
} from "@/hooks/statuses";
import { useTasks, useUpdateTaskStatus } from "@/hooks/tasks";
import { useDebouncedValue } from "@/hooks/useDebouncedValue";
import { useUsers } from "@/hooks/users";
import { authOptions } from "@/lib/auth";
import { toast } from "@/lib/toast";
import type { TaskStatusConfig } from "@/types/status";
import type { Task } from "@/types/task";

const getStatusBadgeStyle = (
	status?: string,
	statusesList?: TaskStatusConfig[],
) => {
	if (statusesList) {
		const found = statusesList.find((s) => s.id === status);
		if (found) {
			if (found.id === "completed") {
				return {
					bg: "var(--tint-green-bg)",
					border: "var(--tint-green-border)",
					color: "var(--tint-green-text)",
				};
			}
			if (found.id === "in-progress") {
				return {
					bg: "var(--tint-blue-bg)",
					border: "var(--tint-blue-border)",
					color: "var(--tint-blue-text)",
				};
			}
			if (found.id === "todo") {
				return {
					bg: "var(--bg-subtle)",
					border: "var(--border-strong)",
					color: "var(--text-label)",
				};
			}
			return {
				bg: `${found.color}15`,
				border: `${found.color}45`,
				color: found.color,
			};
		}
	}
	switch (status) {
		case "completed":
			return {
				bg: "var(--tint-green-bg)",
				border: "var(--tint-green-border)",
				color: "var(--tint-green-text)",
			};
		case "in-progress":
			return {
				bg: "var(--tint-blue-bg)",
				border: "var(--tint-blue-border)",
				color: "var(--tint-blue-text)",
			};
		default:
			return {
				bg: "var(--bg-subtle)",
				border: "var(--border-strong)",
				color: "var(--text-label)",
			};
	}
};

const getStatusLabel = (s?: string, statusesList?: TaskStatusConfig[]) => {
	if (statusesList) {
		const found = statusesList.find((x) => x.id === s);
		if (found) return found.label;
	}
	switch (s) {
		case "todo":
			return "To Do";
		case "in-progress":
			return "In Progress";
		case "completed":
			return "Completed";
		default:
			return s || "";
	}
};

export default function MemberTasksPage() {
	const { data: session } = useSession();

	// Filters
	const [statusFilter, setStatusFilter] = useState<string>("all");
	const [priorityFilter, setPriorityFilter] = useState<string>("all");
	const [projectFilter, setProjectFilter] = useState<string>("all");
	const [searchQuery, setSearchQuery] = useState("");
	const debouncedSearchQuery = useDebouncedValue(searchQuery, 500);

	// Confirmation modal state
	const [confirmStatusData, setConfirmStatusData] = useState<{
		task: Task;
		nextStatus: Task["status"];
	} | null>(null);

	const { tasks: allTasks = [], isLoading: tLoading } = useTasks();
	const { projects: allProjects = [], isLoading: pLoading } = useProjects();
	const { users: allUsers = [], isLoading: uLoading } = useUsers();
	const { statuses = [] } = useStatuses();
	const updateStatusMutation = useUpdateTaskStatus();

	const handleConfirmStatusChange = () => {
		if (!confirmStatusData) return;
		const nextLabel = getStatusLabel(confirmStatusData.nextStatus, statuses);
		updateStatusMutation.mutate(
			{
				taskId: confirmStatusData.task.id,
				status: confirmStatusData.nextStatus,
				userId: currentUserId,
			},
			{
				onSuccess: () => {
					toast.success(`Task status updated to "${nextLabel}"`);
				},
				onError: () => {
					toast.error("Failed to update task status");
				},
				onSettled: () => setConfirmStatusData(null),
			},
		);
	};

	// Accurately resolve current user by session id or email
	const currentUser = useMemo(() => {
		if (session?.user?.id) {
			const u = allUsers.find((user) => user.id === session.user.id);
			if (u) return u;
		}
		if (session?.user?.email) {
			const u = allUsers.find(
				(user) =>
					user.email.toLowerCase() === session.user.email?.toLowerCase(),
			);
			if (u) return u;
		}
		return allUsers.find((u) => u.id === session?.user?.id) || null;
	}, [session, allUsers]);

	const currentUserId = currentUser?.id || session?.user?.id || "";

	// Tasks counts
	const myTasksCount = allTasks.filter(
		(t) => t.assigneeId === currentUserId,
	).length;

	// Filter tasks: Strictly restricted to assigned tasks only
	const filteredTasks = useMemo(() => {
		const scoped = allTasks.filter((t) => t.assigneeId === currentUserId);

		const sorted = [...scoped].sort((a, b) => {
			return (
				new Date(b.createdAt || 0).getTime() -
				new Date(a.createdAt || 0).getTime()
			);
		});

		return sorted.filter((t) => {
			const matchesStatus = statusFilter === "all" || t.status === statusFilter;
			const matchesPriority =
				priorityFilter === "all" || t.priority === priorityFilter;
			const matchesProject =
				projectFilter === "all" || t.projectId === projectFilter;
			const matchesSearch =
				t.title.toLowerCase().includes(debouncedSearchQuery.toLowerCase()) ||
				t.description
					.toLowerCase()
					.includes(debouncedSearchQuery.toLowerCase());
			return (
				matchesStatus && matchesPriority && matchesProject && matchesSearch
			);
		});
	}, [
		allTasks,
		currentUserId,
		statusFilter,
		priorityFilter,
		projectFilter,
		debouncedSearchQuery,
	]);

	if (tLoading || pLoading || uLoading) {
		return <PageLoader />;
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
								fontSize: "22px",
								fontWeight: 800,
								color: "var(--text-primary)",
							}}
						>
							Tasks Management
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
								letterSpacing: "0.04em",
							}}
						>
							{myTasksCount} Assigned to You
						</span>
					</div>
					<p
						style={{
							color: "var(--text-muted)",
							fontSize: "13.5px",
							marginTop: "4px",
						}}
					>
						Manage your assigned tasks and track team deliverables. You have
						permission to update the status of your assigned tasks.
					</p>
				</div>

				<Link
					href="/member/projects"
					className="btn-teal"
					style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}
				>
					<span>Browse All Projects</span>
					<ArrowRight size={15} />
				</Link>
			</div>

			{/* Filter Toolbar: Scope Tabs + Search + Dropdown Filters */}
			<div
				style={{
					display: "flex",
					flexDirection: "column",
					gap: "14px",
					padding: "16px",
					background: "var(--bg-surface)",
					borderRadius: "12px",
					border: "1px solid var(--border-color)",
				}}
			>
				{/* Top Controls: Scope Selector & Search */}
				<div
					style={{
						display: "flex",
						justifyContent: "space-between",
						alignItems: "center",
						flexWrap: "wrap",
						gap: "12px",
					}}
				>
					{/* Assigned Tasks Indicator */}
					<div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
						<div
							style={{
								padding: "6px 14px",
								borderRadius: "7px",
								fontSize: "12.5px",
								fontWeight: 700,
								border: "1px solid var(--tint-teal-border)",
								background: "var(--tint-teal-bg)",
								color: "#0f766e",
								display: "inline-flex",
								alignItems: "center",
								gap: "6px",
							}}
						>
							<UserCheck size={15} />
							<span>My Assigned Tasks ({myTasksCount})</span>
						</div>
					</div>

					{/* Search */}
					<div
						style={{
							display: "flex",
							alignItems: "center",
							gap: "10px",
							flex: 1,
							minWidth: "220px",
							maxWidth: "400px",
							position: "relative",
						}}
					>
						<Search
							size={15}
							style={{
								position: "absolute",
								left: "12px",
								color: "var(--text-faint)",
							}}
						/>
						<input
							type="text"
							placeholder="Search tasks by title or scope..."
							value={searchQuery}
							onChange={(e) => setSearchQuery(e.target.value)}
							className="tf-input"
							style={{
								paddingLeft: "34px",
								height: "34px",
								fontSize: "12.5px",
							}}
						/>
					</div>
				</div>

				{/* Secondary Dropdown Filters */}
				<div
					style={{
						display: "flex",
						alignItems: "center",
						gap: "12px",
						flexWrap: "wrap",
						paddingTop: "10px",
						borderTop: "1px solid var(--border-subtle)",
					}}
				>
					{/* Status Filter */}
					<div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
						<span
							style={{
								fontSize: "12px",
								fontWeight: 600,
								color: "var(--text-muted)",
							}}
						>
							Status:
						</span>
						<select
							value={statusFilter}
							onChange={(e) => setStatusFilter(e.target.value)}
							className="tf-input"
							style={{
								width: "auto",
								padding: "4px 10px",
								fontSize: "12px",
								height: "32px",
							}}
						>
							<option value="all">All Statuses</option>
							{statuses.map((s) => (
								<option key={s.id} value={s.id}>
									{s.label}
								</option>
							))}
						</select>
					</div>

					{/* Priority Filter */}
					<div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
						<span
							style={{
								fontSize: "12px",
								fontWeight: 600,
								color: "var(--text-muted)",
							}}
						>
							Priority:
						</span>
						<select
							value={priorityFilter}
							onChange={(e) => setPriorityFilter(e.target.value)}
							className="tf-input"
							style={{
								width: "auto",
								padding: "4px 10px",
								fontSize: "12px",
								height: "32px",
							}}
						>
							<option value="all">All Priorities</option>
							<option value="high">High</option>
							<option value="medium">Medium</option>
							<option value="low">Low</option>
						</select>
					</div>

					{/* Project Filter */}
					<div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
						<span
							style={{
								fontSize: "12px",
								fontWeight: 600,
								color: "var(--text-muted)",
							}}
						>
							Project:
						</span>
						<select
							value={projectFilter}
							onChange={(e) => setProjectFilter(e.target.value)}
							className="tf-input"
							style={{
								width: "auto",
								padding: "4px 10px",
								fontSize: "12px",
								height: "32px",
							}}
						>
							<option value="all">All Projects</option>
							{allProjects.map((p) => (
								<option key={p.id} value={p.id}>
									{p.name}
								</option>
							))}
						</select>
					</div>
				</div>
			</div>

			{/* Tasks Table */}
			<div
				className="glass-card"
				style={{
					overflowX: "auto",
					borderRadius: "12px",
					border: "1px solid var(--border-color)",
					background: "var(--bg-surface)",
				}}
			>
				{filteredTasks.length === 0 ? (
					<div
						style={{
							padding: "48px 20px",
							textAlign: "center",
							color: "var(--text-muted)",
						}}
					>
						You currently have no tasks assigned matching the selected filters.
					</div>
				) : (
					<table
						style={{
							width: "100%",
							minWidth: "1000px",
							borderCollapse: "collapse",
							fontSize: "13px",
							tableLayout: "fixed",
						}}
					>
						<colgroup>
							<col style={{ width: "27%" }} />
							<col style={{ width: "16%" }} />
							<col style={{ width: "15%" }} />
							<col style={{ width: "15%" }} />
							<col style={{ width: "9%" }} />
							<col style={{ width: "9%" }} />
							<col style={{ width: "9%" }} />
						</colgroup>
						<thead>
							<tr
								style={{
									background: "var(--bg-subtle)",
									borderBottom: "1px solid var(--border-color)",
									color: "var(--text-muted)",
								}}
							>
								<th
									style={{
										padding: "13px 16px 13px 20px",
										fontWeight: 700,
										fontSize: "11px",
										letterSpacing: "0.05em",
										textTransform: "uppercase",
										textAlign: "left",
										verticalAlign: "middle",
										whiteSpace: "nowrap",
									}}
								>
									Task Details
								</th>
								<th
									style={{
										padding: "13px 16px",
										fontWeight: 700,
										fontSize: "11px",
										letterSpacing: "0.05em",
										textTransform: "uppercase",
										textAlign: "left",
										verticalAlign: "middle",
										whiteSpace: "nowrap",
									}}
								>
									Project
								</th>
								<th
									style={{
										padding: "13px 16px",
										fontWeight: 700,
										fontSize: "11px",
										letterSpacing: "0.05em",
										textTransform: "uppercase",
										textAlign: "left",
										verticalAlign: "middle",
										whiteSpace: "nowrap",
									}}
								>
									Assignee
								</th>
								<th
									style={{
										padding: "13px 16px",
										fontWeight: 700,
										fontSize: "11px",
										letterSpacing: "0.05em",
										textTransform: "uppercase",
										textAlign: "center",
										verticalAlign: "middle",
										whiteSpace: "nowrap",
									}}
								>
									Status
								</th>
								<th
									style={{
										padding: "13px 16px",
										fontWeight: 700,
										fontSize: "11px",
										letterSpacing: "0.05em",
										textTransform: "uppercase",
										textAlign: "center",
										verticalAlign: "middle",
										whiteSpace: "nowrap",
									}}
								>
									Priority
								</th>
								<th
									style={{
										padding: "13px 16px",
										fontWeight: 700,
										fontSize: "11px",
										letterSpacing: "0.05em",
										textTransform: "uppercase",
										textAlign: "center",
										verticalAlign: "middle",
										whiteSpace: "nowrap",
									}}
								>
									Due Date
								</th>
								<th
									style={{
										padding: "13px 20px 13px 16px",
										fontWeight: 700,
										fontSize: "11px",
										letterSpacing: "0.05em",
										textTransform: "uppercase",
										textAlign: "center",
										verticalAlign: "middle",
										whiteSpace: "nowrap",
									}}
								>
									Action
								</th>
							</tr>
						</thead>
						<tbody>
							{filteredTasks.map((task) => {
								const project = allProjects.find(
									(p) => p.id === task.projectId,
								);
								const assignee = allUsers.find((u) => u.id === task.assigneeId);
								const isAssignedToMe = task.assigneeId === currentUserId;
								const isCompleted = task.status === "completed";
								const currentStatus =
									confirmStatusData?.task.id === task.id
										? confirmStatusData.nextStatus
										: task.status;
								const rowStatuses = getStatusesForProject(
									statuses,
									task.projectId,
								);
								const statusStyle = getStatusBadgeStyle(
									currentStatus,
									rowStatuses,
								);

								return (
									<tr
										key={task.id}
										style={{
											borderBottom: "1px solid var(--border-subtle)",
											background: isAssignedToMe
												? "var(--bg-surface)"
												: "var(--bg-subtle)",
											transition: "background 0.15s ease",
										}}
										onMouseEnter={(e) => {
											e.currentTarget.style.background = "var(--bg-hover)";
										}}
										onMouseLeave={(e) => {
											e.currentTarget.style.background = isAssignedToMe
												? "var(--bg-surface)"
												: "var(--bg-subtle)";
										}}
									>
										{/* Task Details */}
										<td
											style={{
												padding: "13px 16px 13px 20px",
												textAlign: "left",
												verticalAlign: "middle",
											}}
										>
											<div
												style={{
													display: "flex",
													alignItems: "center",
													gap: "6px",
													overflow: "hidden",
												}}
											>
												{isCompleted && (
													<CheckCircle2
														size={15}
														color="#10b981"
														style={{ flexShrink: 0 }}
													/>
												)}
												<Link
													href={`/member/tasks/${task.id}`}
													style={{
														fontWeight: 700,
														fontSize: "13.5px",
														color: isCompleted
															? "var(--text-faint)"
															: "var(--text-primary)",
														textDecoration: isCompleted
															? "line-through"
															: "none",
														overflow: "hidden",
														textOverflow: "ellipsis",
														whiteSpace: "nowrap",
														lineHeight: 1.3,
														cursor: "pointer",
														display: "inline-flex",
														alignItems: "center",
														gap: "5px",
														transition: "color 0.15s ease",
													}}
													onMouseEnter={(e) =>
														(e.currentTarget.style.color = "#0d9488")
													}
													onMouseLeave={(e) =>
														(e.currentTarget.style.color = isCompleted
															? "var(--text-faint)"
															: "var(--text-primary)")
													}
													title={`View task details: ${task.title}`}
												>
													<span>{task.title}</span>
													<ExternalLink
														size={11}
														style={{
															color: "var(--text-faint)",
															flexShrink: 0,
														}}
													/>
												</Link>
											</div>
											{task.description && (
												<div
													style={{
														fontSize: "12px",
														color: "var(--text-muted)",
														marginTop: "2px",
														overflow: "hidden",
														textOverflow: "ellipsis",
														whiteSpace: "nowrap",
														lineHeight: 1.3,
													}}
													title={task.description}
												>
													{task.description}
												</div>
											)}
										</td>

										{/* Project Link */}
										<td
											style={{
												padding: "13px 16px",
												textAlign: "left",
												verticalAlign: "middle",
											}}
										>
											{project ? (
												<Link
													href={`/projects/${project.id}`}
													style={{
														color: "#0d9488",
														fontWeight: 600,
														fontSize: "12.5px",
														textDecoration: "none",
														display: "inline-flex",
														alignItems: "center",
														gap: "5px",
														maxWidth: "100%",
														overflow: "hidden",
														textOverflow: "ellipsis",
														whiteSpace: "nowrap",
													}}
													title={project.name}
												>
													<span
														style={{
															overflow: "hidden",
															textOverflow: "ellipsis",
															whiteSpace: "nowrap",
														}}
													>
														{project.name}
													</span>
													<span style={{ flexShrink: 0 }}>→</span>
												</Link>
											) : (
												<span
													style={{
														color: "var(--text-faint)",
														fontSize: "11px",
														fontWeight: 600,
														padding: "3px 8px",
														background: "var(--bg-muted)",
														borderRadius: "4px",
														letterSpacing: "0.03em",
														display: "inline-block",
													}}
												>
													N/A
												</span>
											)}
										</td>

										{/* Assignee */}
										<td
											style={{
												padding: "13px 16px",
												textAlign: "left",
												verticalAlign: "middle",
											}}
										>
											{(() => {
												const assigneeDisplayName = isAssignedToMe
													? currentUser?.name ||
														session?.user?.name ||
														task.assigneeName ||
														assignee?.name ||
														"You"
													: assignee?.name ||
														task.assigneeName ||
														(task.assigneeId
															? "Assigned Member"
															: "Unassigned");
												return (
													<div
														style={{
															display: "flex",
															alignItems: "center",
															gap: "8px",
															overflow: "hidden",
															height: "26px",
														}}
														title={
															isAssignedToMe
																? `${assigneeDisplayName} (You)`
																: assigneeDisplayName
														}
													>
														<Avatar name={assigneeDisplayName} size={22} />
														<span
															style={{
																fontSize: "12.5px",
																fontWeight: isAssignedToMe ? 700 : 500,
																color: isAssignedToMe ? "#0f766e" : "#334155",
																overflow: "hidden",
																textOverflow: "ellipsis",
																whiteSpace: "nowrap",
															}}
														>
															{assigneeDisplayName}
															{isAssignedToMe && (
																<span
																	style={{
																		color: "#0d9488",
																		fontWeight: 700,
																		marginLeft: "4px",
																	}}
																>
																	(You)
																</span>
															)}
														</span>
													</div>
												);
											})()}
										</td>

										{/* Status (Editable if assigned, view-only pill with lock icon if team task) */}
										<td
											style={{
												padding: "13px 16px",
												textAlign: "center",
												verticalAlign: "middle",
											}}
										>
											<div
												style={{
													display: "flex",
													justifyContent: "center",
													alignItems: "center",
												}}
											>
												{isAssignedToMe ? (
													<div
														style={{
															position: "relative",
															display: "inline-block",
															width: "124px",
														}}
													>
														<select
															value={currentStatus}
															className="status-select"
															onChange={(e) => {
																const nextStatus = e.target
																	.value as Task["status"];
																if (
																	nextStatus === task.status ||
																	!validateOneStepForwardTransition(
																		task.status,
																		nextStatus,
																		rowStatuses,
																		(msg, title) => toast.warning(msg, title),
																	)
																) {
																	return;
																}
																setConfirmStatusData({ task, nextStatus });
															}}
															style={{
																appearance: "none",
																WebkitAppearance: "none",
																width: "100%",
																padding: "0 22px 0 10px",
																fontSize: "11px",
																fontWeight: 600,
																height: "26px",
																lineHeight: "26px",
																borderRadius: "6px",
																cursor: "pointer",
																backgroundColor: statusStyle.bg,
																borderColor: statusStyle.border,
																borderWidth: "1px",
																borderStyle: "solid",
																color: statusStyle.color,
																outline: "none",
																textAlign: "center",
																textAlignLast: "center",
																transition: "all 0.15s ease",
																whiteSpace: "nowrap",
															}}
														>
															{rowStatuses.map((s) => (
																<option
																	key={s.id}
																	value={s.id}
																	style={{
																		background: "var(--bg-surface)",
																		color: "var(--text-secondary)",
																		textAlign: "left",
																	}}
																>
																	{s.label}
																</option>
															))}
														</select>
														<div
															style={{
																position: "absolute",
																right: "8px",
																top: "50%",
																transform: "translateY(-50%)",
																pointerEvents: "none",
																color: statusStyle.color,
																display: "flex",
																alignItems: "center",
															}}
														>
															<svg
																width="10"
																height="6"
																viewBox="0 0 10 6"
																fill="none"
																xmlns="http://www.w3.org/2000/svg"
															>
																<title>Dropdown arrow</title>
																<path
																	d="M1 1L5 5L9 1"
																	stroke="currentColor"
																	strokeWidth="1.5"
																	strokeLinecap="round"
																	strokeLinejoin="round"
																/>
															</svg>
														</div>
													</div>
												) : (
													<div
														style={{
															position: "relative",
															display: "inline-flex",
															alignItems: "center",
															justifyContent: "center",
															width: "124px",
															height: "28px",
															borderRadius: "6px",
															padding: "0 22px 0 14px",
															fontSize: "12px",
															fontWeight: 600,
															backgroundColor: statusStyle.bg,
															borderColor: statusStyle.border,
															borderWidth: "1px",
															borderStyle: "solid",
															color: statusStyle.color,
															boxSizing: "border-box",
															whiteSpace: "nowrap",
														}}
														title={`Assigned to ${assignee?.name || "another member"}. Status is view-only.`}
													>
														<span
															style={{
																textAlign: "center",
																width: "100%",
																overflow: "hidden",
																textOverflow: "ellipsis",
																whiteSpace: "nowrap",
															}}
														>
															{getStatusLabel(task.status, statuses)}
														</span>
														<div
															style={{
																position: "absolute",
																right: "8px",
																top: "50%",
																transform: "translateY(-50%)",
																color: statusStyle.color,
																opacity: 0.75,
																display: "flex",
																alignItems: "center",
															}}
														>
															<Lock size={11} />
														</div>
													</div>
												)}
											</div>
										</td>

										{/* Priority */}
										<td
											style={{
												padding: "13px 16px",
												textAlign: "center",
												verticalAlign: "middle",
											}}
										>
											<div
												style={{
													display: "flex",
													justifyContent: "center",
													alignItems: "center",
													height: "26px",
												}}
											>
												<Badge label={task.priority} color={task.priority} />
											</div>
										</td>

										{/* Due Date */}
										<td
											style={{
												padding: "13px 16px",
												textAlign: "center",
												verticalAlign: "middle",
												fontSize: "12.5px",
												color: "var(--text-muted)",
												whiteSpace: "nowrap",
											}}
										>
											{new Date(task.dueDate).toLocaleDateString([], {
												month: "short",
												day: "numeric",
											})}
										</td>

										{/* Action - View Task Button */}
										<td
											style={{
												padding: "13px 20px 13px 16px",
												textAlign: "center",
												verticalAlign: "middle",
											}}
										>
											<Link
												href={`/member/tasks/${task.id}`}
												style={{
													background: "var(--tint-teal-bg)",
													border: "1px solid var(--tint-teal-border)",
													color: "#0f766e",
													cursor: "pointer",
													fontSize: 12,
													padding: "4px 8px",
													borderRadius: 6,
													fontWeight: 600,
													display: "inline-flex",
													alignItems: "center",
													gap: "4px",
													whiteSpace: "nowrap",
													flexShrink: 0,
													textDecoration: "none",
													transition: "all 0.15s ease",
												}}
												title="View task details & comments"
											>
												<Eye size={12} style={{ color: "#0f766e" }} />
												<span>View</span>
											</Link>
										</td>
									</tr>
								);
							})}
						</tbody>
					</table>
				)}
			</div>

			{/* Status Change Confirmation Modal */}
			{confirmStatusData &&
				(() => {
					const isTodoToInProgress =
						confirmStatusData.task.status === "todo" &&
						confirmStatusData.nextStatus === "in-progress";
					const isToCompleted = confirmStatusData.nextStatus === "completed";
					const prevLabel = getStatusLabel(
						confirmStatusData.task.status,
						statuses,
					);
					const nextLabel = getStatusLabel(
						confirmStatusData.nextStatus,
						statuses,
					);
					const prevStyle = getStatusBadgeStyle(
						confirmStatusData.task.status,
						statuses,
					);
					const nextStyle = getStatusBadgeStyle(
						confirmStatusData.nextStatus,
						statuses,
					);
					const taskProj = allProjects.find(
						(p) => p.id === confirmStatusData.task.projectId,
					);

					const modalTitle = isTodoToInProgress
						? "Start Working on Task"
						: isToCompleted
							? "Complete Deliverable"
							: `Move to ${nextLabel}`;

					const confirmButtonText = isTodoToInProgress
						? "Start Task (In Progress)"
						: isToCompleted
							? "Mark Completed"
							: `Update to ${nextLabel}`;

					return (
						<ConfirmModal
							isOpen={Boolean(confirmStatusData)}
							title={modalTitle}
							subtitle="Update deliverable progress and notify team"
							variant="primary"
							confirmText={confirmButtonText}
							cancelText="Cancel"
							isLoading={updateStatusMutation.isPending}
							onConfirm={handleConfirmStatusChange}
							onClose={() => setConfirmStatusData(null)}
							message={
								<div
									style={{
										display: "flex",
										flexDirection: "column",
										gap: "14px",
									}}
								>
									{/* Item Card */}
									<div
										style={{
											padding: "14px 16px",
											background: "var(--bg-subtle)",
											border: "1px solid var(--border-color)",
											borderRadius: "12px",
											display: "flex",
											flexDirection: "column",
											gap: "6px",
										}}
									>
										<div
											style={{
												fontSize: "14.5px",
												fontWeight: 700,
												color: "var(--text-primary)",
											}}
										>
											{confirmStatusData.task.title}
										</div>
										{taskProj && (
											<div
												style={{
													fontSize: "12px",
													color: "var(--text-muted)",
												}}
											>
												Project: <strong>{taskProj.name}</strong>
											</div>
										)}
									</div>

									{/* Visual Status Transition Flow */}
									<div
										style={{
											display: "flex",
											alignItems: "center",
											justifyContent: "space-between",
											padding: "10px 14px",
											background: "var(--bg-muted)",
											borderRadius: "10px",
											border: "1px solid var(--border-color)",
										}}
									>
										<span
											style={{
												fontSize: "12px",
												fontWeight: 600,
												padding: "4px 10px",
												borderRadius: "999px",
												background: prevStyle.bg,
												color: prevStyle.color,
												border: `1px solid ${prevStyle.border}`,
											}}
										>
											{prevLabel}
										</span>
										<span
											style={{
												color: "var(--text-faint)",
												fontWeight: 700,
												fontSize: "14px",
											}}
										>
											→
										</span>
										<span
											style={{
												fontSize: "12px",
												fontWeight: 700,
												padding: "4px 10px",
												borderRadius: "999px",
												background: nextStyle.bg,
												color: nextStyle.color,
												border: `1px solid ${nextStyle.border}`,
											}}
										>
											{nextLabel}
										</span>
									</div>

									{/* Contextual Guidance Callout */}
									<div
										style={{
											display: "flex",
											alignItems: "flex-start",
											gap: "10px",
											fontSize: "12.5px",
											color: isTodoToInProgress
												? "var(--tint-teal-text)"
												: "var(--text-label)",
											background: isTodoToInProgress
												? "var(--tint-teal-bg)"
												: "var(--bg-subtle)",
											border: `1px solid ${isTodoToInProgress ? "var(--tint-teal-border)" : "var(--border-color)"}`,
											padding: "10px 14px",
											borderRadius: "10px",
											lineHeight: 1.45,
										}}
									>
										<Info
											size={16}
											color={isTodoToInProgress ? "#0d9488" : "#64748b"}
											style={{ flexShrink: 0, marginTop: "1px" }}
										/>
										<div>
											{isTodoToInProgress ? (
												<>
													Moving this task to <strong>In Progress</strong>{" "}
													indicates to your team that you are actively working
													on it. Your personal dashboard will update
													accordingly.
												</>
											) : isToCompleted ? (
												<>
													Great job! Completing this deliverable reflects in
													project progress and team velocity metrics.
												</>
											) : (
												<>
													This will transition your deliverable&apos;s stage in
													the workspace pipeline.
												</>
											)}
										</div>
									</div>
								</div>
							}
						/>
					);
				})()}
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
		console.error("Member tasks getServerSideProps error:", err);
		return {
			redirect: {
				destination: "/auth/login",
				permanent: false,
			},
		};
	}
};
