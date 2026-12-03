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
import { useSession } from "next-auth/react";
import { useEffect, useRef, useState } from "react";
import { Avatar, Badge, PageLoader } from "@/components/layouts/AppLayout";
import { useActivities, useMarkActivitiesRead } from "@/hooks/activity";
import { useProjects } from "@/hooks/projects";
import { useTasks } from "@/hooks/tasks";
import { useUsers } from "@/hooks/users";
import { authOptions } from "@/lib/auth";

export default function MemberActivities() {
	const [filterTab, setFilterTab] = useState<
		"all" | "unread" | "notices" | "mine"
	>("all");
	const { data: session } = useSession();
	const currentUserId = session?.user?.id;

	const { activities = [], isLoading: aLoading } = useActivities();
	const { users = [] } = useUsers();
	const { projects = [], isLoading: pLoading } = useProjects();
	const { tasks = [], isLoading: tLoading } = useTasks();

	const markAllReadMutation = useMarkActivitiesRead();
	const hasAutoMarkedRef = useRef(false);

	// Strictly only member's personal activity:
	// 1. Actions performed by this member
	// 2. Actions specifically targeting this member or where user_id is this member
	// 3. Actions or comments specifically on tasks assigned to this member
	const memberActivities = activities.filter((act) => {
		if (!currentUserId) return true;
		if (
			!act.userId ||
			act.userId === currentUserId ||
			act.targetUserId === currentUserId
		) {
			return true;
		}
		if (act.taskId) {
			const assignedTask = tasks.find((t) => t.id === act.taskId);
			if (assignedTask && assignedTask.assigneeId === currentUserId) {
				return true;
			}
		}
		return false;
	});

	const unreadCount = memberActivities.filter((a) => !a.isRead).length;

	// Automatically mark activities as read when member opens the activity page (one-shot per mount)
	useEffect(() => {
		if (!hasAutoMarkedRef.current && currentUserId && unreadCount > 0) {
			hasAutoMarkedRef.current = true;
			markAllReadMutation.mutate({ markAllRead: true, userId: currentUserId });
		}
	}, [currentUserId, unreadCount, markAllReadMutation]);

	if (aLoading || pLoading || tLoading) {
		return <PageLoader />;
	}

	const displayedActivities = memberActivities.filter((act) => {
		if (filterTab === "unread") return !act.isRead;
		const isMyOwnAction = Boolean(
			act.actorName &&
				session?.user?.name &&
				act.actorName.trim().toLowerCase() ===
					session.user.name.trim().toLowerCase(),
		);
		if (filterTab === "notices") {
			// Targeted to this member from admin or others
			return !isMyOwnAction;
		}
		if (filterTab === "mine") {
			// Direct actions initiated by the member
			return isMyOwnAction;
		}
		return true;
	});

	return (
		<div style={{ display: "flex", flexDirection: "column", gap: "20px" }}>
			{/* Page Header */}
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
							My Activity & Notifications
						</h1>
					</div>
					<p
						style={{
							color: "var(--text-muted)",
							fontSize: "13.5px",
							marginTop: "4px",
						}}
					>
						Personal timeline of your assigned task updates, comments, and
						direct workspace notices.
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
					.activity-member-toolbar {
						flex-direction: column !important;
						align-items: flex-start !important;
						gap: 10px !important;
					}
				}
			`}</style>

			{/* Activities Stream Card with Tab Filters */}
			<div
				className="glass-card"
				style={{
					padding: 0,
					borderRadius: "14px",
					border: "1px solid var(--border-color)",
					background: "var(--bg-surface)",
					boxShadow: "0 1px 3px rgba(0, 0, 0, 0.04)",
					overflow: "hidden",
				}}
			>
				{/* Integrated Stream Filter Header */}
				<div
					className="activity-member-toolbar"
					style={{
						display: "flex",
						alignItems: "center",
						justifyContent: "space-between",
						flexWrap: "wrap",
						gap: "12px",
						padding: "14px 20px",
						background: "var(--bg-subtle)",
						borderBottom: "1px solid var(--border-color)",
					}}
				>
					{/* Segmented Filter Tabs */}
					<div
						style={{
							display: "flex",
							flexWrap: "wrap",
							gap: "4px",
							background: "var(--bg-muted)",
							padding: "3px",
							borderRadius: "8px",
						}}
					>
						<button
							type="button"
							onClick={() => setFilterTab("all")}
							style={{
								padding: "6px 14px",
								borderRadius: "6px",
								fontSize: "12.5px",
								fontWeight: 600,
								cursor: "pointer",
								border: "none",
								background:
									filterTab === "all" ? "var(--bg-surface)" : "transparent",
								color:
									filterTab === "all"
										? "var(--text-primary)"
										: "var(--text-muted)",
								boxShadow:
									filterTab === "all" ? "0 1px 3px rgba(0,0,0,0.08)" : "none",
								transition: "all 0.15s ease",
							}}
						>
							All My Activity ({memberActivities.length})
						</button>
						<button
							type="button"
							onClick={() => setFilterTab("notices")}
							style={{
								padding: "6px 14px",
								borderRadius: "6px",
								fontSize: "12.5px",
								fontWeight: 600,
								cursor: "pointer",
								border: "none",
								background:
									filterTab === "notices" ? "var(--bg-surface)" : "transparent",
								color:
									filterTab === "notices"
										? "var(--text-primary)"
										: "var(--text-muted)",
								boxShadow:
									filterTab === "notices"
										? "0 1px 3px rgba(0,0,0,0.08)"
										: "none",
								transition: "all 0.15s ease",
							}}
						>
							Assigned to Me
						</button>
						<button
							type="button"
							onClick={() => setFilterTab("mine")}
							style={{
								padding: "6px 14px",
								borderRadius: "6px",
								fontSize: "12.5px",
								fontWeight: 600,
								cursor: "pointer",
								border: "none",
								background:
									filterTab === "mine" ? "var(--bg-surface)" : "transparent",
								color:
									filterTab === "mine"
										? "var(--text-primary)"
										: "var(--text-muted)",
								boxShadow:
									filterTab === "mine" ? "0 1px 3px rgba(0,0,0,0.08)" : "none",
								transition: "all 0.15s ease",
							}}
						>
							My Actions
						</button>
					</div>

					<div
						style={{
							fontSize: "12.5px",
							color: "var(--text-muted)",
							fontWeight: 500,
						}}
					>
						Showing {displayedActivities.length} items
					</div>
				</div>

				{/* Activities List Body */}
				<div style={{ padding: "18px 20px" }}>
					{displayedActivities.length === 0 ? (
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
								No personal activities found
							</div>
							<div style={{ fontSize: "12.5px", marginTop: "4px" }}>
								You don&apos;t have any activity matching this filter yet.
							</div>
						</div>
					) : (
						<div
							style={{ display: "flex", flexDirection: "column", gap: "12px" }}
						>
							{displayedActivities.map((act) => {
								const u = users.find((user) => user.id === act.userId);
								const taskTitleMatch = act.message.match(/["“']([^"”']+)["”']/);
								const linkedTask =
									tasks.find((task) => task.id === act.taskId) ||
									(taskTitleMatch &&
										tasks.find((task) => task.title === taskTitleMatch[1]));
								const projectId = act.projectId || linkedTask?.projectId;
								const p = projects.find((proj) => proj.id === projectId);
								const isMyOwnAction = Boolean(
									act.actorName &&
										session?.user?.name &&
										act.actorName.trim().toLowerCase() ===
											session.user.name.trim().toLowerCase(),
								);
								const isAdminActor =
									u?.role === "admin" ||
									Boolean(
										act.actorName &&
											act.actorName.toLowerCase().includes("admin"),
									);

								// Display text adjustments for personal context
								let actorLabel = act.actorName || u?.name || "Team Member";
								if (isMyOwnAction) {
									actorLabel = "You";
								}

								// Clean message if it contains member's name at start
								let displayMessage = act.message;
								if (
									isMyOwnAction &&
									u?.name &&
									displayMessage.startsWith(u.name)
								) {
									displayMessage = displayMessage.replace(u.name, "").trim();
								}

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
										{/* Left: Avatar & Message Details */}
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
												name={
													isMyOwnAction
														? session?.user?.name || "You"
														: act.actorName || u?.name || "User"
												}
												size={38}
											/>
											<div style={{ flex: 1, minWidth: 0 }}>
												{/* Notification Title & Actor */}
												<div
													style={{
														fontSize: "13.5px",
														color: "var(--text-primary)",
														lineHeight: 1.45,
													}}
												>
													<strong
														style={{
															color: isMyOwnAction
																? "var(--tint-teal-text)"
																: isAdminActor
																	? "var(--tint-purple-text)"
																	: "var(--text-primary)",
															fontWeight: 700,
														}}
													>
														{actorLabel}
													</strong>
													{!isMyOwnAction && isAdminActor && (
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
															marginLeft:
																isMyOwnAction || !isAdminActor ? "6px" : "0",
														}}
													>
														{displayMessage}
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
																color: "var(--tint-teal-text)",
																background: "var(--tint-teal-bg)",
																border: "1px solid var(--tint-teal-border)",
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

													{/* Quick Task Navigation (View Task) */}
													{linkedTask && (
														<Link
															href={`/member/tasks/${linkedTask.id}`}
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
															title="Jump directly to task details & comments"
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

		return {
			props: {},
		};
	} catch (err) {
		console.error("Member activities getServerSideProps error:", err);
		return {
			redirect: {
				destination: "/auth/login",
				permanent: false,
			},
		};
	}
};
