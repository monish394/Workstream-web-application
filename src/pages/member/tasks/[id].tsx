import {
	AlertTriangle,
	ArrowLeft,
	Calendar,
	Clock,
	FolderKanban,
	Info,
	Lock,
	MessageSquare,
	Send,
	Trash2,
} from "lucide-react";
import type { GetServerSideProps } from "next";
import Link from "next/link";
import { useRouter } from "next/router";
import { getServerSession } from "next-auth/next";
import { useSession } from "next-auth/react";
import { useState } from "react";
import ConfirmModal from "@/components/common/ConfirmModal";
import { Avatar, Badge, PageLoader } from "@/components/layouts/AppLayout";
import { useProjects } from "@/hooks/projects";
import { useStatuses } from "@/hooks/statuses";
import {
	useAddComment,
	useDeleteComment,
	useTask,
	useUpdateTaskStatus,
} from "@/hooks/tasks";
import { useUsers } from "@/hooks/users";
import { authOptions } from "@/lib/auth";
import { toast } from "@/lib/toast";
import type { TaskStatusConfig } from "@/types/status";
import { normalizeComment, type TaskStatus } from "@/types/task";

const getStatusBadgeStyle = (
	status?: string,
	statusesList?: TaskStatusConfig[],
) => {
	if (statusesList) {
		const found = statusesList.find((s) => s.id === status);
		if (found) {
			if (found.id === "completed") {
				return { bg: "#ecfdf5", border: "#a7f3d0", color: "#065f46" };
			}
			if (found.id === "in-progress") {
				return { bg: "#eff6ff", border: "#bfdbfe", color: "#1d4ed8" };
			}
			if (found.id === "todo") {
				return { bg: "#f8fafc", border: "#cbd5e1", color: "#475569" };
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
			return { bg: "#ecfdf5", border: "#a7f3d0", color: "#065f46" };
		case "in-progress":
			return { bg: "#eff6ff", border: "#bfdbfe", color: "#1d4ed8" };
		default:
			return { bg: "#f8fafc", border: "#cbd5e1", color: "#475569" };
	}
};

export default function MemberTaskDetailPage() {
	const router = useRouter();
	const taskId = router.query.id as string;
	const { data: session } = useSession();
	const [commentText, setCommentText] = useState("");
	const [pendingStatus, setPendingStatus] = useState<string | null>(null);

	const { data: task, isLoading: tLoading } = useTask(taskId);
	const { projects = [], isLoading: pLoading } = useProjects();
	const { statuses = [] } = useStatuses();
	const { users = [], isLoading: uLoading } = useUsers();

	const updateStatusMutation = useUpdateTaskStatus();
	const addCommentMutation = useAddComment();
	const deleteCommentMutation = useDeleteComment();
	const [deletingCommentId, setDeletingCommentId] = useState<string | null>(
		null,
	);

	if (tLoading || pLoading || uLoading) {
		return <PageLoader />;
	}

	if (!task) {
		return (
			<div
				className="glass-card"
				style={{ padding: "36px 20px", textAlign: "center" }}
			>
				<h2 style={{ fontSize: "17px", fontWeight: 700, color: "#0f172a" }}>
					Task Not Found
				</h2>
				<p style={{ color: "#64748b", margin: "6px 0 16px", fontSize: "13px" }}>
					The requested task could not be located.
				</p>
				<Link href="/member/tasks" className="btn-secondary">
					← Back to My Tasks
				</Link>
			</div>
		);
	}

	const currentUserId = session?.user?.id;
	const isAssignedToMe = task.assigneeId === currentUserId;
	const assignee = users.find((u) => u.id === task.assigneeId);
	const project = projects.find((p) => p.id === task.projectId);
	const statusStyle = getStatusBadgeStyle(task.status, statuses);
	const isCompleted = task.status === "completed";
	const isOverdue =
		task.dueDate &&
		!isCompleted &&
		new Date(task.dueDate).getTime() < Date.now();

	// Comments normalized and sorted latest first (newest at top)
	const rawComments = (task.comments || []).map((c, idx) =>
		normalizeComment(c, idx),
	);
	const latestComments = [...rawComments].sort(
		(a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
	);

	const handleConfirmStatusChange = () => {
		if (!pendingStatus) return;
		const nextLabel =
			statuses.find((s) => s.id === pendingStatus)?.label || pendingStatus;
		updateStatusMutation.mutate(
			{
				taskId: task.id,
				status: pendingStatus as TaskStatus,
				userId: currentUserId,
			},
			{
				onSuccess: () => {
					toast.success(`Status updated to "${nextLabel}"`);
					setPendingStatus(null);
				},
				onError: () => {
					toast.error("Failed to update status");
					setPendingStatus(null);
				},
			},
		);
	};

	const handleAddComment = (e?: React.FormEvent) => {
		if (e) e.preventDefault();
		if (!commentText.trim()) return;

		addCommentMutation.mutate(
			{
				taskId: task.id,
				text: commentText.trim(),
				role: "member",
				author: session?.user?.name || "Member",
				userId: session?.user?.id,
			},
			{
				onSuccess: () => {
					toast.success("Comment added");
					setCommentText("");
				},
				onError: () => {
					toast.error("Failed to add comment");
				},
			},
		);
	};

	const handleConfirmDeleteComment = () => {
		if (!task?.id || !deletingCommentId) return;
		deleteCommentMutation.mutate(
			{ taskId: task.id, commentId: deletingCommentId },
			{
				onSuccess: () => {
					toast.success("Comment deleted successfully");
					setDeletingCommentId(null);
				},
				onError: () => {
					toast.error("Failed to delete comment");
					setDeletingCommentId(null);
				},
			},
		);
	};

	return (
		<div
			style={{
				display: "flex",
				flexDirection: "column",
				gap: "16px",
				width: "100%",
				maxWidth: "100%",
			}}
		>
			{/* Top Bar: Navigation Breadcrumb + Status Selector */}
			<div
				style={{
					display: "flex",
					justifyContent: "space-between",
					alignItems: "center",
					flexWrap: "wrap",
					gap: "10px",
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
						href="/member/tasks"
						style={{
							display: "inline-flex",
							alignItems: "center",
							gap: "5px",
							fontSize: "13px",
							fontWeight: 600,
							color: "#0d9488",
							textDecoration: "none",
						}}
					>
						<ArrowLeft size={15} /> Back to My Tasks
					</Link>
					{project && (
						<>
							<span style={{ color: "#cbd5e1" }}>/</span>
							<Link
								href={`/projects/${project.id}`}
								style={{
									display: "inline-flex",
									alignItems: "center",
									gap: "4px",
									fontSize: "13px",
									color: "#64748b",
									textDecoration: "none",
									fontWeight: 500,
								}}
							>
								<FolderKanban size={13} />
								<span>{project.name}</span>
							</Link>
						</>
					)}
				</div>

				{/* Status Selector / Badge */}
				{isAssignedToMe ? (
					<div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
						<span
							style={{
								fontSize: "11.5px",
								fontWeight: 700,
								color: "#64748b",
								textTransform: "uppercase",
							}}
						>
							Status:
						</span>
						<select
							value={task.status}
							onChange={(e) => {
								const next = e.target.value;
								if (next !== task.status) setPendingStatus(next);
							}}
							disabled={updateStatusMutation.isPending}
							style={{
								padding: "5px 12px",
								borderRadius: "6px",
								fontSize: "12.5px",
								fontWeight: 600,
								backgroundColor: statusStyle.bg,
								borderColor: statusStyle.border,
								color: statusStyle.color,
								borderWidth: "1px",
								borderStyle: "solid",
								cursor: "pointer",
								outline: "none",
							}}
						>
							{statuses.map((s) => (
								<option
									key={s.id}
									value={s.id}
									style={{ background: "#fff", color: "#0f172a" }}
								>
									{s.label}
								</option>
							))}
						</select>
					</div>
				) : (
					<span
						style={{
							fontSize: "12px",
							fontWeight: 600,
							padding: "4px 10px",
							borderRadius: "6px",
							background: statusStyle.bg,
							color: statusStyle.color,
							border: `1px solid ${statusStyle.border}`,
							display: "inline-flex",
							alignItems: "center",
							gap: "5px",
						}}
					>
						<Lock size={12} />
						{statuses.find((s) => s.id === task.status)?.label || task.status}
					</span>
				)}
			</div>

			{/* Task Details Card (Full Width, Simple, Clean) */}
			<div
				className="glass-card"
				style={{
					padding: "20px 22px",
					borderRadius: "10px",
					border: "1px solid #e2e8f0",
					background: "#ffffff",
					display: "flex",
					flexDirection: "column",
					gap: "14px",
				}}
			>
				{/* Title + Priority Header */}
				<div
					style={{
						display: "flex",
						alignItems: "center",
						justifyContent: "space-between",
						gap: "12px",
						flexWrap: "wrap",
					}}
				>
					<h1
						style={{
							fontSize: "19px",
							fontWeight: 700,
							color: "#0f172a",
							margin: 0,
							lineHeight: 1.3,
							textDecoration: isCompleted ? "line-through" : "none",
						}}
					>
						{task.title}
					</h1>
					<Badge label={task.priority} color={task.priority} />
				</div>

				{/* Metadata Badges Bar */}
				<div
					style={{
						display: "flex",
						alignItems: "center",
						flexWrap: "wrap",
						gap: "14px",
						fontSize: "12.5px",
						color: "#64748b",
					}}
				>
					{project && (
						<Link
							href={`/projects/${project.id}`}
							style={{
								display: "inline-flex",
								alignItems: "center",
								gap: "5px",
								color: "#0d9488",
								textDecoration: "none",
								fontWeight: 600,
							}}
						>
							<FolderKanban size={13} />
							<span>{project.name}</span>
						</Link>
					)}

					{(() => {
						const assigneeDisplayName = isAssignedToMe
							? session?.user?.name ||
								task.assigneeName ||
								assignee?.name ||
								"You"
							: assignee?.name ||
								task.assigneeName ||
								(task.assigneeId ? "Assigned Member" : "Unassigned");
						return (
							<span
								style={{
									display: "inline-flex",
									alignItems: "center",
									gap: "6px",
								}}
							>
								<Avatar name={assigneeDisplayName} size={18} />
								<span>
									{isAssignedToMe
										? `${assigneeDisplayName} (Assigned to You)`
										: assigneeDisplayName}
								</span>
							</span>
						);
					})()}

					{task.startDate && (
						<span
							style={{
								display: "inline-flex",
								alignItems: "center",
								gap: "5px",
								color: "#64748b",
								fontWeight: 500,
							}}
						>
							<Calendar size={13} />
							<span>
								Start{" "}
								{new Date(task.startDate).toLocaleDateString([], {
									month: "short",
									day: "numeric",
									year: "numeric",
								})}
							</span>
						</span>
					)}

					<span
						style={{
							display: "inline-flex",
							alignItems: "center",
							gap: "5px",
							color: isOverdue ? "#b91c1c" : "#64748b",
							fontWeight: isOverdue ? 600 : 500,
						}}
					>
						<Calendar size={13} />
						<span>
							Due{" "}
							{task.dueDate
								? new Date(task.dueDate).toLocaleDateString([], {
										month: "short",
										day: "numeric",
										year: "numeric",
									})
								: "—"}
						</span>
					</span>

					<span
						style={{ display: "inline-flex", alignItems: "center", gap: "5px" }}
					>
						<Clock size={13} />
						<span>
							{task.createdAt
								? new Date(task.createdAt).toLocaleDateString([], {
										month: "short",
										day: "numeric",
									})
								: "—"}
						</span>
					</span>

					{task.tags && task.tags.length > 0 && (
						<div style={{ display: "flex", gap: "4px" }}>
							{task.tags.map((tag: string) => (
								<span
									key={tag}
									style={{
										fontSize: "11px",
										fontWeight: 600,
										color: "#475569",
										background: "#f1f5f9",
										padding: "1px 6px",
										borderRadius: "4px",
									}}
								>
									#{tag}
								</span>
							))}
						</div>
					)}
				</div>

				{/* Description */}
				{task.description && (
					<p
						style={{
							fontSize: "13.5px",
							color: "#334155",
							lineHeight: 1.55,
							margin: "4px 0 0",
							whiteSpace: "pre-wrap",
							overflowWrap: "anywhere",
							wordBreak: "break-word",
						}}
					>
						{task.description}
					</p>
				)}
			</div>

			{/* Comments Section (Full Width, Comment Input FIRST, Latest Comments Below) */}
			<div
				className="glass-card"
				style={{
					padding: "20px 22px",
					borderRadius: "10px",
					border: "1px solid #e2e8f0",
					background: "#ffffff",
					display: "flex",
					flexDirection: "column",
					gap: "16px",
				}}
			>
				{/* Section Header */}
				<div
					style={{
						display: "flex",
						alignItems: "center",
						justifyContent: "space-between",
					}}
				>
					<div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
						<MessageSquare size={16} color="#0d9488" />
						<span
							style={{ fontSize: "14px", fontWeight: 700, color: "#0f172a" }}
						>
							Comments & Discussion ({rawComments.length})
						</span>
					</div>
					<span style={{ fontSize: "11.5px", color: "#94a3b8" }}>
						Latest comments first
					</span>
				</div>

				{/* 1. Comment Input Composer FIRST */}
				<form
					onSubmit={handleAddComment}
					style={{
						display: "flex",
						alignItems: "flex-start",
						gap: "10px",
						padding: "12px",
						background: "#f8fafc",
						border: "1px solid #e2e8f0",
						borderRadius: "8px",
					}}
				>
					<Avatar name={session?.user?.name || "You"} size={28} />
					<div style={{ flex: 1 }}>
						<textarea
							rows={2}
							value={commentText}
							onChange={(e) => setCommentText(e.target.value)}
							onKeyDown={(e) => {
								if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
									e.preventDefault();
									handleAddComment();
								}
							}}
							placeholder="Write a comment or status update... (Press Ctrl + Enter to send)"
							style={{
								width: "100%",
								border: "1px solid #cbd5e1",
								borderRadius: "6px",
								padding: "8px 10px",
								fontSize: "13px",
								outline: "none",
								resize: "vertical",
								minHeight: "54px",
								boxSizing: "border-box",
								fontFamily: "inherit",
								background: "#ffffff",
							}}
						/>
						<div
							style={{
								display: "flex",
								justifyContent: "space-between",
								alignItems: "center",
								marginTop: "6px",
							}}
						>
							<span style={{ fontSize: "11px", color: "#94a3b8" }}>
								Ctrl + Enter to send
							</span>
							<button
								type="submit"
								disabled={addCommentMutation.isPending || !commentText.trim()}
								className="btn-teal"
								style={{
									display: "inline-flex",
									alignItems: "center",
									gap: "5px",
									padding: "6px 14px",
									fontSize: "12.5px",
									fontWeight: 600,
									borderRadius: "6px",
									opacity: !commentText.trim() ? 0.6 : 1,
									cursor: commentText.trim() ? "pointer" : "not-allowed",
								}}
							>
								<Send size={13} />
								<span>
									{addCommentMutation.isPending ? "Sending..." : "Comment"}
								</span>
							</button>
						</div>
					</div>
				</form>

				{/* 2. Latest Comments Listed BELOW */}
				<div style={{ display: "flex", flexDirection: "column" }}>
					{latestComments.length === 0 ? (
						<div
							style={{
								padding: "24px 12px",
								textAlign: "center",
								color: "#64748b",
								fontSize: "13px",
							}}
						>
							No comments on this task yet.
						</div>
					) : (
						latestComments.map((c, idx) => {
							const isCurrentUser = Boolean(
								session?.user?.name &&
									c.author &&
									(c.author.toLowerCase() === session.user.name.toLowerCase() ||
										c.author
											.toLowerCase()
											.startsWith(session.user.name.toLowerCase()) ||
										session.user.name
											.toLowerCase()
											.startsWith(c.author.toLowerCase())),
							);

							const isMyComment =
								(Boolean(c.userId) && c.userId === session?.user?.id) ||
								isCurrentUser ||
								(isAssignedToMe &&
									c.role === "member" &&
									(c.author === "User" ||
										c.author === "Team Member" ||
										c.author === "Team member" ||
										!c.author));

							const displayName = isMyComment
								? "You"
								: c.author.replace(/\s*\(Admin\)\s*/i, "").trim() ||
									(c.role === "admin" ? "Admin" : assignee?.name || "Member");

							const isAdminAuthor = !isMyComment && c.role === "admin";
							const isLast = idx === latestComments.length - 1;

							return (
								<div
									key={c.id || `${task.id}-c-${idx}`}
									style={{
										display: "flex",
										alignItems: "flex-start",
										gap: "10px",
										padding: "12px 0",
										borderBottom: isLast ? "none" : "1px solid #f1f5f9",
									}}
								>
									<Avatar
										name={
											isMyComment ? session?.user?.name || "You" : displayName
										}
										size={30}
									/>
									<div style={{ flex: 1, minWidth: 0 }}>
										<div
											style={{
												display: "flex",
												justifyContent: "space-between",
												alignItems: "center",
												flexWrap: "wrap",
												gap: "6px",
												marginBottom: "3px",
											}}
										>
											<div
												style={{
													display: "flex",
													alignItems: "center",
													gap: "6px",
												}}
											>
												<span
													style={{
														fontSize: "13px",
														fontWeight: 700,
														color: "#0f172a",
													}}
												>
													{displayName}
												</span>
												{isAdminAuthor ? (
													<span
														style={{
															fontSize: "9.5px",
															fontWeight: 700,
															padding: "1px 5px",
															borderRadius: "4px",
															background: "#f5f3ff",
															color: "#7c3aed",
															textTransform: "uppercase",
														}}
													>
														Admin
													</span>
												) : isMyComment ? (
													<span
														style={{
															fontSize: "9.5px",
															fontWeight: 700,
															padding: "1px 5px",
															borderRadius: "4px",
															background: "#f0fdfa",
															color: "#0d9488",
															textTransform: "uppercase",
														}}
													>
														You
													</span>
												) : null}
											</div>

											<div
												style={{
													display: "inline-flex",
													alignItems: "center",
													gap: "8px",
												}}
											>
												<span
													style={{
														fontSize: "11px",
														color: "#94a3b8",
														display: "inline-flex",
														alignItems: "center",
														gap: "3px",
													}}
												>
													<Clock size={11} />
													<span>
														{new Date(c.createdAt).toLocaleDateString([], {
															month: "short",
															day: "numeric",
														})}
														,{" "}
														{new Date(c.createdAt).toLocaleTimeString([], {
															hour: "numeric",
															minute: "2-digit",
														})}
													</span>
												</span>

												{(session?.user?.role === "admin" || isMyComment) && (
													<button
														type="button"
														onClick={() =>
															setDeletingCommentId(
																c.id || `${task.id}-c-${idx}`,
															)
														}
														style={{
															background: "#fef2f2",
															border: "1px solid #fecaca",
															color: "#dc2626",
															cursor: "pointer",
															fontSize: "11px",
															fontWeight: 600,
															padding: "2px 6px",
															borderRadius: "4px",
															display: "inline-flex",
															alignItems: "center",
															gap: "3px",
															transition: "all 0.15s ease",
														}}
														title="Delete comment"
													>
														<Trash2 size={11} style={{ color: "#dc2626" }} />
														<span>Delete</span>
													</button>
												)}
											</div>
										</div>

										<div
											style={{
												fontSize: "13px",
												color: "#334155",
												lineHeight: 1.5,
												whiteSpace: "pre-wrap",
											}}
										>
											{c.text}
										</div>
									</div>
								</div>
							);
						})
					)}
				</div>
			</div>

			{/* Status Change Confirmation Modal */}
			{pendingStatus &&
				(() => {
					const prevStatus = task.status;
					const nextStatus = pendingStatus;
					const prevLabel =
						statuses.find((s) => s.id === prevStatus)?.label || prevStatus;
					const nextLabel =
						statuses.find((s) => s.id === nextStatus)?.label || nextStatus;
					const prevStyle = getStatusBadgeStyle(prevStatus, statuses);
					const nextStyle = getStatusBadgeStyle(nextStatus, statuses);

					return (
						<ConfirmModal
							isOpen={Boolean(pendingStatus)}
							title={`Update Status to ${nextLabel}`}
							subtitle="Transition deliverable stage and update timeline"
							variant="primary"
							confirmText={`Update to ${nextLabel}`}
							cancelText="Cancel"
							isLoading={updateStatusMutation.isPending}
							onConfirm={handleConfirmStatusChange}
							onClose={() => setPendingStatus(null)}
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
											background: "#f8fafc",
											border: "1px solid #e2e8f0",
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
												color: "#0f172a",
											}}
										>
											{task.title}
										</div>
										{project && (
											<div
												style={{
													fontSize: "12px",
													color: "#64748b",
												}}
											>
												Project: <strong>{project.name}</strong>
											</div>
										)}
									</div>

									{/* Transition Flow */}
									<div
										style={{
											display: "flex",
											alignItems: "center",
											justifyContent: "space-between",
											padding: "10px 14px",
											background: "#f1f5f9",
											borderRadius: "10px",
											border: "1px solid #e2e8f0",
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
												color: "#94a3b8",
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

									<div
										style={{
											display: "flex",
											alignItems: "flex-start",
											gap: "10px",
											padding: "12px 14px",
											background: "#eff6ff",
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
											This change will update project progress meters and notify
											assigned collaborators.
										</div>
									</div>
								</div>
							}
						/>
					);
				})()}

			{/* Delete Comment Confirmation Modal */}
			{deletingCommentId && (
				<ConfirmModal
					isOpen={Boolean(deletingCommentId)}
					title="Delete Comment"
					subtitle="This action cannot be undone"
					variant="danger"
					confirmText="Delete Comment"
					cancelText="Cancel"
					isLoading={deleteCommentMutation.isPending}
					onConfirm={handleConfirmDeleteComment}
					onClose={() => setDeletingCommentId(null)}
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
									alignItems: "flex-start",
									gap: "10px",
									padding: "12px 14px",
									background: "#fef2f2",
									border: "1px solid #fecaca",
									borderRadius: "10px",
									color: "#991b1b",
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
									Are you sure you want to delete this comment? It will be
									permanently removed from the discussion thread.
								</div>
							</div>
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

		if (!session?.user) {
			return {
				redirect: {
					destination: "/auth/login",
					permanent: false,
				},
			};
		}

		if (session.user.role !== "member") {
			return {
				redirect: {
					destination: "/admin/dashboard",
					permanent: false,
				},
			};
		}

		return { props: {} };
	} catch (err) {
		console.error("Member task detail getServerSideProps error:", err);
		return {
			redirect: {
				destination: "/auth/login",
				permanent: false,
			},
		};
	}
};
