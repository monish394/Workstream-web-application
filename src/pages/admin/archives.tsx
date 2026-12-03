import { Archive, FolderKanban, RotateCcw, Trash2 } from "lucide-react";
import type { GetServerSideProps } from "next";
import { getServerSession } from "next-auth/next";
import { useSession } from "next-auth/react";
import { useState } from "react";
import ConfirmModal from "@/components/common/ConfirmModal";
import { Avatar, Badge, PageLoader } from "@/components/layouts/AppLayout";
import {
	useDeleteProject,
	useProjects,
	useUpdateProject,
} from "@/hooks/projects";
import { useDeleteTask, useTasks, useUpdateTask } from "@/hooks/tasks";
import { useUsers } from "@/hooks/users";
import { authOptions } from "@/lib/auth";
import { toast } from "@/lib/toast";

export default function AdminArchives() {
	useSession();
	const [tab, setTab] = useState<"projects" | "tasks">("projects");
	const [restoreItem, setRestoreItem] = useState<{
		id: string;
		name: string;
		description?: string;
		type: "project" | "task";
	} | null>(null);
	const [permanentDeleteItem, setPermanentDeleteItem] = useState<{
		id: string;
		name: string;
		type: "project" | "task";
	} | null>(null);
	const { projects = [], isLoading: projectsLoading } = useProjects(true);
	const { tasks = [], isLoading: tasksLoading } = useTasks(true);
	const updateProject = useUpdateProject();
	const updateTask = useUpdateTask();
	const deleteProject = useDeleteProject();
	const deleteTask = useDeleteTask();
	const { users = [], isLoading: usersLoading } = useUsers();

	if (projectsLoading || tasksLoading || usersLoading) return <PageLoader />;

	const archivedProjects = projects.filter((project) => project.isDeleted);
	const archivedTasks = tasks.filter((task) => task.isDeleted);

	const restoreProject = (id: string, name: string) => {
		updateProject.mutate(
			{ id, isDeleted: false },
			{
				onSuccess: () => {
					toast.success(`Project "${name}" restored`);
					setRestoreItem(null);
				},
			},
		);
	};

	const restoreTask = (id: string, title: string) => {
		updateTask.mutate(
			{ id, isDeleted: false, status: "todo" },
			{
				onSuccess: () => {
					toast.success(`Task "${title}" restored`);
					setRestoreItem(null);
				},
			},
		);
	};

	const permanentlyDeleteArchivedItem = () => {
		if (!permanentDeleteItem) return;
		const { id, name, type } = permanentDeleteItem;
		const callbacks = {
			onSuccess: () => {
				toast.success(
					`${type === "project" ? "Project" : "Task"} "${name}" permanently deleted`,
				);
				setPermanentDeleteItem(null);
			},
			onError: (error: Error) => {
				toast.error(
					error.message || "Permanent deletion failed.",
					"Deletion Failed",
				);
			},
		};
		if (type === "project") {
			deleteProject.mutate({ id, permanent: true }, callbacks);
		} else {
			deleteTask.mutate({ taskId: id, permanent: true }, callbacks);
		}
	};

	const items =
		tab === "projects"
			? archivedProjects.map((project) => ({
					id: project.id,
					name: project.name,
					description: project.description,
					type: "project" as const,
					members: (project.members?.length
						? project.members
						: project.memberIds.map((id) => ({
								id,
								name:
									users.find((user) => user.id === id)?.name ||
									"Unknown member",
							}))
					).map(
						(member) => users.find((user) => user.id === member.id) || member,
					),
					projectName: "",
				}))
			: archivedTasks.map((task) => {
					const project = projects.find(
						(candidate) => candidate.id === task.projectId,
					);
					const assignee = users.find((user) => user.id === task.assigneeId);
					return {
						id: task.id,
						name: task.title,
						description: task.description,
						type: "task" as const,
						members: assignee ? [assignee] : [],
						projectName: project?.name || task.projectId || "Unknown project",
					};
				});

	return (
		<div style={{ display: "flex", flexDirection: "column", gap: "20px" }}>
			<div>
				<h1 style={{ fontSize: "22px", fontWeight: 800 }}>Archives</h1>
				<p style={{ color: "var(--text-muted)", marginTop: "4px" }}>
					Manage archived projects and tasks.
				</p>
			</div>

			<div style={{ display: "flex", gap: "8px" }}>
				<button
					type="button"
					className={tab === "projects" ? "btn-primary" : "btn-secondary"}
					onClick={() => setTab("projects")}
				>
					Projects ({archivedProjects.length})
				</button>
				<button
					type="button"
					className={tab === "tasks" ? "btn-primary" : "btn-secondary"}
					onClick={() => setTab("tasks")}
				>
					Tasks ({archivedTasks.length})
				</button>
			</div>

			<div>
				{items.length === 0 ? (
					<div
						style={{
							padding: "56px 20px",
							textAlign: "center",
							color: "var(--text-muted)",
							background: "var(--bg-subtle)",
							border: "1px dashed var(--border-strong)",
							borderRadius: "14px",
						}}
					>
						<div
							style={{
								width: "52px",
								height: "52px",
								margin: "0 auto 14px",
								borderRadius: "14px",
								background: "var(--tint-purple-bg)",
								color: "var(--tint-purple-text)",
								display: "grid",
								placeItems: "center",
							}}
						>
							<Archive size={25} />
						</div>
						<h3
							style={{
								margin: 0,
								color: "var(--text-secondary)",
								fontSize: "16px",
							}}
						>
							No archived {tab}
						</h3>
						<p
							style={{
								margin: "7px auto 0",
								maxWidth: "380px",
								fontSize: "13px",
								lineHeight: 1.6,
							}}
						>
							Archived items will appear here for review and management.
						</p>
					</div>
				) : tab === "projects" ? (
					<div
						style={{
							overflowX: "auto",
							border: "1px solid var(--border-color)",
							borderRadius: "14px",
							background: "var(--bg-surface)",
						}}
					>
						<table
							style={{
								width: "100%",
								borderCollapse: "collapse",
								minWidth: "760px",
							}}
						>
							<thead>
								<tr style={{ background: "var(--bg-subtle)" }}>
									{["Project", "Description", "Members", "Tasks", "Action"].map(
										(heading) => (
											<th
												key={heading}
												style={{
													padding: "12px 16px",
													textAlign: "left",
													color: "var(--text-muted)",
													fontSize: "11px",
													textTransform: "uppercase",
													letterSpacing: "0.05em",
												}}
											>
												{heading}
											</th>
										),
									)}
								</tr>
							</thead>
							<tbody>
								{archivedProjects.map((project) => {
									const memberIds = project.memberIds?.length
										? project.memberIds
										: project.members?.map((member) => member.id) || [];
									const projectTasks = tasks.filter(
										(task) => task.projectId === project.id,
									);
									return (
										<tr
											key={project.id}
											style={{ borderTop: "1px solid var(--border-subtle)" }}
										>
											<td style={{ padding: "14px 16px" }}>
												<div
													style={{
														display: "flex",
														alignItems: "center",
														gap: "8px",
													}}
												>
													<FolderKanban size={17} color="#7c3aed" />
													<strong
														style={{
															color: "var(--text-primary)",
															fontSize: "13px",
														}}
													>
														{project.name}
													</strong>
												</div>
											</td>
											<td
												style={{
													padding: "14px 16px",
													color: "var(--text-muted)",
													fontSize: "12px",
													maxWidth: "280px",
												}}
											>
												<div
													style={{
														overflow: "hidden",
														textOverflow: "ellipsis",
														whiteSpace: "nowrap",
													}}
												>
													{project.description || "No description"}
												</div>
											</td>
											<td style={{ padding: "14px 16px" }}>
												<div style={{ display: "flex", alignItems: "center" }}>
													{memberIds.slice(0, 4).map((memberId, index) => {
														const member =
															users.find((user) => user.id === memberId) ||
															project.members?.find(
																(projectMember) =>
																	projectMember.id === memberId,
															);
														return (
															<span
																key={memberId}
																title={member?.name || "Member"}
																style={{
																	marginLeft: index ? "-8px" : 0,
																	boxShadow: "0 0 0 2px var(--bg-surface)",
																	borderRadius: "999px",
																}}
															>
																<Avatar
																	name={member?.name || "Member"}
																	size={26}
																/>
															</span>
														);
													})}
													{memberIds.length > 4 && (
														<span
															style={{
																marginLeft: "-8px",
																width: "26px",
																height: "26px",
																borderRadius: "999px",
																background: "var(--bg-muted)",
																boxShadow: "0 0 0 2px #fff",
																display: "grid",
																placeItems: "center",
																fontSize: "10px",
																color: "var(--text-muted)",
															}}
														>
															+{memberIds.length - 4}
														</span>
													)}
												</div>
											</td>
											<td
												style={{
													padding: "14px 16px",
													color: "var(--text-label)",
													fontSize: "12.5px",
												}}
											>
												{projectTasks.length}
											</td>
											<td
												style={{ padding: "14px 16px", whiteSpace: "nowrap" }}
											>
												<div
													style={{
														display: "inline-flex",
														alignItems: "center",
														gap: 8,
													}}
												>
													<button
														type="button"
														className="btn-secondary"
														disabled={
															updateProject.isPending ||
															updateTask.isPending ||
															deleteProject.isPending ||
															deleteTask.isPending
														}
														onClick={() =>
															setRestoreItem({
																id: project.id,
																name: project.name,
																description: project.description,
																type: "project",
															})
														}
														style={{
															display: "inline-flex",
															alignItems: "center",
															justifyContent: "center",
															width: 34,
															height: 34,
															padding: 0,
														}}
														title="Restore project"
														aria-label="Restore project"
													>
														<RotateCcw size={14} />
													</button>
													<button
														type="button"
														className="btn-secondary"
														disabled={
															deleteProject.isPending || deleteTask.isPending
														}
														onClick={() =>
															setPermanentDeleteItem({
																id: project.id,
																name: project.name,
																type: "project",
															})
														}
														style={{
															display: "inline-flex",
															alignItems: "center",
															justifyContent: "center",
															width: 34,
															height: 34,
															padding: 0,
															color: "#b91c1c",
															borderColor: "#fecaca",
														}}
														title="Permanently delete project"
														aria-label="Permanently delete project"
													>
														<Trash2 size={14} />
													</button>
												</div>
											</td>
										</tr>
									);
								})}
							</tbody>
						</table>
					</div>
				) : (
					<div
						style={{
							overflowX: "auto",
							border: "1px solid var(--border-color)",
							borderRadius: "14px",
							background: "var(--bg-surface)",
						}}
					>
						<table
							style={{
								width: "100%",
								borderCollapse: "collapse",
								minWidth: "720px",
							}}
						>
							<thead>
								<tr style={{ background: "var(--bg-subtle)" }}>
									{["Task", "Project", "Assignee", "Priority", "Action"].map(
										(heading) => (
											<th
												key={heading}
												style={{
													padding: "12px 16px",
													textAlign: "left",
													color: "var(--text-muted)",
													fontSize: "11px",
													textTransform: "uppercase",
													letterSpacing: "0.05em",
												}}
											>
												{heading}
											</th>
										),
									)}
								</tr>
							</thead>
							<tbody>
								{archivedTasks.map((task) => {
									const project = projects.find(
										(candidate) => candidate.id === task.projectId,
									);
									const assignee = users.find(
										(user) => user.id === task.assigneeId,
									);
									return (
										<tr
											key={task.id}
											style={{ borderTop: "1px solid var(--border-subtle)" }}
										>
											<td style={{ padding: "14px 16px" }}>
												<strong
													style={{
														color: "var(--text-primary)",
														fontSize: "13px",
													}}
												>
													{task.title}
												</strong>
												{task.description && (
													<div
														style={{
															color: "var(--text-muted)",
															fontSize: "12px",
															maxWidth: "260px",
															marginTop: "3px",
															overflow: "hidden",
															textOverflow: "ellipsis",
															whiteSpace: "nowrap",
														}}
													>
														{task.description}
													</div>
												)}
											</td>
											<td
												style={{
													padding: "14px 16px",
													color: "var(--text-label)",
													fontSize: "12.5px",
												}}
											>
												{project?.name || "Unknown project"}
											</td>
											<td style={{ padding: "14px 16px" }}>
												{assignee ? (
													<div
														style={{
															display: "flex",
															alignItems: "center",
															gap: "8px",
														}}
													>
														<Avatar name={assignee.name} size={26} />
														<span style={{ fontSize: "12.5px" }}>
															{assignee.name}
														</span>
													</div>
												) : (
													<span style={{ color: "var(--text-faint)" }}>
														Unassigned
													</span>
												)}
											</td>
											<td style={{ padding: "14px 16px" }}>
												<Badge
													label={task.priority}
													color={
														task.priority === "high"
															? "red"
															: task.priority === "medium"
																? "warning"
																: "blue"
													}
												/>
											</td>
											<td
												style={{ padding: "14px 16px", whiteSpace: "nowrap" }}
											>
												<div
													style={{
														display: "inline-flex",
														alignItems: "center",
														gap: 8,
													}}
												>
													<button
														type="button"
														className="btn-secondary"
														disabled={
															updateProject.isPending ||
															updateTask.isPending ||
															deleteProject.isPending ||
															deleteTask.isPending
														}
														onClick={() =>
															setRestoreItem({
																id: task.id,
																name: task.title,
																description: task.description,
																type: "task",
															})
														}
														style={{
															display: "inline-flex",
															alignItems: "center",
															justifyContent: "center",
															width: 34,
															height: 34,
															padding: 0,
														}}
														title="Restore task"
														aria-label="Restore task"
													>
														<RotateCcw size={14} />
													</button>
													<button
														type="button"
														className="btn-secondary"
														disabled={
															deleteProject.isPending || deleteTask.isPending
														}
														onClick={() =>
															setPermanentDeleteItem({
																id: task.id,
																name: task.title,
																type: "task",
															})
														}
														style={{
															display: "inline-flex",
															alignItems: "center",
															justifyContent: "center",
															width: 34,
															height: 34,
															padding: 0,
															color: "#b91c1c",
															borderColor: "#fecaca",
														}}
														title="Permanently delete task"
														aria-label="Permanently delete task"
													>
														<Trash2 size={14} />
													</button>
												</div>
											</td>
										</tr>
									);
								})}
							</tbody>
						</table>
					</div>
				)}
			</div>

			{restoreItem && (
				<ConfirmModal
					isOpen
					title={`Restore ${restoreItem.type === "project" ? "Project" : "Task"}`}
					subtitle="Return this item to its active workspace"
					variant="success"
					confirmText={`Restore ${restoreItem.type === "project" ? "Project" : "Task"}`}
					cancelText="Keep Archived"
					isLoading={updateProject.isPending || updateTask.isPending}
					onClose={() => setRestoreItem(null)}
					onConfirm={() =>
						restoreItem.type === "project"
							? restoreProject(restoreItem.id, restoreItem.name)
							: restoreTask(restoreItem.id, restoreItem.name)
					}
					message={
						<div
							style={{
								display: "flex",
								flexDirection: "column",
								gap: "12px",
								overflowWrap: "anywhere",
							}}
						>
							<div
								style={{
									padding: "14px 16px",
									background: "var(--bg-subtle)",
									border: "1px solid var(--border-color)",
									borderRadius: "10px",
								}}
							>
								<strong
									style={{ display: "block", color: "var(--text-primary)" }}
								>
									{restoreItem.name}
								</strong>
								{restoreItem.description && (
									<p
										style={{
											margin: "5px 0 0",
											color: "var(--text-muted)",
											fontSize: "12.5px",
										}}
									>
										{restoreItem.description}
									</p>
								)}
							</div>
							<p style={{ margin: 0 }}>
								{restoreItem.type === "project"
									? "This project will return to active project lists."
									: "This task will return to the To Do column on its project board."}
							</p>
						</div>
					}
				/>
			)}
			{permanentDeleteItem && (
				<ConfirmModal
					isOpen
					title={`Permanently Delete ${permanentDeleteItem.type === "project" ? "Project" : "Task"}?`}
					subtitle="This action cannot be undone"
					variant="danger"
					confirmText="Delete Permanently"
					cancelText="Cancel"
					isLoading={deleteProject.isPending || deleteTask.isPending}
					onClose={() => setPermanentDeleteItem(null)}
					onConfirm={permanentlyDeleteArchivedItem}
					message={
						<div style={{ display: "grid", gap: 10 }}>
							<p style={{ margin: 0 }}>
								<strong>{permanentDeleteItem.name}</strong> and its associated
								history will be permanently removed.
							</p>
							{permanentDeleteItem.type === "project" && (
								<p style={{ margin: 0 }}>
									This also permanently removes all tasks, comments, and
									project-specific workflow statuses in this project.
								</p>
							)}
						</div>
					}
				/>
			)}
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
		if (!session?.user)
			return { redirect: { destination: "/auth/login", permanent: false } };
		if (session.user.role !== "admin")
			return {
				redirect: { destination: "/member/dashboard", permanent: false },
			};
		return { props: {} };
	} catch {
		return { redirect: { destination: "/auth/login", permanent: false } };
	}
};
