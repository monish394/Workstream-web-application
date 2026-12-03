import { useQueryClient } from "@tanstack/react-query";
import axios from "axios";
import {
	AlertTriangle,
	Edit3,
	ExternalLink,
	FolderKanban,
	Info,
	Plus,
	RotateCcw,
	Search,
	Trash2,
	User,
} from "lucide-react";
import type { GetServerSideProps } from "next";
import Link from "next/link";
import { getServerSession } from "next-auth/next";
import { useSession } from "next-auth/react";
import { useEffect, useState } from "react";
import ConfirmModal from "@/components/common/ConfirmModal";
import { Avatar, Badge, PageLoader } from "@/components/layouts/AppLayout";
import CreateTaskModal from "@/components/tasks/CreateTaskModal";
import { useProjects } from "@/hooks/projects";
import {
	getStatusesForProject,
	useStatuses,
	validateOneStepForwardTransition,
} from "@/hooks/statuses";
import {
	useDeleteTask,
	useTasks,
	useUpdateTask,
	useUpdateTaskStatus,
} from "@/hooks/tasks";
import { useDebouncedValue } from "@/hooks/useDebouncedValue";
import { useUsers } from "@/hooks/users";
import { authOptions } from "@/lib/auth";
import { getApiBaseUrl } from "@/lib/axios";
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
		case "backlog":
			return {
				bg: "var(--bg-muted)",
				border: "var(--border-strong)",
				color: "var(--text-muted)",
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
		case "backlog":
			return "Backlog";
		default:
			return s || "";
	}
};

