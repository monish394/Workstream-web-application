import {
	AlertTriangle,
	Archive,
	ArrowLeft,
	ArrowRight,
	Edit3,
	Eye,
	GripVertical,
	Info,
	Lock,
	MoreVertical,
	Plus,
	RotateCcw,
	Trash2,
	User as UserIcon,
	UserX,
	X,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/router";
import { useSession } from "next-auth/react";
import type { DragEvent } from "react";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import ConfirmModal from "@/components/common/ConfirmModal";
import { Avatar, Badge, PageLoader } from "@/components/layouts/AppLayout";
import ProjectModal, {
	type ProjectFormData,
} from "@/components/projects/ProjectModal";
import AddStatusModal from "@/components/tasks/AddStatusModal";
import CreateTaskModal from "@/components/tasks/CreateTaskModal";
import { useProjects, useUpdateProject } from "@/hooks/projects";

import {
	useDeleteStatus,
	useReorderStatuses,
	useStatuses,
	validateOneStepForwardTransition,
} from "@/hooks/statuses";
import {
	useCreateTask,
	useDeleteTask,
	useTasks,
	useUpdateTask,
	useUpdateTaskStatus,
} from "@/hooks/tasks";
import { useDebouncedValue } from "@/hooks/useDebouncedValue";
import { useUsers } from "@/hooks/users";
import { toast } from "@/lib/toast";
import type { TaskStatusConfig } from "@/types/status";
import type { Task } from "@/types/task";
import type { User } from "@/types/user";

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
			return "Archived";
		default:
			return s || "";
	}
};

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
			if (found.id === "backlog") {
				return {
					bg: "var(--bg-muted)",
					border: "var(--border-strong)",
					color: "var(--text-muted)",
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

export default function ProjectDetailsPage() {
	const router = useRouter();
	const { id } = router.query;
	const { data: session } = useSession();

	// Filter states
	const [statusFilter, setStatusFilter] = useState<string>("all");
	const [priorityFilter, setPriorityFilter] = useState<string>("all");
	const [assigneeFilter, setAssigneeFilter] = useState<string>("all");
	const [searchQuery, setSearchQuery] = useState("");
	const debouncedSearchQuery = useDebouncedValue(searchQuery, 500);

	// Modals
	const [showCreateTaskModal, setShowCreateTaskModal] = useState(false);
	const [editingTask, setEditingTask] = useState<Task | null>(null);
	const [showEditProjectModal, setShowEditProjectModal] = useState(false);
	const [showAddStatusModal, setShowAddStatusModal] = useState(false);

	const projectIdParam =
		typeof router.query.id === "string" ? router.query.id : undefined;
	const { statuses = [] } = useStatuses(projectIdParam);
	const reorderStatusesMutation = useReorderStatuses(projectIdParam);
	const statusColumnElements = useRef(new Map<string, HTMLDivElement>());
	const previousStatusColumnRects = useRef(new Map<string, DOMRect>());

	useLayoutEffect(() => {
		const nextRects = new Map<string, DOMRect>();
		const reduceMotion = window.matchMedia(
			"(prefers-reduced-motion: reduce)",
		).matches;
		for (const status of statuses) {
			const element = statusColumnElements.current.get(status.id);
			if (!element) continue;
			const rect = element.getBoundingClientRect();
			const previousRect = previousStatusColumnRects.current.get(status.id);
			if (previousRect && !reduceMotion) {
				const deltaX = previousRect.left - rect.left;
				const deltaY = previousRect.top - rect.top;
				if (deltaX || deltaY) {
					element.animate(
						[
							{ transform: `translate(${deltaX}px, ${deltaY}px)` },
							{ transform: "translate(0, 0)" },
						],
						{
							duration: 260,
							easing: "cubic-bezier(0.2, 0, 0, 1)",
						},
					);
				}
			}
			nextRects.set(status.id, rect);
		}
		previousStatusColumnRects.current = nextRects;
	}, [statuses]);

	const persistStatusOrder = (statusIds: string[]) => {
		reorderStatusesMutation.mutate(statusIds, {
			onSuccess: () => toast.success("Status columns reordered successfully"),
			onError: () =>
				toast.error("Failed to reorder status columns", "Reorder Failed"),
		});
	};

	const moveStatus = (statusId: string, direction: -1 | 1) => {
		const currentIndex = statuses.findIndex((status) => status.id === statusId);
		const targetIndex = currentIndex + direction;
		if (currentIndex < 0 || targetIndex < 0 || targetIndex >= statuses.length)
			return;

		const reordered = [...statuses];
		[reordered[currentIndex], reordered[targetIndex]] = [
			reordered[targetIndex],
			reordered[currentIndex],
		];
		persistStatusOrder(reordered.map((status) => status.id));
	};

	const reorderStatusByDrop = (
		sourceStatusId: string,
		targetStatusId: string,
	) => {
		if (sourceStatusId === targetStatusId) return;
		const reordered = [...statuses];
		const sourceIndex = reordered.findIndex(
			(status) => status.id === sourceStatusId,
		);
		const targetIndex = reordered.findIndex(
			(status) => status.id === targetStatusId,
		);
		if (sourceIndex < 0 || targetIndex < 0) return;
		const [movedStatus] = reordered.splice(sourceIndex, 1);
		reordered.splice(targetIndex, 0, movedStatus);
		persistStatusOrder(reordered.map((status) => status.id));
	};

	// Auto-restore task modal if draft is in progress for this project
	useEffect(() => {
		try {
			const saved = localStorage.getItem("workstream_task_draft");
			if (saved) {
				const parsed = JSON.parse(saved);
				if (
					parsed?.isOpen &&
					(!parsed?.values?.projectId || parsed.values.projectId === id)
				) {
					setShowCreateTaskModal(true);
				}
			}
		} catch {}
	}, [id]);

	// Minimal Backlog popup modal
	const [showBacklogModal, setShowBacklogModal] = useState(false);

	useEffect(() => {
		if (
			router.query.tab === "backlog" ||
			(typeof window !== "undefined" && window.location.hash === "#backlog")
		) {
			setShowBacklogModal(true);
		}
	}, [router.query.tab]);

	const { projects = [], isLoading: pLoading } = useProjects();
	const { tasks = [], isLoading: tLoading } = useTasks(true);
	const { users = [], isLoading: uLoading } = useUsers();

	const updateTaskStatusMutation = useUpdateTaskStatus();
	const deleteTaskMutation = useDeleteTask();
	const createTaskMutation = useCreateTask();
	const updateTaskMutation = useUpdateTask();
	const updateProjectMutation = useUpdateProject();
	const deleteStatusMutation = useDeleteStatus(projectIdParam);
	const [confirmDeleteStatus, setConfirmDeleteStatus] =
		useState<TaskStatusConfig | null>(null);
	const [statusDeleteError, setStatusDeleteError] = useState<string | null>(
		null,
	);
	const safeProjects = Array.isArray(projects) ? projects : [];
	const safeTasks = Array.isArray(tasks) ? tasks : [];
	const safeUsers = Array.isArray(users) ? users : [];

	// Accurately resolve current user and role by matching id OR email
	const currentUser = useMemo(() => {
		if (session?.user?.id) {
			const u = safeUsers.find((user) => user.id === session.user.id);
			if (u) return u;
		}
		if (session?.user?.email) {
			const u = safeUsers.find(
				(user) =>
					user.email.toLowerCase() === session.user.email?.toLowerCase(),
			);
			if (u) return u;
		}
		return null;
	}, [session, safeUsers]);

	const activeRole = currentUser?.role || session?.user?.role || "member";
	const currentUserId = currentUser?.id || session?.user?.id || "";

	// Confirmation modal states
	const [confirmStatusData, setConfirmStatusData] = useState<{
		task: Task;
		nextStatus: Task["status"];
	} | null>(null);
	const [confirmDeleteTask, setConfirmDeleteTask] = useState<Task | null>(null);

	const handleConfirmStatusChange = () => {
		if (!confirmStatusData) return;
		const nextLabel = getStatusLabel(confirmStatusData.nextStatus, statuses);
		updateTaskStatusMutation.mutate(
			{
				taskId: confirmStatusData.task.id,
				status: confirmStatusData.nextStatus,
				userId: currentUserId,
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

	const [confirmPermanentDeleteTask, setConfirmPermanentDeleteTask] =
		useState<Task | null>(null);
	const [confirmRestoreTask, setConfirmRestoreTask] = useState<Task | null>(
		null,
	);

	const handleConfirmDelete = () => {
		if (!confirmDeleteTask) return;
		deleteTaskMutation.mutate(confirmDeleteTask.id, {
			onSuccess: () => {
				toast.success(
					"Deliverable safely moved to Archived Tasks",
					"Task Archived",
				);
			},
			onError: () => {
				toast.error("Failed to archive task", "Action Failed");
			},
			onSettled: () => setConfirmDeleteTask(null),
		});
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

	const handleRestoreToKanban = (taskToRestore: Task) => {
		updateTaskMutation.mutate(
			{
				id: taskToRestore.id,
				isDeleted: false,
				status: "todo" as Task["status"],
			},
			{
				onSuccess: () => {
					toast.success(
						`"${taskToRestore.title}" restored to active Kanban (To Do)`,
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

	const project = useMemo(() => {
		return safeProjects.find((p) => p.id === id);
	}, [safeProjects, id]);

	// Project members (sourced from project.members or enriched from safeUsers)
	const projectMembers = useMemo(() => {
		if (!project) return [];
		if (Array.isArray(project.members) && project.members.length > 0) {
			return project.members.map((m) => {
				const fullUser = safeUsers.find((u) => u.id === m.id);
				return {
					id: m.id,
					name: fullUser?.name || m.name || "Member",
					avatar: fullUser?.avatar || m.avatar,
					email: fullUser?.email || "",
					role: (fullUser?.role || "member") as "admin" | "member",
				};
			});
		}
		const memberIds = Array.isArray(project.memberIds) ? project.memberIds : [];
		return safeUsers.filter((u) => memberIds.includes(u.id));
	}, [project, safeUsers]);

	// Combined user directory for avatar/assignee lookups across both Admin and Member sessions
	const allAvailableUsers = useMemo(() => {
		const map = new Map<string, any>();
		projectMembers.forEach((m) => {
			map.set(m.id, m);
		});
		safeUsers.forEach((u) => {
			map.set(u.id, u);
		});
		return Array.from(map.values());
	}, [projectMembers, safeUsers]);

	const projectTasks = useMemo(() => {
		if (!project) return [];
		return safeTasks
			.filter((t) => t.projectId === project.id)
			.sort(
				(a, b) =>
					new Date(b.createdAt || 0).getTime() -
					new Date(a.createdAt || 0).getTime(),
			);
	}, [safeTasks, project]);

	if (pLoading || tLoading || (uLoading && activeRole === "admin")) {
		return <PageLoader />;
	}

	if (!project) {
		return (
			<div
				className="glass-card"
				style={{ padding: "48px 24px", textAlign: "center" }}
			>
				<h2
					style={{
						fontSize: "20px",
						fontWeight: 800,
						color: "var(--text-primary)",
						marginBottom: "8px",
					}}
				>
					Project Not Found
				</h2>
				<p style={{ color: "var(--text-muted)", marginBottom: "20px" }}>
					The project you are looking for does not exist or has been removed.
				</p>
				<Link
					href={activeRole === "admin" ? "/admin/projects" : "/member/projects"}
					className="btn-primary"
					style={{ display: "inline-flex", alignItems: "center", gap: "8px" }}
				>
					<ArrowLeft size={15} /> Return to Projects
				</Link>
			</div>
		);
	}

	// Active tasks exclude legacy backlog statuses and archived/soft-deleted tasks.
	const activeTasks = projectTasks.filter(
		(t) => !t.isDeleted && t.status !== "backlog",
	);

	// Tasks in the archive, including both soft-deleted tasks and legacy backlog tasks.
	const backlogTasks = projectTasks.filter(
		(t) => t.isDeleted || t.status === "backlog",
	);

	const completedCount = activeTasks.filter(
		(t) => t.status === "completed",
	).length;
	const completionRate =
		activeTasks.length > 0
			? Math.round((completedCount / activeTasks.length) * 100)
			: 0;

	// Filtered tasks for Kanban board (strictly non-backlog)
	const filteredTasks = activeTasks.filter((t) => {
		const matchesSearch =
			t.title.toLowerCase().includes(debouncedSearchQuery.toLowerCase()) ||
			t.description.toLowerCase().includes(debouncedSearchQuery.toLowerCase());
		const matchesStatus = statusFilter === "all" || t.status === statusFilter;
		const matchesPriority =
			priorityFilter === "all" || t.priority === priorityFilter;
		const matchesAssignee =
			assigneeFilter === "all" || t.assigneeId === assigneeFilter;
		return matchesSearch && matchesStatus && matchesPriority && matchesAssignee;
	});

	const openEditModal = () => {
		setShowEditProjectModal(true);
	};

	return (
		<div style={{ display: "flex", flexDirection: "column", gap: "24px" }}>
			{/* Project Header Bar */}
			<div className="glass-card" style={{ padding: "24px" }}>
				<div
					style={{
						display: "flex",
						justifyContent: "space-between",
						alignItems: "flex-start",
						flexWrap: "wrap",
						gap: "16px",
					}}
				>
					<div className="project-header-info">
						{/* Back Link */}
						<Link
							href={
								activeRole === "admin" ? "/admin/projects" : "/member/projects"
							}
							style={{
								display: "inline-flex",
								alignItems: "center",
								gap: "6px",
								fontSize: "12.5px",
								fontWeight: 600,
								color: activeRole === "admin" ? "#7c3aed" : "#0d9488",
								marginBottom: "10px",
							}}
						>
							<ArrowLeft size={14} /> Back to Projects
						</Link>

						<div
							style={{
								display: "flex",
								alignItems: "center",
								gap: "12px",
								flexWrap: "wrap",
							}}
						>
							<h1
								style={{
									fontSize: "24px",
									fontWeight: 800,
									color: "var(--text-primary)",
								}}
							>
								{project.name}
							</h1>
							<Badge
								label={project.status}
								color={
									project.status === "active"
										? "green"
										: project.status === "completed"
											? "blue"
											: "warning"
								}
							/>
						</div>

						{project.description && (
							<p
								className="project-description"
								style={{
									color: "var(--text-muted)",
									fontSize: "13.5px",
									marginTop: "6px",
									width: "360px",
									maxWidth: "100%",
									maxHeight: "62px",
									boxSizing: "border-box",
									display: "-webkit-box",
									WebkitBoxOrient: "vertical",
									WebkitLineClamp: 3,
									overflow: "hidden",
									lineHeight: 1.5,
									overflowWrap: "anywhere",
									wordBreak: "break-word",
								}}
							>
								{project.description}
							</p>
						)}

						{/* Project Metadata Summary */}
						<div
							style={{
								display: "flex",
								alignItems: "center",
								gap: "18px",
								marginTop: "14px",
								flexWrap: "wrap",
								fontSize: "12.5px",
								color: "var(--text-label)",
							}}
						>
							<div
								style={{ display: "flex", alignItems: "center", gap: "6px" }}
							>
								<span style={{ fontWeight: 700, color: "var(--text-primary)" }}>
									{completionRate}%
								</span>{" "}
								Complete
								<div
									style={{
										width: "80px",
										height: "6px",
										background: "#e2e8f0",
										borderRadius: "999px",
										overflow: "hidden",
									}}
								>
									<div
										style={{
											width: `${completionRate}%`,
											height: "100%",
											background:
												activeRole === "admin" ? "#7c3aed" : "#0d9488",
											borderRadius: "999px",
										}}
									/>
								</div>
							</div>

							<span>•</span>
							<span>
								<strong>{activeTasks.length}</strong> total tasks
							</span>
							<span>•</span>
							<span>
								<strong>{projectMembers.length}</strong> team members
							</span>
						</div>
					</div>

					{/* Admin-only controls */}
					{activeRole === "admin" && (
						<div
							className="project-header-actions"
							style={{
								display: "flex",
								gap: "8px",
								flexWrap: "nowrap",
								alignItems: "center",
							}}
						>
							<button
								type="button"
								onClick={openEditModal}
								className="btn-secondary"
								style={{
									display: "inline-flex",
									alignItems: "center",
									gap: "6px",
								}}
							>
								<Edit3 size={14} />
								<span>Edit Project</span>
							</button>
							<button
								type="button"
								onClick={() => setShowCreateTaskModal(true)}
								className="btn-primary"
								style={{
									display: "inline-flex",
									alignItems: "center",
									gap: "6px",
								}}
							>
								<Plus size={15} />
								<span>Create Task</span>
							</button>
						</div>
					)}
				</div>

				{/* Who is working on this project (Member Avatars) */}
				<div
					style={{
						display: "flex",
						alignItems: "center",
						gap: "10px",
						marginTop: "18px",
						paddingTop: "16px",
						borderTop: "1px solid var(--border-subtle)",
						flexWrap: "wrap",
					}}
				>
					<span
						style={{
							fontSize: "12px",
							fontWeight: 700,
							textTransform: "uppercase",
							color: "var(--text-muted)",
							letterSpacing: "0.04em",
						}}
					>
						Working on Project:
					</span>
					<div
						style={{
							display: "flex",
							alignItems: "center",
							gap: "6px",
							flexWrap: "wrap",
						}}
					>
						{projectMembers.map((member) => (
							<div
								key={member.id}
								style={{
									display: "inline-flex",
									alignItems: "center",
									gap: "6px",
									background: "var(--bg-subtle)",
									border: "1px solid var(--border-color)",
									padding: "3px 10px 3px 6px",
									borderRadius: "999px",
									fontSize: "12px",
									fontWeight: 500,
									color: "var(--text-primary)",
								}}
							>
								<Avatar name={member.name} size={20} />
								<span>{member.name}</span>
								{member.id === currentUserId && (
									<span
										style={{
											fontSize: "10px",
											fontWeight: 700,
											color: "#0d9488",
										}}
									>
										(You)
									</span>
								)}
							</div>
						))}
					</div>
				</div>
			</div>

			{/* Filters Toolbar */}
			<div
				style={{
					display: "flex",
					alignItems: "center",
					justifyContent: "space-between",
					flexWrap: "wrap",
					gap: "12px",
					padding: "16px",
					background: "var(--bg-surface)",
					borderRadius: "12px",
					border: "1px solid var(--border-color)",
					boxShadow: "0 1px 2px rgba(0,0,0,0.03)",
				}}
			>
				<div
					style={{
						display: "flex",
						gap: "10px",
						flex: 1,
						minWidth: "240px",
					}}
				>
					<input
						type="text"
						placeholder="Search tasks in this project…"
						value={searchQuery}
						onChange={(e) => setSearchQuery(e.target.value)}
						className="tf-input"
					/>
				</div>

				<div
					style={{
						display: "flex",
						alignItems: "center",
						gap: "10px",
						flexWrap: "wrap",
					}}
				>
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
								padding: "6px 10px",
								fontSize: "12.5px",
							}}
						>
							<option value="all">All</option>
							{statuses.map((s) => (
								<option key={s.id} value={s.id}>
									{s.label}
								</option>
							))}
						</select>
					</div>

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
								padding: "6px 10px",
								fontSize: "12.5px",
							}}
						>
							<option value="all">All</option>
							<option value="high">High</option>
							<option value="medium">Medium</option>
							<option value="low">Low</option>
						</select>
					</div>

					<div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
						<span
							style={{
								fontSize: "12px",
								fontWeight: 600,
								color: "var(--text-muted)",
							}}
						>
							Assignee:
						</span>
						<select
							value={assigneeFilter}
							onChange={(e) => setAssigneeFilter(e.target.value)}
							className="tf-input"
							style={{
								width: "auto",
								padding: "6px 10px",
								fontSize: "12.5px",
							}}
						>
							<option value="all">All Assignees</option>
							{projectMembers.map((m) => (
								<option key={m.id} value={m.id}>
									{m.name} {m.id === currentUserId ? "(You)" : ""}
								</option>
							))}
						</select>
					</div>

					{activeRole === "admin" && (
						<button
							type="button"
							onClick={() => setShowAddStatusModal(true)}
							disabled={statuses.length >= 5}
							className="btn-secondary"
							style={{
								display: "inline-flex",
								alignItems: "center",
								gap: "6px",
								fontSize: "12px",
								padding: "6px 12px",
								height: "34px",
								borderRadius: "8px",
								opacity: statuses.length >= 5 ? 0.6 : 1,
								cursor: statuses.length >= 5 ? "not-allowed" : "pointer",
								marginLeft: "auto",
							}}
							title={
								statuses.length >= 5
									? "Limit: 5/5 statuses reached"
									: "Add custom column"
							}
						>
							<Plus size={14} />
							<span>Add Column ({statuses.length}/5)</span>
						</button>
					)}
				</div>
			</div>

			{/* Dynamic Kanban Board Columns (Max 5) */}
			<div
				style={{
					display: "grid",
					gridTemplateColumns: `repeat(${Math.max(statuses.length, 3)}, minmax(280px, 1fr))`,
					gap: "18px",
					alignItems: "stretch",
					overflowX: "auto",
					paddingBottom: "12px",
				}}
			>
				{statuses.map((status) => {
					const colTasks = filteredTasks.filter((t) => t.status === status.id);
					return (
						<div
							key={status.id}
							ref={(element) => {
								if (element)
									statusColumnElements.current.set(status.id, element);
								else statusColumnElements.current.delete(status.id);
							}}
						>
							<KanbanColumn
								title={status.label}
								count={colTasks.length}
								tasks={colTasks}
								users={allAvailableUsers}
								activeRole={activeRole}
								currentUserId={currentUserId}
								statuses={statuses}
								statusConfig={status}
								onMoveStatus={moveStatus}
								onReorderStatus={reorderStatusByDrop}
								onDeleteStatus={(st) => {
									setStatusDeleteError(null);
									setConfirmDeleteStatus(st);
								}}
								onStatusChange={(taskId, nextStatus) => {
									const t = safeTasks.find((x) => x.id === taskId);
									if (
										t &&
										t.status !== nextStatus &&
										validateOneStepForwardTransition(
											t.status,
											nextStatus,
											statuses,
											(msg, title) => toast.warning(msg, title),
										)
									) {
										setConfirmStatusData({ task: t, nextStatus });
									}
								}}
								onDeleteTask={(taskId) => {
									const t = safeTasks.find((x) => x.id === taskId);
									if (t) setConfirmDeleteTask(t);
								}}
								onEditTask={(task) => setEditingTask(task)}
								color={status.color}
							/>
						</div>
					);
				})}
			</div>

			{/* Archived tasks popup modal */}
			{showBacklogModal && (
				<div
					role="dialog"
					aria-modal="true"
					aria-labelledby="archive-modal-title"
					tabIndex={-1}
					style={{
						position: "fixed",
						inset: 0,
						background: "var(--bg-overlay)",
						backdropFilter: "blur(4px)",
						display: "flex",
						alignItems: "center",
						justifyContent: "center",
						zIndex: 1000,
						padding: "16px",
					}}
					onKeyDown={(e) => {
						if (e.key === "Escape") {
							setShowBacklogModal(false);
						}
					}}
				>
					<div
						style={{
							background: "var(--bg-surface)",
							border: "1px solid var(--border-color)",
							borderRadius: "16px",
							maxWidth: "680px",
							width: "100%",
							maxHeight: "85vh",
							display: "flex",
							flexDirection: "column",
							boxShadow: "0 20px 45px rgba(15, 23, 42, 0.2)",
							overflow: "hidden",
							animation: "scaleUp 0.15s ease-out",
						}}
					>
						{/* Modal Header */}
						<div
							style={{
								padding: "16px 20px",
								borderBottom: "1px solid var(--border-subtle)",
								display: "flex",
								alignItems: "center",
								justifyContent: "space-between",
								background: "var(--bg-subtle)",
							}}
						>
							<div
								style={{ display: "flex", alignItems: "center", gap: "10px" }}
							>
								<div
									style={{
										width: "32px",
										height: "32px",
										borderRadius: "8px",
										background: backlogTasks.length > 0 ? "#fef3c7" : "#f1f5f9",
										color: backlogTasks.length > 0 ? "#92400e" : "#64748b",
										display: "flex",
										alignItems: "center",
										justifyContent: "center",
									}}
								>
									<Archive size={16} />
								</div>
								<div>
									<div
										style={{
											display: "flex",
											alignItems: "center",
											gap: "8px",
										}}
									>
										<h3
											style={{
												fontSize: "16px",
												fontWeight: 700,
												color: "var(--text-primary)",
												margin: 0,
											}}
										>
											Archived Tasks
										</h3>
										<span
											style={{
												fontSize: "11px",
												fontWeight: 700,
												padding: "2px 7px",
												borderRadius: "999px",
												background:
													backlogTasks.length > 0 ? "#fef3c7" : "#f1f5f9",
												color: backlogTasks.length > 0 ? "#92400e" : "#64748b",
												border: `1px solid ${backlogTasks.length > 0 ? "#fde68a" : "#cbd5e1"}`,
											}}
										>
											{backlogTasks.length}{" "}
											{backlogTasks.length === 1 ? "task" : "tasks"}
										</span>
									</div>
									<p
										style={{
											fontSize: "12px",
											color: "var(--text-muted)",
											margin: "2px 0 0",
										}}
									>
										Archived deliverables safely kept outside the active Kanban
										board
									</p>
								</div>
							</div>

							<button
								type="button"
								onClick={() => setShowBacklogModal(false)}
								style={{
									background: "var(--bg-surface)",
									border: "1px solid var(--border-color)",
									borderRadius: "8px",
									width: "30px",
									height: "30px",
									display: "flex",
									alignItems: "center",
									justifyContent: "center",
									cursor: "pointer",
									color: "var(--text-muted)",
								}}
								aria-label="Close archived tasks popup"
							>
								<X size={16} />
							</button>
						</div>

						{/* Modal Body: Task List */}
						<div
							style={{
								padding: "18px 20px",
								overflowY: "auto",
								flex: 1,
								display: "flex",
								flexDirection: "column",
								gap: "10px",
							}}
						>
							{backlogTasks.length === 0 ? (
								<div
									style={{
										padding: "36px 20px",
										textAlign: "center",
										background: "var(--bg-subtle)",
										borderRadius: "10px",
										border: "1px dashed #cbd5e1",
										display: "flex",
										flexDirection: "column",
										alignItems: "center",
										gap: "8px",
									}}
								>
									<Archive size={26} style={{ color: "var(--text-faint)" }} />
									<div
										style={{
											fontSize: "14px",
											fontWeight: 600,
											color: "var(--text-label)",
										}}
									>
										No archived deliverables
									</div>
									<p
										style={{
											fontSize: "12px",
											color: "var(--text-faint)",
											maxWidth: "380px",
											margin: 0,
										}}
									>
										When tasks are removed from the Kanban board, they will
										appear here as unassigned items.
									</p>
								</div>
							) : (
								backlogTasks.map((t) => {
									const priorityBg =
										t.priority === "high"
											? "#fef2f2"
											: t.priority === "medium"
												? "#fffbeb"
												: "#f0fdf4";
									const priorityColor =
										t.priority === "high"
											? "#dc2626"
											: t.priority === "medium"
												? "#d97706"
												: "#16a34a";
									const priorityBorder =
										t.priority === "high"
											? "#fecaca"
											: t.priority === "medium"
												? "#fde68a"
												: "#bbf7d0";

									return (
										<div
											key={t.id}
											style={{
												display: "flex",
												justifyContent: "space-between",
												alignItems: "center",
												flexWrap: "wrap",
												gap: "12px",
												padding: "12px 14px",
												borderRadius: "10px",
												background: "var(--bg-subtle)",
												border: "1px solid var(--border-color)",
											}}
										>
											<div
												style={{
													display: "flex",
													flexDirection: "column",
													gap: "4px",
													flex: 1,
													minWidth: "200px",
												}}
											>
												<div
													style={{
														display: "flex",
														alignItems: "center",
														gap: "8px",
														flexWrap: "wrap",
													}}
												>
													<Link
														href={
															activeRole === "admin"
																? `/admin/tasks/${t.id}`
																: `/member/tasks/${t.id}`
														}
														style={{
															fontSize: "13.5px",
															fontWeight: 700,
															color: "var(--text-primary)",
															textDecoration: "none",
														}}
													>
														{t.title}
													</Link>
													<span
														style={{
															fontSize: "10px",
															fontWeight: 700,
															textTransform: "uppercase",
															padding: "2px 6px",
															borderRadius: "4px",
															background: priorityBg,
															color: priorityColor,
															border: `1px solid ${priorityBorder}`,
														}}
													>
														{t.priority}
													</span>
													<span
														style={{
															fontSize: "10px",
															fontWeight: 700,
															textTransform: "uppercase",
															padding: "2px 6px",
															borderRadius: "4px",
															background: "var(--bg-muted)",
															color: "var(--text-muted)",
															border: "1px solid var(--border-strong)",
														}}
													>
														Archived
													</span>
												</div>
												{t.description && (
													<p
														style={{
															fontSize: "12px",
															color: "var(--text-muted)",
															margin: 0,
															maxWidth: "450px",
															overflow: "hidden",
															textOverflow: "ellipsis",
															whiteSpace: "nowrap",
														}}
													>
														{t.description}
													</p>
												)}
												<div
													style={{
														display: "flex",
														alignItems: "center",
														gap: "10px",
														fontSize: "11px",
														color: "var(--text-faint)",
													}}
												>
													<span
														style={{
															display: "inline-flex",
															alignItems: "center",
															gap: "4px",
															fontStyle: "italic",
														}}
													>
														<UserX size={12} />
														Unassigned
													</span>
													{t.dueDate && (
														<span>
															Due:{" "}
															{new Date(t.dueDate).toLocaleDateString([], {
																month: "short",
																day: "numeric",
															})}
														</span>
													)}
												</div>
											</div>

											{/* Right: Actions */}
											<div
												style={{
													display: "inline-flex",
													alignItems: "center",
													gap: "6px",
													flexShrink: 0,
												}}
											>
												<button
													type="button"
													onClick={() => {
														setConfirmRestoreTask(t);
													}}
													disabled={updateTaskStatusMutation.isPending}
													style={{
														background: "var(--tint-green-bg)",
														border: "1px solid var(--tint-green-border)",
														color: "#065f46",
														cursor: "pointer",
														padding: "5px 7px",
														borderRadius: "6px",
														display: "inline-flex",
														alignItems: "center",
														justifyContent: "center",
														transition: "all 0.15s ease",
													}}
													title="Restore task to Kanban board (To Do)"
													aria-label="Restore task to Kanban board (To Do)"
												>
													<RotateCcw size={13} style={{ color: "#065f46" }} />
												</button>

												{activeRole === "admin" && (
													<>
														<button
															type="button"
															onClick={() => {
																setEditingTask(t);
																setShowBacklogModal(false);
															}}
															style={{
																background: "var(--bg-surface)",
																border: "1px solid var(--border-strong)",
																color: "var(--text-secondary)",
																cursor: "pointer",
																padding: "5px 7px",
																borderRadius: "6px",
																display: "inline-flex",
																alignItems: "center",
																justifyContent: "center",
																transition: "all 0.15s ease",
															}}
															title="Assign member and edit details"
															aria-label="Edit task"
														>
															<Edit3
																size={13}
																style={{ color: "var(--text-muted)" }}
															/>
														</button>

														<button
															type="button"
															onClick={() => setConfirmPermanentDeleteTask(t)}
															style={{
																background: "var(--tint-red-bg)",
																border: "1px solid var(--tint-red-border)",
																color: "#dc2626",
																cursor: "pointer",
																padding: "5px 7px",
																borderRadius: "6px",
																display: "inline-flex",
																alignItems: "center",
																justifyContent: "center",
																transition: "all 0.15s ease",
															}}
															title="Permanently delete deliverable"
															aria-label="Permanently delete deliverable"
														>
															<Trash2 size={13} style={{ color: "#dc2626" }} />
														</button>
													</>
												)}
											</div>
										</div>
									);
								})
							)}
						</div>
					</div>
				</div>
			)}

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
							subtitle="Transition deliverable stage and notify team"
							variant="primary"
							confirmText={confirmButtonText}
							cancelText="Cancel"
							isLoading={updateTaskStatusMutation.isPending}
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
										<div
											style={{
												fontSize: "12px",
												color: "var(--text-muted)",
											}}
										>
											Project: <strong>{project.name}</strong>
										</div>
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
													signals active work to your team. Progress will
													reflect across project dashboards.
												</>
											) : isToCompleted ? (
												<>
													Completing this task updates project milestone
													progress and notifies collaborators.
												</>
											) : (
												<>
													This will shift this deliverable to the{" "}
													<strong>{nextLabel}</strong> stage.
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
					const taskAssignee = safeUsers.find(
						(u) => u.id === confirmDeleteTask.assigneeId,
					);
					return (
						<ConfirmModal
							isOpen={Boolean(confirmDeleteTask)}
							title="Archive Task"
							subtitle="Remove deliverable from the active board"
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
									{/* Item Preview Card */}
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
										<div
											style={{
												display: "flex",
												alignItems: "center",
												flexWrap: "wrap",
												gap: "8px 12px",
												fontSize: "12px",
												color: "var(--text-muted)",
											}}
										>
											<div
												style={{
													display: "inline-flex",
													alignItems: "center",
													gap: "5px",
													flexShrink: 0,
													whiteSpace: "nowrap",
												}}
											>
												<UserIcon size={13} color="#94a3b8" />
												<span>
													{taskAssignee ? (
														<strong>{taskAssignee.name}</strong>
													) : (
														"Unassigned"
													)}
												</span>
											</div>
											<span>•</span>
											<span style={{ whiteSpace: "nowrap" }}>
												Project: <strong>{project.name}</strong>
											</span>
										</div>
									</div>

									{/* Clean Notice Box */}
									<div
										style={{
											display: "flex",
											alignItems: "flex-start",
											gap: "10px",
											padding: "12px 14px",
											background: "var(--tint-blue-bg)",
											border: "1px solid var(--tint-blue-border)",
											borderRadius: "10px",
											color: "var(--tint-blue-text)",
											fontSize: "12.5px",
											lineHeight: 1.45,
										}}
									>
										<Info
											size={16}
											color="var(--tint-blue-text)"
											style={{ flexShrink: 0, marginTop: "1px" }}
										/>
										<div>
											This task will not be deleted. It will be unassigned and
											archived. You can restore it from the{" "}
											<strong>Archived Tasks</strong> section at any time.
										</div>
									</div>
								</div>
							}
						/>
					);
				})()}

			{/* Task Permanent Deletion Confirmation Modal */}
			{confirmPermanentDeleteTask && (
				<ConfirmModal
					isOpen={Boolean(confirmPermanentDeleteTask)}
					title="Permanently Delete Task"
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
									Project: <strong>{project.name}</strong>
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
									<strong>Permanent Deletion:</strong> All details, comments,
									and activity history associated with this task will be erased
									immediately.
								</div>
							</div>
						</div>
					}
				/>
			)}

			{/* Restore Task Confirmation Modal */}
			{confirmRestoreTask && (
				<ConfirmModal
					isOpen={Boolean(confirmRestoreTask)}
					title="Restore Task to Kanban"
					subtitle="Move back to active project board"
					variant="primary"
					confirmText="Restore to Kanban (To Do)"
					cancelText="Cancel"
					isLoading={updateTaskMutation.isPending}
					onConfirm={() => {
						if (!confirmRestoreTask) return;
						handleRestoreToKanban(confirmRestoreTask);
					}}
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
									Project: <strong>{project.name}</strong>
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
									This task will be restored from Archived Tasks and placed into
									the <strong>To Do</strong> column for active work.
								</div>
							</div>
						</div>
					}
				/>
			)}

			{/* Status Deletion Confirmation Modal */}
			{confirmDeleteStatus &&
				(() => {
					const tasksInThisStatus = projectTasks.filter(
						(t) => !t.isDeleted && t.status === confirmDeleteStatus.id,
					);
					const hasAssignedTasks = tasksInThisStatus.length > 0;

					return (
						<ConfirmModal
							isOpen={Boolean(confirmDeleteStatus)}
							title="Delete Workflow Status"
							subtitle="Remove status column from Kanban board"
							variant="danger"
							confirmText={
								hasAssignedTasks
									? "Delete Status & Move Tasks to Todo"
									: "Delete Status"
							}
							cancelText="Cancel"
							isLoading={deleteStatusMutation.isPending}
							onConfirm={() => {
								if (!confirmDeleteStatus) return;
								deleteStatusMutation.mutate(confirmDeleteStatus.id, {
									onSuccess: () => {
										toast.success(
											hasAssignedTasks
												? `Status "${confirmDeleteStatus.label}" deleted. ${tasksInThisStatus.length} task(s) moved to Todo.`
												: `Workflow status "${confirmDeleteStatus.label}" deleted`,
										);
										setConfirmDeleteStatus(null);
										setStatusDeleteError(null);
									},
									onError: (err: any) => {
										toast.error("Failed to delete workflow status");
										setStatusDeleteError(
											err?.response?.data?.message ||
												err?.message ||
												"Failed to delete status",
										);
									},
								});
							}}
							onClose={() => {
								setConfirmDeleteStatus(null);
								setStatusDeleteError(null);
							}}
							message={
								<div
									style={{
										display: "flex",
										flexDirection: "column",
										gap: "14px",
									}}
								>
									<div
										style={{
											display: "flex",
											alignItems: "center",
											gap: "10px",
											padding: "12px 14px",
											background: "var(--bg-subtle)",
											border: "1px solid var(--border-color)",
											borderRadius: "12px",
										}}
									>
										<span
											style={{
												width: "12px",
												height: "12px",
												borderRadius: "50%",
												background: confirmDeleteStatus.color,
												display: "inline-block",
											}}
										/>
										<span
											style={{
												fontSize: "15px",
												fontWeight: 700,
												color: "var(--text-primary)",
											}}
										>
											{confirmDeleteStatus.label}
										</span>
									</div>

									{hasAssignedTasks ? (
										<div
											style={{
												display: "flex",
												alignItems: "flex-start",
												gap: "10px",
												padding: "12px 14px",
												background: "var(--tint-amber-bg)",
												border: "1px solid var(--tint-amber-border)",
												borderRadius: "10px",
												color: "var(--tint-amber-text)",
												fontSize: "12.5px",
												lineHeight: 1.45,
											}}
										>
											<AlertTriangle
												size={16}
												color="#d97706"
												style={{ flexShrink: 0, marginTop: "1px" }}
											/>
											<div>
												<strong>Notice:</strong> There{" "}
												{tasksInThisStatus.length === 1 ? "is" : "are"}{" "}
												<strong>
													{tasksInThisStatus.length}{" "}
													{tasksInThisStatus.length === 1 ? "task" : "tasks"}
												</strong>{" "}
												currently in this column. Deleting this column will
												automatically move{" "}
												{tasksInThisStatus.length === 1 ? "it" : "them"} to the{" "}
												<strong>To Do</strong> column.
											</div>
										</div>
									) : (
										<div
											style={{
												display: "flex",
												alignItems: "flex-start",
												gap: "10px",
												padding: "12px 14px",
												background: "var(--tint-amber-bg)",
												border: "1px solid var(--tint-amber-border)",
												borderRadius: "10px",
												color: "var(--tint-amber-text)",
												fontSize: "12.5px",
												lineHeight: 1.45,
											}}
										>
											<AlertTriangle
												size={16}
												color="#d97706"
												style={{ flexShrink: 0, marginTop: "1px" }}
											/>
											<div>
												Are you sure you want to remove this workflow status?
											</div>
										</div>
									)}

									{statusDeleteError && (
										<div
											style={{
												padding: "8px 12px",
												background: "var(--tint-red-bg)",
												border: "1px solid var(--tint-red-border)",
												borderRadius: "6px",
												color: "var(--tint-red-text)",
												fontSize: "12px",
												lineHeight: 1.4,
											}}
										>
											{statusDeleteError}
										</div>
									)}
								</div>
							}
						/>
					);
				})()}

			{/* Add Status / Column Modal */}
			<AddStatusModal
				isOpen={showAddStatusModal}
				projectId={projectIdParam || ""}
				onClose={() => setShowAddStatusModal(false)}
			/>

			{/* 3-Step Create / Edit Task Modal */}
			{(showCreateTaskModal || editingTask) && (
				<CreateTaskModal
					projectId={editingTask?.projectId || project.id}
					projectName={project.name}
					projects={[project]}
					projectMembers={projectMembers}
					initialTask={editingTask}
					onClose={() => {
						try {
							localStorage.removeItem("workstream_task_draft");
						} catch {}
						setShowCreateTaskModal(false);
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
							createTaskMutation.mutate(
								taskData as unknown as Omit<Task, "id" | "createdAt">,
								{
									onSuccess: () => {
										toast.success("Task created successfully");
										try {
											localStorage.removeItem("workstream_task_draft");
										} catch {}
										setShowCreateTaskModal(false);
									},
									onError: (error: Error) => {
										toast.error(error.message || "Failed to create task");
									},
								},
							);
						}
					}}
					isPending={
						editingTask
							? updateTaskMutation.isPending
							: createTaskMutation.isPending
					}
				/>
			)}

			{/* Edit Project Modal (Admin Only - Reuses the exact same ProjectModal) */}
			<ProjectModal
				isOpen={showEditProjectModal}
				onClose={() => setShowEditProjectModal(false)}
				mode="edit"
				initialProject={project}
				allUsers={safeUsers}
				isPending={updateProjectMutation.isPending}
				onSubmit={(data: ProjectFormData) => {
					updateProjectMutation.mutate(
						{
							id: project.id,
							name: data.name,
							description: data.description,
							status: data.status,
							startDate: data.startDate,
							dueDate: data.dueDate,
							memberIds: data.memberIds,
						},
						{
							onSuccess: () => {
								toast.success("Project updated successfully");
								setShowEditProjectModal(false);
							},
							onError: (err: any) => {
								const msg =
									err?.response?.data?.error ||
									err?.message ||
									"Failed to update project";
								toast.error(msg);
							},
						},
					);
				}}
			/>
		</div>
	);
}

