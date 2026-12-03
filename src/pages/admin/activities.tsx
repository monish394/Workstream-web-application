import {
	ArrowUpRight,
	CheckSquare,
	Clock,
	FolderKanban,
	Sparkles,
} from "lucide-react";
import type { GetServerSideProps } from "next";
import Link from "next/link";
import { getServerSession } from "next-auth/next";
import { useEffect, useRef, useState } from "react";
import { Avatar, Badge, PageLoader } from "@/components/layouts/AppLayout";
import { useActivities, useMarkActivitiesRead } from "@/hooks/activity";
import { useProjects } from "@/hooks/projects";
import { useTasks } from "@/hooks/tasks";
import { useUsers } from "@/hooks/users";
import { authOptions } from "@/lib/auth";

export default function AdminActivities() {
	const [typeFilter, setTypeFilter] = useState<string>("all");
	const [userFilter, setUserFilter] = useState<string>("all");

	const { activities = [], isLoading: aLoading } = useActivities({
		allWorkspace: true,
	});
	const { users = [], isLoading: uLoading } = useUsers();
	const { projects = [], isLoading: pLoading } = useProjects();
	const { tasks = [], isLoading: tasksLoading } = useTasks();
	const markAllReadMutation = useMarkActivitiesRead();
	const hasAutoMarkedRef = useRef(false);

	const unreadCount = activities.filter((a) => !a.isRead).length;

	// Automatically mark activities as read on visit (one-shot per mount)
	useEffect(() => {
		if (!hasAutoMarkedRef.current && unreadCount > 0) {
			hasAutoMarkedRef.current = true;
			markAllReadMutation.mutate({ markAllRead: true });
		}
	}, [unreadCount, markAllReadMutation]);

	if (aLoading || uLoading || pLoading || tasksLoading) {
		return <PageLoader />;
	}

	const filteredActivities = activities.filter((act) => {
		const matchesType = typeFilter === "all" || act.type === typeFilter;
		const matchesUser =
			userFilter === "all" ||
			act.userId === userFilter ||
			(act.actorName &&
				users.find((u) => u.id === userFilter)?.name?.toLowerCase() ===
					act.actorName.toLowerCase());
		return matchesType && matchesUser;
	});

	return (
		<div style={{ display: "flex", flexDirection: "column", gap: "20px" }}>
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
							Workspace Audit Trail
						</h1>
					</div>
					<p
						style={{
							color: "var(--text-muted)",
							fontSize: "13.5px",
							marginTop: "4px",
						}}
					>
						Comprehensive timeline of every action, status modification, and
						milestone update across the organization.
					</p>
				</div>
			</div>

			<style>{`
				@media (max-width: 640px) {
					.activity-card-row {
						flex-direction: column !important;
						align-items: flex-start !important;
						gap: 12px !important;
						padding: 12px 14px !important;
					}
					.activity-card-badge {
						margin-left: 52px !important;
						align-self: flex-start !important;
					}
					.activity-filter-toolbar {
						flex-direction: column !important;
						align-items: flex-start !important;
						gap: 10px !important;
					}
					.activity-filter-count {
						margin-left: 0 !important;
					}
				}
			`}</style>

			{/* Unified Single Cohesive Card (Integrated Toolbar + Activity Stream) */}
			<div
				className="glass-card"
				style={{
					padding: 0,
					overflow: "hidden",
					borderRadius: "14px",
					border: "1px solid var(--border-color)",
					background: "var(--bg-surface)",
					boxShadow: "0 1px 3px rgba(0, 0, 0, 0.04)",
				}}
			>
				{/* Integrated Filters Toolbar */}
				<div
					className="activity-filter-toolbar"
					style={{
						display: "flex",
						alignItems: "center",
						flexWrap: "wrap",
						gap: "14px",
						padding: "14px 20px",
						background: "var(--bg-subtle)",
						borderBottom: "1px solid var(--border-color)",
					}}
				>
					<div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
						<span
							style={{
								fontSize: "11.5px",
								fontWeight: 700,
								color: "var(--text-muted)",
								textTransform: "uppercase",
								letterSpacing: "0.05em",
							}}
						>
							Type:
						</span>
						<select
							value={typeFilter}
							onChange={(e) => setTypeFilter(e.target.value)}
							className="tf-input"
							style={{ width: "auto", padding: "6px 12px", fontSize: "12.5px" }}
						>
							<option value="all">All Events</option>
							<option value="status_changed">Status Changed</option>
							<option value="task_assigned">Task Assigned</option>
							<option value="comment_added">Comment Added</option>
						</select>
					</div>

					<div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
						<span
							style={{
								fontSize: "11.5px",
								fontWeight: 700,
								color: "var(--text-muted)",
								textTransform: "uppercase",
								letterSpacing: "0.05em",
							}}
						>
							Actor:
						</span>
						<select
							value={userFilter}
							onChange={(e) => setUserFilter(e.target.value)}
							className="tf-input"
							style={{ width: "auto", padding: "6px 12px", fontSize: "12.5px" }}
						>
							<option value="all">All Team Members</option>
							{users
								.filter((u) => u.status === "active")
								.map((u) => (
									<option key={u.id} value={u.id}>
										{u.name} ({u.role})
									</option>
								))}
						</select>
					</div>

					<div
						className="activity-filter-count"
						style={{
							marginLeft: "auto",
							fontSize: "12.5px",
							color: "var(--text-muted)",
							fontWeight: 500,
						}}
					>
						Showing {filteredActivities.length} events
					</div>
				</div>

				{/* Timeline Stream Body */}
				<div style={{ padding: "18px 20px" }}>
					{filteredActivities.length === 0 ? (
						<div
							style={{
								padding: "48px 20px",
								textAlign: "center",
								color: "var(--text-muted)",
								background: "var(--bg-subtle)",
								borderRadius: "10px",
								border: "1px dashed #cbd5e1",
							}}
						>
							<Sparkles
								size={24}
								style={{ color: "var(--text-faint)", marginBottom: "8px" }}
							/>
							<div
								style={{
									fontWeight: 600,
									color: "var(--text-secondary)",
									fontSize: "14px",
								}}
							>
								No activity records matching your current filter
							</div>
							<div style={{ fontSize: "12.5px", marginTop: "4px" }}>
								Try changing or clearing your filters to see more events.
							</div>
						</div>
					) : (
						<div
							style={{ display: "flex", flexDirection: "column", gap: "12px" }}
						>
							{filteredActivities.map((act) => {
								const u = users.find((user) => user.id === act.userId);
								const taskTitleMatch = act.message.match(/["“']([^"”']+)["”']/);
								const linkedTask =
									tasks.find((task) => task.id === act.taskId) ||
									(taskTitleMatch &&
										tasks.find((task) => task.title === taskTitleMatch[1]));
								const projectId = act.projectId || linkedTask?.projectId;
								const p = projects.find((proj) => proj.id === projectId);
								const isAdminActor = u?.role === "admin";

								return (
									<div
										key={act.id}
										className="activity-card-row"
										style={{
											display: "flex",
											alignItems: "center",
											justifyContent: "space-between",
											gap: "16px",
											padding: "14px 18px",
											background: "var(--bg-surface)",
											borderRadius: "10px",
											border: "1px solid var(--border-color)",
											boxShadow: "0 1px 2px rgba(0,0,0,0.02)",
											transition: "all 0.15s ease",
										}}
									>
										{/* Left: Avatar & Details */}
										<div
											style={{
												display: "flex",
												alignItems: "flex-start",
												gap: "14px",
												flex: 1,
												minWidth: 0,
											}}
										>
											<Avatar
												name={act.actorName || u?.name || "System"}
												size={38}
											/>

											<div style={{ flex: 1, minWidth: 0 }}>
												<div
													style={{
														fontSize: "13.5px",
														color: "var(--text-primary)",
														lineHeight: 1.45,
													}}
												>
													<strong
														style={{
															color: isAdminActor
																? "var(--tint-purple-text)"
																: "var(--tint-teal-text)",
															fontWeight: 700,
														}}
													>
														{act.actorName || u?.name || "System"}
													</strong>
													{isAdminActor && (
														<span
															style={{
																fontSize: "10px",
																fontWeight: 700,
																background: "var(--tint-purple-bg)",
																color: "var(--tint-purple-text)",
																border: "1px solid var(--tint-purple-border)",
																padding: "1px 6px",
																borderRadius: "4px",
																marginLeft: "6px",
																marginRight: "6px",
																textTransform: "uppercase",
															}}
														>
															Admin
														</span>
													)}
													<span
														style={{
															color: "var(--text-secondary)",
															marginLeft: isAdminActor ? "0" : "6px",
														}}
													>
														{act.message}
													</span>
												</div>

												{/* Quick Navigation Below Notification */}
												<div
													style={{
														display: "flex",
														alignItems: "center",
														flexWrap: "wrap",
														gap: "8px",
														marginTop: "6px",
													}}
												>
													<span
														style={{
															fontSize: "11.5px",
															color: "var(--text-muted)",
															display: "inline-flex",
															alignItems: "center",
															gap: "4px",
														}}
													>
														<Clock size={12} />
														<span>
															{new Date(act.createdAt).toLocaleString()}
														</span>
													</span>

													{/* Quick Project Navigation */}
													{projectId && (
														<Link
															href={`/projects/${projectId}`}
															style={{
																display: "inline-flex",
																alignItems: "center",
																gap: "4px",
																fontSize: "11.5px",
																fontWeight: 600,
																color: "var(--tint-purple-text)",
																background: "var(--tint-purple-bg)",
																border: "1px solid var(--tint-purple-border)",
																padding: "2px 8px",
																borderRadius: "6px",
																textDecoration: "none",
																transition: "all 0.15s ease",
															}}
															title={`Jump directly to project: ${p?.name || projectId}`}
														>
															<FolderKanban size={12} />
															<span>Project: {p?.name || "View Project"}</span>
															<ArrowUpRight size={11} />
														</Link>
													)}

													{/* Quick Task Navigation */}
													{linkedTask && (
														<Link
															href={`/admin/tasks/${linkedTask.id}`}
															style={{
																display: "inline-flex",
																alignItems: "center",
																gap: "4px",
																fontSize: "11.5px",
																fontWeight: 600,
																color: "var(--text-secondary)",
																background: "var(--bg-muted)",
																border: "1px solid var(--border-color)",
																padding: "2px 8px",
																borderRadius: "6px",
																textDecoration: "none",
																transition: "all 0.15s ease",
															}}
															title="Jump directly to task details & management"
														>
															<CheckSquare size={12} />
															<span>{linkedTask?.title || "View Task"}</span>
															<ArrowUpRight size={11} />
														</Link>
													)}
												</div>
											</div>
										</div>

										{/* Right: Badge */}
										<div
											className="activity-card-badge"
											style={{
												display: "flex",
												alignItems: "center",
												gap: "8px",
												flexShrink: 0,
											}}
										>
											<Badge label={act.type.replace(/_/g, " ")} />
										</div>
									</div>
								);
							})}
						</div>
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
		console.error("Admin activities getServerSideProps error:", err);
		return {
			redirect: {
				destination: "/auth/login",
				permanent: false,
			},
		};
	}
};