export default function AdminTasks() {
	const { data: session } = useSession();
	const [showCreateModal, setShowCreateModal] = useState(false);
	const [editingTask, setEditingTask] = useState<Task | null>(null);
	const [statusFilter, setStatusFilter] = useState<string>("all");
	const [priorityFilter, setPriorityFilter] = useState<string>("all");
	const [searchQuery, setSearchQuery] = useState("");
	const debouncedSearchQuery = useDebouncedValue(searchQuery, 500);

	// Confirmation modal states
	const [confirmStatusData, setConfirmStatusData] = useState<{
		task: Task;
		nextStatus: Task["status"];
	} | null>(null);
	const [confirmDeleteTask, setConfirmDeleteTask] = useState<Task | null>(null);
	const [confirmRestoreTask, setConfirmRestoreTask] = useState<Task | null>(
		null,
	);
	const [confirmPermanentDeleteTask, setConfirmPermanentDeleteTask] =
		useState<Task | null>(null);

	useEffect(() => {
		try {
			const saved = localStorage.getItem("workstream_task_draft");
			if (saved) {
				const parsed = JSON.parse(saved);
				if (parsed?.isOpen) {
					setShowCreateModal(true);
				}
			}
		} catch {}
	}, []);

	const { tasks: rawTasks = [], isLoading } = useTasks(true);
	const { projects: rawProjects = [] } = useProjects();
	const { users: rawUsers = [] } = useUsers();
	const { statuses = [] } = useStatuses();
	const [isCreatingTask, setIsCreatingTask] = useState(false);
	const queryClient = useQueryClient();

	const userMap = Object.fromEntries(rawUsers.map((u) => [u.id, u]));
	const projMap = Object.fromEntries(rawProjects.map((p) => [p.id, p]));

	const updateTaskMutation = useUpdateTask();
	const deleteTaskMutation = useDeleteTask();
	const updateStatusMutation = useUpdateTaskStatus();

	const createTaskWithRefresh = async (
		taskData: Parameters<
			NonNullable<React.ComponentProps<typeof CreateTaskModal>["onSubmit"]>
		>[0],
	) => {
		const postTask = (token: string | null) =>
			axios.post(`${getApiBaseUrl()}/tasks`, taskData, {
				headers: token ? { Authorization: `Bearer ${token}` } : {},
			});
		setIsCreatingTask(true);
		try {
			try {
				await postTask(localStorage.getItem("workstream_access_token"));
			} catch (error) {
				if (!axios.isAxiosError(error) || error.response?.status !== 401) {
					throw error;
				}

				const refreshToken = localStorage.getItem("workstream_refresh_token");
				if (!refreshToken) {
					throw error;
				}
				try {
					const refreshed = await axios.post<{
						access_token: string;
						refresh_token: string;
					}>(`${getApiBaseUrl()}/auth/refresh`, {
						refresh_token: refreshToken,
					});
					const { access_token, refresh_token } = refreshed.data;
					if (!access_token || !refresh_token) {
						throw new Error("The token refresh response was incomplete");
					}
					localStorage.setItem("workstream_access_token", access_token);
					localStorage.setItem("workstream_refresh_token", refresh_token);
					await postTask(access_token);
				} catch (refreshError) {
					if (
						axios.isAxiosError(refreshError) &&
						(refreshError.response?.status === 401 ||
							refreshError.response?.status === 403)
					) {
						localStorage.removeItem("workstream_access_token");
						localStorage.removeItem("workstream_refresh_token");
					}
					throw refreshError;
				}
			}

			await queryClient.invalidateQueries({ queryKey: ["tasks"] });
			await queryClient.invalidateQueries({ queryKey: ["activities"] });
			toast.success("Task created successfully");
			try {
				localStorage.removeItem("workstream_task_draft");
			} catch {}
			setShowCreateModal(false);
		} catch (error) {
			let message = "Failed to create task";
			if (axios.isAxiosError(error)) {
				const responseData = error.response?.data;
				if (responseData && typeof responseData === "object") {
					const data = responseData as {
						message?: unknown;
						detail?: unknown;
						error?: unknown;
					};
					if (typeof data.message === "string") {
						message = data.message;
					} else if (typeof data.detail === "string") {
						message = data.detail;
					} else if (Array.isArray(data.detail)) {
						message = data.detail
							.map((item) => {
								if (item && typeof item === "object" && "msg" in item) {
									return String(item.msg);
								}
								return JSON.stringify(item);
							})
							.join(", ");
					} else if (typeof data.error === "string") {
						message = data.error;
					} else {
						message = error.message || message;
					}
				} else {
					message = error.message || message;
				}
			} else if (error instanceof Error) {
				message = error.message || message;
			}
			toast.error(message);
		} finally {
			setIsCreatingTask(false);
		}
	};

	const handleConfirmStatusChange = () => {
		if (!confirmStatusData) return;
		const nextLabel = getStatusLabel(confirmStatusData.nextStatus, statuses);
		updateStatusMutation.mutate(
			{
				id: confirmStatusData.task.id,
				status: confirmStatusData.nextStatus,
				userId: session?.user?.id,
			},
			{
				onSuccess: () => {
					toast.success(
						`Deliverable moved to "${nextLabel}"`,
						"Status Updated",
					);
				},
				onError: () => {
					toast.error("Failed to update task status", "Update Failed");
				},
				onSettled: () => setConfirmStatusData(null),
			},
		);
	};

	const handleConfirmDelete = () => {
		if (!confirmDeleteTask) return;
		deleteTaskMutation.mutate(confirmDeleteTask.id, {
			onSuccess: () => {
				toast.success(
					"Deliverable safely preserved in backlog",
					"Moved to Backlog",
				);
			},
			onError: () => {
				toast.error("Failed to move task to backlog", "Action Failed");
			},
			onSettled: () => setConfirmDeleteTask(null),
		});
	};

	const handleConfirmRestore = () => {
		if (!confirmRestoreTask) return;
		updateTaskMutation.mutate(
			{
				id: confirmRestoreTask.id,
				isDeleted: false,
				status: "todo",
			},
			{
				onSuccess: () => {
					toast.success(
						`"${confirmRestoreTask.title}" restored to active Kanban (To Do)`,
						"Deliverable Restored",
					);
				},
				onError: () => {
					toast.error("Failed to restore task to Kanban", "Restore Failed");
				},
				onSettled: () => setConfirmRestoreTask(null),
			},
		);
	};

	const handleConfirmPermanentDelete = () => {
		if (!confirmPermanentDeleteTask) return;
		deleteTaskMutation.mutate(
			{ taskId: confirmPermanentDeleteTask.id, permanent: true },
			{
				onSuccess: () => {
					toast.success("Deliverable permanently erased", "Task Deleted");
				},
				onError: () => {
					toast.error("Failed to permanently delete task", "Deletion Failed");
				},
				onSettled: () => setConfirmPermanentDeleteTask(null),
			},
		);
	};

	const isBacklogTask = (t: Task) => {
		const proj = projMap[t.projectId];
		return t.isDeleted || t.status === "backlog" || proj?.status === "archived";
	};

	const filteredTasks = rawTasks
		.filter((t) => {
			const matchesSearch =
				t.title.toLowerCase().includes(debouncedSearchQuery.toLowerCase()) ||
				t.description
					.toLowerCase()
					.includes(debouncedSearchQuery.toLowerCase());

			const isBacklog = isBacklogTask(t);
			let matchesStatus = true;
			if (statusFilter === "all") {
				matchesStatus = !isBacklog;
			} else if (statusFilter === "backlog") {
				matchesStatus = isBacklog;
			} else {
				matchesStatus = t.status === statusFilter && !isBacklog;
			}

			const matchesPriority =
				priorityFilter === "all" || t.priority === priorityFilter;
			return matchesSearch && matchesStatus && matchesPriority;
		})
		.sort(
			(a, b) =>
				new Date(b.createdAt || 0).getTime() -
				new Date(a.createdAt || 0).getTime(),
		);

	return (
		<>
			{isLoading ? (
				<PageLoader />
			) : (
				<div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
					{/* Header */}
					<div
						style={{
							display: "flex",
							justifyContent: "space-between",
							alignItems: "center",
							flexWrap: "wrap",
							gap: 12,
						}}
					>
						<div>
							<h1
								style={{
									fontSize: 22,
									fontWeight: 800,
									color: "var(--text-primary)",
								}}
							>
								All Workspace Tasks
							</h1>
							<p
								style={{
									fontSize: 13.5,
									color: "var(--text-muted)",
									marginTop: 4,
								}}
							>
								Admin view: Manage, inspect, and update deliverables across all
								organizational projects.
							</p>
						</div>
						<button
							type="button"
							onClick={() => setShowCreateModal(true)}
							className="btn-primary"
							style={{
								display: "inline-flex",
								alignItems: "center",
								gap: "8px",
							}}
						>
							<Plus size={16} />
							<span>Create Task</span>
						</button>
					</div>

					{/* Filters Toolbar */}
					<div
						style={{
							display: "flex",
							alignItems: "center",
							justifyContent: "space-between",
							flexWrap: "wrap",
							gap: "12px",
							padding: "14px 18px",
							background: "var(--bg-surface)",
							borderRadius: "12px",
							border: "1px solid var(--border-color)",
							boxShadow: "0 1px 2px rgba(0,0,0,0.03)",
						}}
					>
						<div
							style={{
								display: "flex",
								alignItems: "center",
								gap: "10px",
								flex: 1,
								minWidth: "220px",
								position: "relative",
							}}
						>
							<Search
								size={16}
								style={{
									position: "absolute",
									left: "12px",
									color: "var(--text-faint)",
								}}
							/>
							<input
								type="text"
								placeholder="Search all tasks..."
								value={searchQuery}
								onChange={(e) => setSearchQuery(e.target.value)}
								className="tf-input"
								style={{ paddingLeft: "36px", height: "36px" }}
							/>
						</div>

						<div
							style={{
								display: "flex",
								alignItems: "center",
								gap: "12px",
								flexWrap: "wrap",
							}}
						>
							<div
								style={{ display: "flex", alignItems: "center", gap: "6px" }}
							>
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
										fontSize: "12.5px",
										height: "36px",
									}}
								>
									<option value="all">All</option>
									{statuses.map((s) => (
										<option key={s.id} value={s.id}>
											{s.label}
										</option>
									))}
									<option value="backlog">Backlog</option>
								</select>
							</div>

							<div
								style={{ display: "flex", alignItems: "center", gap: "6px" }}
							>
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
										fontSize: "12.5px",
										height: "36px",
									}}
								>
									<option value="all">All</option>
									<option value="high">High</option>
									<option value="medium">Medium</option>
									<option value="low">Low</option>
								</select>
							</div>

							<span
								style={{
									fontSize: "12px",
									fontWeight: 600,
									color: "var(--text-faint)",
									marginLeft: "4px",
								}}
							>
								{filteredTasks.length}{" "}
								{filteredTasks.length === 1 ? "task" : "tasks"}
							</span>
						</div>
					</div>

					{/* Table of tasks */}
					<div
						className="glass-card"
						style={{
							borderRadius: 12,
							border: "1px solid var(--border-color)",
							background: "var(--bg-surface)",
							overflowX: "auto",
							boxShadow: "0 1px 3px rgba(0, 0, 0, 0.04)",
						}}
					>
						<table
							style={{
								width: "100%",
								minWidth: "960px",
								borderCollapse: "collapse",
								fontSize: 13,
								tableLayout: "fixed",
							}}
						>
							<colgroup>
								<col style={{ width: "26%" }} />
								<col style={{ width: "16%" }} />
								<col style={{ width: "15%" }} />
								<col style={{ width: "10%" }} />
								<col style={{ width: "15%" }} />
								<col style={{ width: "18%" }} />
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
										}}
									>
										Task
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
										}}
									>
										Priority
									</th>
									<th
										style={{
											padding: "13px 8px",
											fontWeight: 700,
											fontSize: "11px",
											letterSpacing: "0.05em",
											textTransform: "uppercase",
											textAlign: "center",
											verticalAlign: "middle",
										}}
									>
										Status
									</th>
									<th
										style={{
											padding: "13px 8px",
											fontWeight: 700,
											fontSize: "11px",
											letterSpacing: "0.05em",
											textTransform: "uppercase",
											textAlign: "center",
											verticalAlign: "middle",
											whiteSpace: "nowrap",
										}}
									>
										Actions
									</th>
								</tr>
							</thead>
							<tbody>
								{filteredTasks.length === 0 ? (
									<tr>
										<td
											colSpan={6}
											style={{
												textAlign: "center",
												padding: "48px 20px",
												color: "var(--text-muted)",
												fontSize: "13.5px",
											}}
										>
											No tasks found matching your search or filters.
										</td>
									</tr>
								) : (
									filteredTasks.map((t) => {
										const assignee = userMap[t.assigneeId];
										const proj = projMap[t.projectId];
										const currentStatus =
											confirmStatusData?.task.id === t.id
												? confirmStatusData.nextStatus
												: t.status;
										const rowStatuses = getStatusesForProject(
											statuses,
											t.projectId,
										);
										const statusStyle = getStatusBadgeStyle(
											currentStatus,
											rowStatuses,
										);

										return (
											<tr
												key={t.id}
												style={{
													borderBottom: "1px solid var(--border-subtle)",
													transition: "background 0.15s ease",
												}}
												onMouseEnter={(e) => {
													e.currentTarget.style.background = "var(--bg-hover)";
												}}
												onMouseLeave={(e) => {
													e.currentTarget.style.background = "transparent";
												}}
											>
												<td
													style={{
														padding: "13px 16px 13px 20px",
														textAlign: "left",
														verticalAlign: "middle",
													}}
												>
													<Link
														href={`/admin/tasks/${t.id}`}
														style={{
															fontWeight: 600,
															fontSize: "13px",
															color:
																t.status === "completed"
																	? "var(--text-faint)"
																	: "var(--text-primary)",
															textDecoration:
																t.status === "completed"
																	? "line-through"
																	: "none",
															lineHeight: 1.3,
															display: "flex",
															alignItems: "flex-start",
															gap: "5px",
															width: "100%",
															minWidth: 0,
															whiteSpace: "normal",
															transition: "color 0.15s ease",
														}}
														onMouseEnter={(e) =>
															(e.currentTarget.style.color = "#7c3aed")
														}
														onMouseLeave={(e) =>
															(e.currentTarget.style.color =
																t.status === "completed"
																	? "var(--text-faint)"
																	: "var(--text-primary)")
														}
														title={`View details for ${t.title}`}
													>
														<span
															style={{
																flex: 1,
																minWidth: 0,
																overflowWrap: "anywhere",
															}}
														>
															{t.title}
														</span>
														<ExternalLink
															size={11}
															style={{
																color: "var(--text-faint)",
																flexShrink: 0,
																marginTop: "2px",
															}}
														/>
													</Link>
													{t.description && (
														<div
															style={{
																fontSize: "12px",
																color: "var(--text-muted)",
																fontWeight: 400,
																marginTop: "2px",
																overflow: "hidden",
																textOverflow: "ellipsis",
																whiteSpace: "nowrap",
																lineHeight: 1.3,
															}}
															title={t.description}
														>
															{t.description}
														</div>
													)}
												</td>
												<td
													style={{
														padding: "13px 16px",
														textAlign: "left",
														verticalAlign: "middle",
													}}
												>
													{proj ? (
														<Link
															href={`/projects/${proj.id}`}
															style={{
																display: "inline-flex",
																alignItems: "center",
																gap: "6px",
																padding: "3px 8px",
																borderRadius: "6px",
																background: "var(--tint-purple-bg)",
																border: "1px solid var(--tint-purple-border)",
																color: "#6d28d9",
																fontSize: "12px",
																fontWeight: 600,
																textDecoration: "none",
																maxWidth: "100%",
																height: "26px",
																boxSizing: "border-box",
																transition: "all 0.15s ease",
															}}
															title={`View ${proj.name}`}
														>
															<FolderKanban
																size={13}
																style={{ color: "#7c3aed", flexShrink: 0 }}
															/>
															<span
																style={{
																	overflow: "hidden",
																	textOverflow: "ellipsis",
																	whiteSpace: "nowrap",
																}}
															>
																{proj.name}
															</span>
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
												<td
													style={{
														padding: "13px 16px",
														textAlign: "left",
														verticalAlign: "middle",
													}}
												>
													{assignee ? (
														<div
															style={{
																display: "flex",
																alignItems: "center",
																gap: "8px",
																overflow: "hidden",
																height: "26px",
															}}
															title={assignee.name}
														>
															<Avatar name={assignee.name} size={22} />
															<span
																style={{
																	color: "var(--text-secondary)",
																	fontSize: "12.5px",
																	fontWeight: 500,
																	overflow: "hidden",
																	textOverflow: "ellipsis",
																	whiteSpace: "nowrap",
																}}
															>
																{assignee.name}
															</span>
														</div>
													) : (
														<span
															style={{
																color: "var(--text-faint)",
																fontStyle: "italic",
																fontSize: "12px",
															}}
														>
															Unassigned
														</span>
													)}
												</td>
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
														<Badge label={t.priority} color={t.priority} />
													</div>
												</td>
												<td
													style={{
														padding: "13px 8px",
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
																		nextStatus === t.status ||
																		!validateOneStepForwardTransition(
																			t.status,
																			nextStatus,
																			rowStatuses,
																			(msg, title) => toast.warning(msg, title),
																		)
																	) {
																		return;
																	}
																	setConfirmStatusData({ task: t, nextStatus });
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
																{isBacklogTask(t) && (
																	<option
																		value="backlog"
																		style={{
																			background: "var(--bg-surface)",
																			color: "var(--text-secondary)",
																			textAlign: "left",
																		}}
																	>
																		Backlog
																	</option>
																)}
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
													</div>
												</td>
												<td
													style={{
														padding: "13px 8px",
														textAlign: "center",
														verticalAlign: "middle",
														whiteSpace: "nowrap",
													}}
												>
													<div
														style={{
															display: "inline-flex",
															alignItems: "center",
															justifyContent: "center",
															gap: "4px",
															whiteSpace: "nowrap",
														}}
													>
														{isBacklogTask(t) ? (
															<>
																<button
																	type="button"
																	onClick={() => setConfirmRestoreTask(t)}
																	style={{
																		background: "var(--tint-green-bg)",
																		border:
																			"1px solid var(--tint-green-border)",
																		color: "#16a34a",
																		cursor: "pointer",
																		padding: "4px 6px",
																		borderRadius: 6,
																		display: "inline-flex",
																		alignItems: "center",
																		justifyContent: "center",
																		flexShrink: 0,
																		transition: "all 0.15s ease",
																	}}
																	title="Restore deliverable to Kanban (To Do)"
																	aria-label="Restore deliverable to Kanban (To Do)"
																>
																	<RotateCcw
																		size={13}
																		style={{ color: "#16a34a" }}
																	/>
																</button>
																<button
																	type="button"
																	onClick={() => setEditingTask(t)}
																	style={{
																		background: "var(--bg-subtle)",
																		border: "1px solid var(--border-strong)",
																		color: "var(--text-label)",
																		cursor: "pointer",
																		padding: "4px 6px",
																		borderRadius: 6,
																		display: "inline-flex",
																		alignItems: "center",
																		justifyContent: "center",
																		flexShrink: 0,
																		transition: "all 0.15s ease",
																	}}
																	title="Edit task"
																	aria-label="Edit task"
																>
																	<Edit3
																		size={13}
																		style={{ color: "var(--text-muted)" }}
																	/>
																</button>
																<button
																	type="button"
																	onClick={() =>
																		setConfirmPermanentDeleteTask(t)
																	}
																	style={{
																		background: "var(--tint-red-bg)",
																		border: "1px solid var(--tint-red-border)",
																		color: "var(--tint-red-text)",
																		cursor: "pointer",
																		padding: "4px 6px",
																		borderRadius: 6,
																		display: "inline-flex",
																		alignItems: "center",
																		justifyContent: "center",
																		flexShrink: 0,
																		transition: "all 0.15s ease",
																	}}
																	title="Permanently delete task"
																	aria-label="Permanently delete task"
																>
																	<Trash2
																		size={13}
																		style={{ color: "var(--tint-red-text)" }}
																	/>
																</button>
															</>
														) : (
															<>
																<button
																	type="button"
																	onClick={() => setEditingTask(t)}
																	style={{
																		background: "var(--bg-subtle)",
																		border: "1px solid var(--border-strong)",
																		color: "var(--text-secondary)",
																		cursor: "pointer",
																		fontSize: 11.5,
																		padding: "3px 7px",
																		borderRadius: 6,
																		fontWeight: 600,
																		display: "inline-flex",
																		alignItems: "center",
																		gap: "4px",
																		whiteSpace: "nowrap",
																		flexShrink: 0,
																		transition: "all 0.15s ease",
																	}}
																	title="Edit task"
																>
																	<Edit3
																		size={12}
																		style={{ color: "var(--text-muted)" }}
																	/>
																	<span>Edit</span>
																</button>
																<button
																	type="button"
																	onClick={() => setConfirmDeleteTask(t)}
																	style={{
																		background: "var(--tint-red-bg)",
																		border: "1px solid var(--tint-red-border)",
																		color: "var(--tint-red-text)",
																		cursor: "pointer",
																		fontSize: 11.5,
																		padding: "3px 7px",
																		borderRadius: 6,
																		fontWeight: 600,
																		display: "inline-flex",
																		alignItems: "center",
																		gap: "4px",
																		whiteSpace: "nowrap",
																		flexShrink: 0,
																		transition: "all 0.15s ease",
																	}}
																	title="Delete task"
																>
																	<Trash2
																		size={12}
																		style={{ color: "var(--tint-red-text)" }}
																	/>
																	<span>Delete</span>
																</button>
															</>
														)}
													</div>
												</td>
											</tr>
										);
									})
								)}
							</tbody>
						</table>
					</div>

					{/* Status Change Confirmation Modal */}
					{confirmStatusData &&
						(() => {
							const isTodoToInProgress =
								confirmStatusData.task.status === "todo" &&
								confirmStatusData.nextStatus === "in-progress";
							const isToCompleted =
								confirmStatusData.nextStatus === "completed";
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
							const taskProj = projMap[confirmStatusData.task.projectId];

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
									subtitle="Transition deliverable stage and update capacity"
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
													background: "var(--bg-subtle)",
													border: "1px solid var(--border-color)",
													borderRadius: "12px",
													padding: "12px 14px",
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
														? "var(--tint-blue-text)"
														: "var(--text-label)",
													background: isTodoToInProgress
														? "var(--tint-blue-bg)"
														: "var(--bg-subtle)",
													border: `1px solid ${isTodoToInProgress ? "var(--tint-blue-border)" : "var(--border-color)"}`,
													padding: "10px 14px",
													borderRadius: "10px",
													lineHeight: 1.45,
												}}
											>
												<Info
													size={16}
													color={isTodoToInProgress ? "#4f46e5" : "#64748b"}
													style={{ flexShrink: 0, marginTop: "1px" }}
												/>
												<div>
													{isTodoToInProgress ? (
														<>
															Moving this task to <strong>In Progress</strong>{" "}
															signals to collaborators that execution has
															started. Dashboard capacity charts will reflect
															active work.
														</>
													) : isToCompleted ? (
														<>
															Completing this task increments project completion
															metrics and marks deliverables as ready for
															review.
														</>
													) : (
														<>
															This will transition the task stage and notify
															assigned collaborators.
														</>
													)}
												</div>
											</div>
										</div>
									}
								/>
							);
						})()}

					{/* Task Deletion Confirmation Modal */}
					{confirmDeleteTask &&
						(() => {
							const taskProj = projMap[confirmDeleteTask.projectId];
							const taskAssignee = userMap[confirmDeleteTask.assigneeId];
							return (
								<ConfirmModal
									isOpen={Boolean(confirmDeleteTask)}
									title="Archive Task"
									subtitle="Remove the deliverable from the active task list"
									variant="primary"
									confirmText="Archive Task"
									cancelText="Cancel"
									isLoading={deleteTaskMutation.isPending}
									onConfirm={handleConfirmDelete}
									onClose={() => setConfirmDeleteTask(null)}
									message={
										<div
											style={{
												display: "flex",
												flexDirection: "column",
												gap: "14px",
											}}
										>
											{/* Highlighted Task Card */}
											<div
												style={{
													padding: "14px 16px",
													background: "var(--bg-subtle)",
													border: "1px solid var(--border-color)",
													borderRadius: "12px",
													display: "flex",
													flexDirection: "column",
													gap: "8px",
												}}
											>
												<div
													style={{
														fontSize: "14.5px",
														fontWeight: 700,
														color: "var(--text-primary)",
													}}
												>
													{confirmDeleteTask.title}
												</div>
												{(taskProj || taskAssignee) && (
													<div
														style={{
															fontSize: "12px",
															color: "var(--text-muted)",
															display: "flex",
															alignItems: "center",
															gap: "12px",
														}}
													>
														{taskAssignee && (
															<div
																style={{
																	display: "flex",
																	alignItems: "center",
																	gap: "5px",
																}}
															>
																<User size={13} color="#94a3b8" />
																<span>
																	<strong>{taskAssignee.name}</strong>
																</span>
															</div>
														)}
														{taskProj && taskAssignee && <span>•</span>}
														{taskProj && (
															<span>
																Project: <strong>{taskProj.name}</strong>
															</span>
														)}
													</div>
												)}
											</div>

											{/* Clean Notice Box */}
											<div
												style={{
													display: "flex",
													alignItems: "flex-start",
													gap: "10px",
													padding: "12px 14px",
													background: "var(--tint-blue-bg)",
													border: "1px solid #dbeafe",
													borderRadius: "10px",
													color: "#1e40af",
													fontSize: "12.5px",
													lineHeight: 1.45,
												}}
											>
												<Info
													size={16}
													color="#2563eb"
													style={{ flexShrink: 0, marginTop: "1px" }}
												/>
												<div>
													This task will not be deleted. It will be unassigned
													and safely moved to the{" "}
													<strong>Archived tasks</strong> section.
												</div>
											</div>
										</div>
									}
								/>
							);
						})()}

					{/* Restore Task Confirmation Modal */}
					{confirmRestoreTask && (
						<ConfirmModal
							isOpen={Boolean(confirmRestoreTask)}
							title="Restore Deliverable to Kanban"
							subtitle="Move back to active project board"
							variant="primary"
							confirmText="Restore Task (To Do)"
							cancelText="Cancel"
							isLoading={updateTaskMutation.isPending}
							onConfirm={handleConfirmRestore}
							onClose={() => setConfirmRestoreTask(null)}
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
											{confirmRestoreTask.title}
										</div>
										<div
											style={{
												fontSize: "12px",
												color: "var(--text-muted)",
											}}
										>
											This task will be restored from the archive and placed
											into the <strong>To Do</strong> column for active work.
										</div>
									</div>

									<div
										style={{
											display: "flex",
											alignItems: "flex-start",
											gap: "10px",
											padding: "12px 14px",
											background: "var(--tint-blue-bg)",
											border: "1px solid #dbeafe",
											borderRadius: "10px",
											color: "#1e40af",
											fontSize: "12.5px",
											lineHeight: 1.45,
										}}
									>
										<Info
											size={16}
											color="#2563eb"
											style={{ flexShrink: 0, marginTop: "1px" }}
										/>
										<div>
											Task status will be set to <strong>To Do</strong> and made
											available for team assignment.
										</div>
									</div>
								</div>
							}
						/>
					)}

					{/* Permanent Delete Confirmation Modal */}
					{confirmPermanentDeleteTask && (
						<ConfirmModal
							isOpen={Boolean(confirmPermanentDeleteTask)}
							title="Permanently Delete Deliverable"
							subtitle="This action is irreversible"
							variant="danger"
							confirmText="Permanently Delete"
							cancelText="Cancel"
							isLoading={deleteTaskMutation.isPending}
							onConfirm={handleConfirmPermanentDelete}
							onClose={() => setConfirmPermanentDeleteTask(null)}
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
											{confirmPermanentDeleteTask.title}
										</div>
										<div
											style={{
												fontSize: "12px",
												color: "var(--text-muted)",
											}}
										>
											Deliverable ID: #
											{confirmPermanentDeleteTask.id.slice(0, 8)}
										</div>
									</div>

									<div
										style={{
											display: "flex",
											alignItems: "flex-start",
											gap: "10px",
											padding: "12px 14px",
											background: "var(--tint-red-bg)",
											border: "1px solid var(--tint-red-border)",
											borderRadius: "10px",
											color: "var(--tint-red-text)",
											fontSize: "12.5px",
											lineHeight: 1.45,
										}}
									>
										<AlertTriangle
											size={16}
											color="#dc2626"
											style={{ flexShrink: 0, marginTop: "1px" }}
										/>
										<div>
											<strong>Permanent Deletion:</strong> This deliverable and
											its entire history will be permanently erased.
										</div>
									</div>
								</div>
							}
						/>
					)}

					{/* 3-Step Create / Edit Task Modal */}
					{(showCreateModal || editingTask) && (
						<CreateTaskModal
							projects={rawProjects}
							allUsers={rawUsers}
							initialTask={editingTask}
							onClose={() => {
								try {
									localStorage.removeItem("workstream_task_draft");
								} catch {}
								setShowCreateModal(false);
								setEditingTask(null);
							}}
							onSubmit={(taskData) => {
								if (editingTask) {
									updateTaskMutation.mutate(
										{
											id: editingTask.id,
											...taskData,
										},
										{
											onSuccess: () => {
												toast.success("Task updated successfully");
												setEditingTask(null);
											},
											onError: () => {
												toast.error("Failed to update task");
											},
										},
									);
								} else {
									void createTaskWithRefresh(taskData);
								}
							}}
							isPending={
								editingTask ? updateTaskMutation.isPending : isCreatingTask
							}
						/>
					)}
				</div>
			)}
		</>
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
		console.error("Admin tasks getServerSideProps error:", err);
		return {
			redirect: {
				destination: "/auth/login",
				permanent: false,
			},
		};
	}
};