function KanbanColumn({
	title,
	count,
	tasks,
	users,
	activeRole,
	currentUserId,
	statuses,
	statusConfig,
	onMoveStatus,
	onReorderStatus,
	onDeleteStatus,
	onStatusChange,
	onDeleteTask,
	onEditTask,
	color,
}: {
	title: string;
	count: number;
	tasks: Task[];
	users: any[];
	activeRole: string;
	currentUserId: string;
	statuses: TaskStatusConfig[];
	statusConfig?: TaskStatusConfig;
	onMoveStatus?: (statusId: string, direction: -1 | 1) => void;
	onReorderStatus?: (sourceStatusId: string, targetStatusId: string) => void;
	onDeleteStatus?: (status: TaskStatusConfig) => void;
	onStatusChange: (taskId: string, nextStatus: Task["status"]) => void;
	onDeleteTask: (taskId: string) => void;
	onEditTask: (task: Task) => void;
	color: string;
}) {
	const [openMenuTaskId, setOpenMenuTaskId] = useState<string | null>(null);
	const [isDragOver, setIsDragOver] = useState(false);
	const [draggingTaskId, setDraggingTaskId] = useState<string | null>(null);

	const handleDrop = (event: DragEvent<HTMLDivElement>) => {
		event.preventDefault();
		setIsDragOver(false);
		setDraggingTaskId(null);
		const statusId = event.dataTransfer.getData("text/status-id");
		if (statusId && statusConfig?.id && onReorderStatus) {
			onReorderStatus(statusId, statusConfig.id);
			return;
		}
		const taskId = event.dataTransfer.getData("text/task-id");
		if (taskId && statusConfig && statusConfig.id) {
			onStatusChange(taskId, statusConfig.id);
		}
	};

	return (
		<div
			onDragOver={(event) => {
				event.preventDefault();
				event.dataTransfer.dropEffect = "move";
				setIsDragOver(true);
			}}
			onDragLeave={(event) => {
				if (!event.currentTarget.contains(event.relatedTarget as Node)) {
					setIsDragOver(false);
				}
			}}
			onDrop={handleDrop}
			style={{
				background: isDragOver
					? "linear-gradient(135deg, rgba(6, 182, 212, 0.14) 0%, rgba(20, 184, 166, 0.16) 50%, rgba(56, 189, 248, 0.12) 100%)"
					: "var(--bg-surface)",
				borderRadius: "12px",
				border: isDragOver
					? "1.5px solid #22d3ee"
					: "1px solid var(--border-color)",
				padding: "16px",
				display: "flex",
				flexDirection: "column",
				gap: "14px",
				minHeight: "450px",
				height: "100%",
				boxShadow: isDragOver
					? "0 0 0 3px rgba(34, 211, 238, 0.22), 0 0 24px rgba(6, 182, 212, 0.32), inset 0 0 18px rgba(34, 211, 238, 0.12)"
					: "0 1px 2px rgba(0,0,0,0.02)",
				transition:
					"background 0.15s ease, border-color 0.15s ease, box-shadow 0.15s ease",
			}}
		>
			{/* Column Title */}
			<div
				style={{
					display: "flex",
					justifyContent: "space-between",
					alignItems: "center",
				}}
			>
				<div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
					{activeRole === "admin" && statusConfig && (
						<button
							type="button"
							draggable
							onDragStart={(event) => {
								event.dataTransfer.effectAllowed = "move";
								event.dataTransfer.setData("text/status-id", statusConfig.id);
							}}
							aria-label={`Drag to reorder ${title} status column`}
							title={`Drag to reorder ${title}`}
							style={{
								display: "inline-flex",
								border: "none",
								padding: 0,
								background: "transparent",
								cursor: "grab",
								color: "var(--text-faint)",
								alignItems: "center",
							}}
						>
							<GripVertical size={15} />
						</button>
					)}
					<span
						style={{
							width: "8px",
							height: "8px",
							borderRadius: "50%",
							background: color,
						}}
					/>
					<span
						style={{
							fontSize: "12.5px",
							fontWeight: 800,
							color: "var(--text-primary)",
							letterSpacing: "0.04em",
						}}
					>
						{title}
					</span>
				</div>
				<div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
					<span
						style={{
							fontSize: "11.5px",
							fontWeight: 700,
							background: "var(--bg-muted)",
							color: "var(--text-label)",
							padding: "2px 8px",
							borderRadius: "999px",
						}}
					>
						{count}
					</span>
					{activeRole === "admin" && statusConfig && onMoveStatus && (
						<>
							<button
								type="button"
								onClick={() => onMoveStatus(statusConfig.id, -1)}
								disabled={statuses[0]?.id === statusConfig.id}
								title={`Move ${title} left`}
								style={{
									background: "transparent",
									border: "none",
									padding: "2px",
									cursor:
										statuses[0]?.id === statusConfig.id
											? "not-allowed"
											: "pointer",
									color: "var(--text-faint)",
									display: "inline-flex",
								}}
							>
								<ArrowLeft size={14} />
							</button>
							<button
								type="button"
								onClick={() => onMoveStatus(statusConfig.id, 1)}
								disabled={statuses.at(-1)?.id === statusConfig.id}
								title={`Move ${title} right`}
								style={{
									background: "transparent",
									border: "none",
									padding: "2px",
									cursor:
										statuses.at(-1)?.id === statusConfig.id
											? "not-allowed"
											: "pointer",
									color: "var(--text-faint)",
									display: "inline-flex",
								}}
							>
								<ArrowRight size={14} />
							</button>
						</>
					)}
					{activeRole === "admin" &&
						statusConfig &&
						!statusConfig.isDefault &&
						onDeleteStatus && (
							<button
								type="button"
								onClick={() => onDeleteStatus(statusConfig)}
								title={`Delete ${title} column`}
								style={{
									background: "transparent",
									border: "none",
									padding: "2px 4px",
									cursor: "pointer",
									color: "var(--text-faint)",
									display: "inline-flex",
									alignItems: "center",
									justifyContent: "center",
									borderRadius: "4px",
								}}
								onMouseEnter={(e) => (e.currentTarget.style.color = "#ef4444")}
								onMouseLeave={(e) =>
									(e.currentTarget.style.color = "var(--text-faint)")
								}
							>
								<Trash2 size={13} />
							</button>
						)}
				</div>
			</div>

			{/* Task Cards List */}
			<div
				style={{
					display: "flex",
					flexDirection: "column",
					gap: "10px",
					flex: 1,
				}}
			>
				{tasks.length === 0 ? (
					<div
						style={{
							padding: "32px 14px",
							textAlign: "center",
							fontSize: "12.5px",
							color: "var(--text-faint)",
							border: "1px dashed #e2e8f0",
							borderRadius: "8px",
							background: "var(--bg-subtle)",
							flex: 1,
							display: "flex",
							alignItems: "center",
							justifyContent: "center",
						}}
					>
						No tasks in {title.toLowerCase()}
					</div>
				) : (
					tasks.map((task) => {
						const assignee = users.find((u) => u.id === task.assigneeId);
						const isAssignedToMe = task.assigneeId === currentUserId;
						// Can this user edit this task?
						// Admin can edit all tasks; Member can ONLY edit if assigned to them!
						const canEditStatus = activeRole === "admin" || isAssignedToMe;

						const isDragging = draggingTaskId === task.id;

						return (
							<div
								key={task.id}
								draggable={canEditStatus}
								onDragStart={(event) => {
									if (!canEditStatus) {
										event.preventDefault();
										return;
									}
									event.dataTransfer.effectAllowed = "move";
									event.dataTransfer.setData("text/task-id", task.id);
									event.dataTransfer.setDragImage(event.currentTarget, 24, 24);
									setDraggingTaskId(task.id);
								}}
								onDragEnd={() => {
									setDraggingTaskId(null);
									setIsDragOver(false);
								}}
								style={{
									cursor: canEditStatus
										? isDragging
											? "grabbing"
											: "grab"
										: "default",
									background: isDragging
										? "linear-gradient(135deg, rgba(6, 182, 212, 0.16), rgba(20, 184, 166, 0.12))"
										: isAssignedToMe
											? "var(--bg-surface)"
											: "var(--bg-subtle)",
									border: isDragging
										? "1.5px dashed #22d3ee"
										: isAssignedToMe
											? activeRole === "member"
												? "1px solid #14b8a6"
												: "1px solid var(--border-strong)"
											: "1px solid var(--border-color)",
									borderRadius: "10px",
									padding: "14px",
									display: "flex",
									flexDirection: "column",
									gap: "10px",
									opacity: isDragging ? 0.55 : 1,
									transform: isDragging ? "scale(0.98)" : "scale(1)",
									transition:
										"opacity 0.15s ease, transform 0.15s ease, background 0.15s ease, border-color 0.15s ease, box-shadow 0.15s ease",
									boxShadow: isDragging
										? "0 0 16px rgba(34, 211, 238, 0.28)"
										: isAssignedToMe
											? "0 2px 6px rgba(13, 148, 136, 0.08)"
											: "none",
									position: "relative",
									minWidth: 0,
									overflowWrap: "anywhere",
									wordBreak: "break-word",
								}}
							>
								{/* Card Header */}
								<div
									style={{
										display: "flex",
										justifyContent: "space-between",
										alignItems: "center",
										gap: "8px",
									}}
								>
									<div
										style={{
											display: "flex",
											alignItems: "center",
											gap: "6px",
											flexWrap: "wrap",
										}}
									>
										<Badge label={task.priority} color={task.priority} />
									</div>

									{/* Action buttons: Simple View button + 3-Dot Options Menu */}
									<div
										style={{
											display: "flex",
											alignItems: "center",
											gap: "6px",
										}}
									>
										<Link
											href={
												activeRole === "admin"
													? `/admin/tasks/${task.id}`
													: `/member/tasks/${task.id}`
											}
											style={{
												display: "inline-flex",
												alignItems: "center",
												gap: "4px",
												fontSize: "11px",
												fontWeight: 600,
												color: "var(--text-label)",
												background: "var(--bg-muted)",
												border: "1px solid var(--border-color)",
												padding: "2px 7px",
												borderRadius: "5px",
												textDecoration: "none",
												transition: "all 0.15s ease",
											}}
											title="View task details & comments"
										>
											<Eye size={11} style={{ color: "var(--text-muted)" }} />
											<span>View</span>
										</Link>

										{/* 3-Dot Options Menu in top-right - Admin Only */}
										{activeRole === "admin" && (
											<div style={{ position: "relative" }}>
												<button
													type="button"
													onClick={(e) => {
														e.stopPropagation();
														setOpenMenuTaskId(
															openMenuTaskId === task.id ? null : task.id,
														);
													}}
													style={{
														background:
															openMenuTaskId === task.id
																? "var(--bg-muted)"
																: "transparent",
														border: "none",
														color: "var(--text-muted)",
														borderRadius: "6px",
														padding: "4px",
														cursor: "pointer",
														display: "flex",
														alignItems: "center",
														justifyContent: "center",
														transition: "all 0.15s",
													}}
													title="Task actions"
													aria-label="Task actions"
												>
													<MoreVertical size={16} />
												</button>

												{openMenuTaskId === task.id && (
													<>
														{/* Backdrop to close menu on outside click */}
														<button
															type="button"
															aria-label="Close menu"
															style={{
																position: "fixed",
																inset: 0,
																zIndex: 40,
																background: "transparent",
																border: "none",
																padding: 0,
																margin: 0,
																cursor: "default",
															}}
															onKeyDown={(e) => {
																if (e.key === "Escape") {
																	e.stopPropagation();
																	setOpenMenuTaskId(null);
																}
															}}
															onClick={(e) => {
																e.stopPropagation();
																setOpenMenuTaskId(null);
															}}
														/>
														<div
															style={{
																position: "absolute",
																top: "100%",
																right: 0,
																marginTop: "4px",
																background: "var(--bg-surface)",
																border: "1px solid var(--border-color)",
																borderRadius: "8px",
																boxShadow:
																	"0 10px 25px -5px rgba(15, 23, 42, 0.15), 0 8px 10px -6px rgba(15, 23, 42, 0.1)",
																padding: "4px",
																minWidth: "130px",
																zIndex: 50,
																display: "flex",
																flexDirection: "column",
																gap: "2px",
															}}
														>
															{activeRole === "admin" && (
																<button
																	type="button"
																	onClick={(e) => {
																		e.stopPropagation();
																		setOpenMenuTaskId(null);
																		onEditTask(task);
																	}}
																	style={{
																		background: "transparent",
																		border: "none",
																		padding: "6px 10px",
																		borderRadius: "5px",
																		textAlign: "left",
																		fontSize: "12px",
																		fontWeight: 600,
																		color: "var(--text-secondary)",
																		cursor: "pointer",
																		display: "flex",
																		alignItems: "center",
																		gap: "8px",
																		width: "100%",
																	}}
																	onMouseEnter={(e) =>
																		(e.currentTarget.style.background =
																			"var(--bg-muted)")
																	}
																	onMouseLeave={(e) =>
																		(e.currentTarget.style.background =
																			"transparent")
																	}
																>
																	<Edit3 size={13} color="#64748b" />
																	<span>Edit Task</span>
																</button>
															)}
															{activeRole === "admin" && (
																<button
																	type="button"
																	onClick={(e) => {
																		e.stopPropagation();
																		setOpenMenuTaskId(null);
																		onDeleteTask(task.id);
																	}}
																	style={{
																		background: "transparent",
																		border: "none",
																		padding: "6px 10px",
																		borderRadius: "5px",
																		textAlign: "left",
																		fontSize: "12px",
																		fontWeight: 600,
																		color: "#dc2626",
																		cursor: "pointer",
																		display: "flex",
																		alignItems: "center",
																		gap: "8px",
																		width: "100%",
																	}}
																	onMouseEnter={(e) =>
																		(e.currentTarget.style.background =
																			"#fef2f2")
																	}
																	onMouseLeave={(e) =>
																		(e.currentTarget.style.background =
																			"transparent")
																	}
																>
																	<Trash2 size={13} color="#dc2626" />
																	<span>Delete Task</span>
																</button>
															)}
														</div>
													</>
												)}
											</div>
										)}
									</div>
								</div>

								{/* Task Title & Description */}
								<div
									style={{
										minWidth: 0,
										overflowWrap: "anywhere",
										wordBreak: "break-word",
									}}
								>
									<Link
										href={
											activeRole === "admin"
												? `/admin/tasks/${task.id}`
												: `/member/tasks/${task.id}`
										}
										style={{
											fontSize: "13.5px",
											fontWeight: 700,
											color: "var(--text-primary)",
											lineHeight: 1.4,
											textDecoration: "none",
											display: "inline-block",
											transition: "color 0.15s ease",
											overflowWrap: "anywhere",
											wordBreak: "break-word",
										}}
										onMouseEnter={(e) =>
											(e.currentTarget.style.color = "#7c3aed")
										}
										onMouseLeave={(e) =>
											(e.currentTarget.style.color = "var(--text-primary)")
										}
										title={`View task details: ${task.title}`}
									>
										{task.title}
									</Link>
									{task.description && (
										<p
											style={{
												fontSize: "12px",
												color: "var(--text-muted)",
												marginTop: "4px",
												lineHeight: 1.4,
												overflowWrap: "anywhere",
												wordBreak: "break-word",
												display: "-webkit-box",
												WebkitLineClamp: 3,
												WebkitBoxOrient: "vertical",
												overflow: "hidden",
											}}
										>
											{task.description}
										</p>
									)}
								</div>

								{/* Tags */}
								{task.tags && task.tags.length > 0 && (
									<div
										style={{ display: "flex", flexWrap: "wrap", gap: "4px" }}
									>
										{task.tags.map((tag) => (
											<span
												key={tag}
												style={{
													fontSize: "10.5px",
													background: "var(--bg-muted)",
													color: "var(--text-label)",
													padding: "1px 6px",
													borderRadius: "4px",
												}}
											>
												#{tag}
											</span>
										))}
									</div>
								)}

								{/* Assignee & Due Date Footer */}
								<div
									style={{
										display: "flex",
										justifyContent: "space-between",
										alignItems: "center",
										marginTop: "4px",
										paddingTop: "8px",
										borderTop: "1px solid var(--border-subtle)",
										fontSize: "11.5px",
										color: "var(--text-muted)",
									}}
								>
									<div
										style={{
											display: "flex",
											alignItems: "center",
											gap: "6px",
										}}
									>
										<Avatar
											name={
												assignee?.name ||
												(isAssignedToMe
													? "You"
													: (task as any).assigneeName || "Unassigned")
											}
											size={22}
										/>
										<span
											style={{
												fontWeight: 600,
												color: isAssignedToMe
													? "#0d9488"
													: "var(--text-secondary)",
											}}
										>
											{assignee?.name ||
												(isAssignedToMe
													? "(You)"
													: (task as any).assigneeName || "Unassigned")}
										</span>
									</div>
									<span>
										Due{" "}
										{new Date(task.dueDate).toLocaleDateString([], {
											month: "short",
											day: "numeric",
										})}
									</span>
								</div>

								{/* Status Action Controls */}
								<div style={{ marginTop: "4px" }}>
									{canEditStatus ? (
										<div
											style={{
												display: "flex",
												alignItems: "center",
												gap: "6px",
											}}
										>
											<span
												style={{
													fontSize: "11px",
													color: "var(--text-muted)",
													fontWeight: 600,
													whiteSpace: "nowrap",
													flexShrink: 0,
												}}
											>
												Move:
											</span>
											<select
												id={`task-status-${task.id}`}
												value={task.status}
												onChange={(e) =>
													onStatusChange(
														task.id,
														e.target.value as Task["status"],
													)
												}
												className="tf-input"
												style={{
													padding: "4px 8px",
													fontSize: "11.5px",
													height: "28px",
													background:
														isAssignedToMe && activeRole === "member"
															? "var(--tint-teal-bg)"
															: "var(--bg-subtle)",
													borderColor:
														isAssignedToMe && activeRole === "member"
															? "var(--tint-teal-border)"
															: "var(--border-strong)",
													color:
														isAssignedToMe && activeRole === "member"
															? "var(--tint-teal-text)"
															: "var(--text-primary)",
													fontWeight: 600,
												}}
											>
												{statuses.map((s) => (
													<option key={s.id} value={s.id}>
														{s.label}
													</option>
												))}
											</select>
										</div>
									) : (
										<div
											style={{
												fontSize: "11px",
												color: "var(--text-faint)",
												fontStyle: "italic",
												display: "flex",
												alignItems: "center",
												gap: "4px",
											}}
										>
											<Lock size={12} />
											<span>
												View-only (Assigned to{" "}
												{assignee?.name ||
													(task as any).assigneeName ||
													(task as any).assignee_name ||
													"another member"}
												)
											</span>
										</div>
									)}
								</div>
							</div>
						);
					})
				)}
			</div>
			<style jsx>{`
				.project-header-info {
					flex: 1 1 auto;
					min-width: 0;
					max-width: calc(100% - 290px);
				}

				.project-header-actions {
					flex: 0 0 274px;
				}

				.project-description {
					width: 360px !important;
					max-width: 100%;
					box-sizing: border-box;
					display: -webkit-box;
					-webkit-box-orient: vertical;
					-webkit-line-clamp: 3;
					max-height: 62px;
					overflow: hidden;
				}

				@media (max-width: 900px) {
					.project-header-info {
						max-width: none;
						flex-basis: 100%;
					}

					.project-description {
						width: 100%;
					}

					.project-header-actions {
						width: 100%;
						flex: 0 0 auto;
						flex-wrap: wrap;
					}
				}
			`}</style>
		</div>
	);
}
