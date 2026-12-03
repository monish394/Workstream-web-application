import {
	ArrowRight,
	FolderKanban,
	Layers,
	Search,
	UserCheck,
} from "lucide-react";
import type { GetServerSideProps } from "next";
import Link from "next/link";
import { getServerSession } from "next-auth/next";
import { useSession } from "next-auth/react";
import { useState } from "react";
import { Avatar, Badge, PageLoader } from "@/components/layouts/AppLayout";
import { useProjects } from "@/hooks/projects";
import { useTasks } from "@/hooks/tasks";
import { useUsers } from "@/hooks/users";
import { useDebouncedValue } from "@/hooks/useDebouncedValue";
import { authOptions } from "@/lib/auth";

export default function MemberProjects() {
	const { data: session } = useSession();
	const [searchQuery, setSearchQuery] = useState("");
	const debouncedSearchQuery = useDebouncedValue(searchQuery, 500);
	const [statusFilter, setStatusFilter] = useState<string>("all");
	const [scopeFilter, setScopeFilter] = useState<"all" | "assigned">("all");

	const currentUserId =
		session?.user?.id || "1c7fc95f-5867-4cd6-99e5-257a741ad487";

	// Custom hooks powered by Axios
	const { projects: allProjects = [], isLoading: pLoading } = useProjects();
	const { tasks = [], isLoading: tLoading } = useTasks();
	const { users = [], isLoading: uLoading } = useUsers();

	if (pLoading || tLoading || uLoading) {
		return <PageLoader />;
	}

	const safeProjects = Array.isArray(allProjects) ? allProjects : [];
	const safeTasks = Array.isArray(tasks) ? tasks : [];
	const safeUsers = Array.isArray(users) ? users : [];

	// Counts
	const myAssignedProjectsCount = safeProjects.filter((p) => {
		const memberIds = Array.isArray(p?.memberIds) ? p.memberIds : [];
		return memberIds.includes(currentUserId);
	}).length;

	// Members can view all projects in workspace, optionally filtered by scope
	const filteredProjects = safeProjects
		.filter((proj) => {
			const memberIds = Array.isArray(proj?.memberIds) ? proj.memberIds : [];
			const isAssigned = memberIds.includes(currentUserId);

			if (scopeFilter === "assigned" && !isAssigned) return false;

			const matchesSearch =
				(proj?.name || "")
					.toLowerCase()
					.includes(debouncedSearchQuery.toLowerCase()) ||
				(proj?.description || "")
					.toLowerCase()
					.includes(debouncedSearchQuery.toLowerCase());
			const matchesStatus =
				statusFilter === "all" || proj?.status === statusFilter;
			return matchesSearch && matchesStatus;
		})
		.sort(
			(a, b) =>
				new Date(b.createdAt || 0).getTime() -
				new Date(a.createdAt || 0).getTime(),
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
								fontSize: "22px",
								fontWeight: 800,
								color: "var(--text-primary)",
							}}
						>
							Workspace Projects
						</h1>
						<span
							style={{
								fontSize: "11px",
								fontWeight: 700,
								background: "var(--tint-teal-bg)",
								color: "var(--tint-teal-text)",
								border: "1px solid var(--tint-teal-border)",
								padding: "3px 8px",
								borderRadius: "6px",
								letterSpacing: "0.04em",
							}}
						>
							{safeProjects.length} Projects Total
						</span>
					</div>
					<p
						style={{
							color: "var(--text-muted)",
							fontSize: "13.5px",
							marginTop: "4px",
						}}
					>
						Browse all workspace projects and team initiatives. Open any project
						to view milestones and update your assigned tasks.
					</p>
				</div>

				<Link
					href="/member/tasks"
					className="btn-teal"
					style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}
				>
					<span>View My Tasks</span>
					<ArrowRight size={15} />
				</Link>
			</div>

			{/* Search & Scope Filters Toolbar */}
			<div
				style={{
					display: "flex",
					justifyContent: "space-between",
					alignItems: "center",
					flexWrap: "wrap",
					gap: "12px",
					padding: "16px",
					background: "var(--bg-surface)",
					borderRadius: "12px",
					border: "1px solid var(--border-color)",
				}}
			>
				{/* Scope Tabs (All Projects vs Assigned to Me) */}
				<div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
					<button
						type="button"
						onClick={() => setScopeFilter("all")}
						style={{
							padding: "6px 12px",
							borderRadius: "7px",
							fontSize: "12.5px",
							fontWeight: 600,
							cursor: "pointer",
							border:
								scopeFilter === "all"
									? "1px solid #0d9488"
									: "1px solid var(--border-color)",
							background:
								scopeFilter === "all"
									? "var(--tint-teal-bg)"
									: "var(--bg-surface)",
							color:
								scopeFilter === "all"
									? "var(--tint-teal-text)"
									: "var(--text-label)",
							display: "inline-flex",
							alignItems: "center",
							gap: "6px",
							transition: "all 0.15s",
						}}
					>
						<Layers size={14} />
						<span>All Projects ({safeProjects.length})</span>
					</button>

					<button
						type="button"
						onClick={() => setScopeFilter("assigned")}
						style={{
							padding: "6px 12px",
							borderRadius: "7px",
							fontSize: "12.5px",
							fontWeight: 600,
							cursor: "pointer",
							border:
								scopeFilter === "assigned"
									? "1px solid #0d9488"
									: "1px solid var(--border-color)",
							background:
								scopeFilter === "assigned"
									? "var(--tint-teal-bg)"
									: "var(--bg-surface)",
							color:
								scopeFilter === "assigned"
									? "var(--tint-teal-text)"
									: "var(--text-label)",
							display: "inline-flex",
							alignItems: "center",
							gap: "6px",
							transition: "all 0.15s",
						}}
					>
						<UserCheck size={14} />
						<span>Assigned to Me ({myAssignedProjectsCount})</span>
					</button>
				</div>

				{/* Search & Status */}
				<div
					style={{
						display: "flex",
						alignItems: "center",
						gap: "10px",
						flexWrap: "wrap",
					}}
				>
					<div style={{ position: "relative", minWidth: "220px" }}>
						<Search
							size={15}
							style={{
								position: "absolute",
								left: "12px",
								top: "50%",
								transform: "translateY(-50%)",
								color: "var(--text-faint)",
							}}
						/>
						<input
							type="text"
							placeholder="Search projects..."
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
								fontSize: "12.5px",
								height: "34px",
							}}
						>
							<option value="all">All Statuses</option>
							<option value="active">Active</option>
							<option value="completed">Completed</option>
							<option value="archived">Archived</option>
						</select>
					</div>
				</div>
			</div>

			{/* Projects Grid */}
			{filteredProjects.length === 0 ? (
				<div
					className="glass-card"
					style={{
						padding: "60px 24px",
						textAlign: "center",
						display: "flex",
						flexDirection: "column",
						alignItems: "center",
						gap: "12px",
					}}
				>
					<FolderKanban size={40} style={{ color: "var(--text-faint)" }} />
					<h3
						style={{
							fontSize: "16px",
							fontWeight: 700,
							color: "var(--text-primary)",
						}}
					>
						No projects found
					</h3>
					<p
						style={{
							fontSize: "13px",
							color: "var(--text-muted)",
							maxWidth: "380px",
						}}
					>
						{scopeFilter === "assigned"
							? "You are not assigned to any projects matching the selected filters."
							: "No workspace projects match your current search query or filter selection."}
					</p>
				</div>
			) : (
				<div
					style={{
						display: "grid",
						gridTemplateColumns: "repeat(auto-fill, minmax(340px, 1fr))",
						gap: "20px",
					}}
				>
					{filteredProjects.map((proj) => {
						const memberIds = Array.isArray(proj?.memberIds)
							? proj.memberIds
							: [];
						const isAssignedToProject = memberIds.includes(currentUserId);
						const projTasks = safeTasks.filter((t) => t.projectId === proj.id);
						const myTasksInProj = projTasks.filter(
							(t) => t.assigneeId === currentUserId,
						);
						const doneTasks = projTasks.filter(
							(t) => t.status === "completed",
						).length;
						const progress =
							projTasks.length > 0
								? Math.round((doneTasks / projTasks.length) * 100)
								: 0;

						return (
							<div
								key={proj.id}
								className="glass-card"
								style={{
									padding: "22px",
									display: "flex",
									flexDirection: "column",
									justifyContent: "space-between",
									gap: "16px",
									border: isAssignedToProject
										? "1px solid var(--tint-teal-border)"
										: "1px solid var(--border-color)",
									boxShadow: isAssignedToProject
										? "0 4px 12px rgba(13, 148, 136, 0.06)"
										: "none",
								}}
							>
								<div>
									{/* Card Top: Badges & Status */}
									<div
										style={{
											display: "flex",
											justifyContent: "space-between",
											alignItems: "center",
											gap: "8px",
											marginBottom: "8px",
										}}
									>
										{isAssignedToProject ? (
											<span
												style={{
													fontSize: "10.5px",
													fontWeight: 700,
													color: "var(--tint-teal-text)",
													background: "var(--tint-teal-bg)",
													border: "1px solid var(--tint-teal-border)",
													padding: "2px 7px",
													borderRadius: "4px",
													textTransform: "uppercase",
													display: "inline-flex",
													alignItems: "center",
													gap: "4px",
												}}
											>
												<UserCheck size={11} />
												<span>Assigned Member</span>
											</span>
										) : (
											<span
												style={{
													fontSize: "10.5px",
													fontWeight: 600,
													color: "var(--text-muted)",
													background: "var(--bg-subtle)",
													border: "1px solid var(--border-color)",
													padding: "2px 7px",
													borderRadius: "4px",
													textTransform: "uppercase",
												}}
											>
												Workspace Project
											</span>
										)}

										<Badge label={proj.status} color="green" />
									</div>

									<h2
										style={{
											fontSize: "16px",
											fontWeight: 700,
											color: "var(--text-primary)",
											overflowWrap: "anywhere",
											wordBreak: "break-word",
										}}
									>
										{proj.name}
									</h2>

									<p
										style={{
											fontSize: "13px",
											color: "var(--text-muted)",
											lineHeight: 1.5,
											marginTop: "6px",
											minHeight: "38px",
											overflowWrap: "anywhere",
											wordBreak: "break-word",
											display: "-webkit-box",
											WebkitLineClamp: 2,
											WebkitBoxOrient: "vertical",
											overflow: "hidden",
										}}
										title={proj.description || undefined}
									>
										{proj.description || "No project description provided."}
									</p>
								</div>

								<div>
									{/* Progress Bar & Members count */}
									<div
										style={{
											display: "flex",
											justifyContent: "space-between",
											fontSize: "12px",
											color: "var(--text-label)",
											marginBottom: "6px",
										}}
									>
										<span>
											{progress}% progress ({doneTasks}/{projTasks.length}{" "}
											tasks)
										</span>
										<span>
											<strong>
												{Array.isArray(proj.members) && proj.members.length > 0
													? proj.members.length
													: memberIds.length}
											</strong>{" "}
											members
										</span>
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
												width: `${progress}%`,
												height: "100%",
												background: progress === 100 ? "#10b981" : "#0d9488",
												borderRadius: "999px",
											}}
										/>
									</div>

									{/* Card Footer */}
									<div
										style={{
											display: "flex",
											justifyContent: "space-between",
											alignItems: "center",
											gap: "10px",
											marginTop: "16px",
											paddingTop: "14px",
											borderTop: "1px solid var(--border-subtle)",
										}}
									>
										<div
											style={{
												display: "flex",
												alignItems: "center",
												gap: "8px",
												minWidth: 0,
											}}
										>
											{/* Overlapping Avatar Stack */}
											<div
												style={{
													display: "flex",
													alignItems: "center",
													flexShrink: 0,
												}}
											>
												{(() => {
													const displayMembers =
														Array.isArray(proj.members) &&
														proj.members.length > 0
															? proj.members
															: memberIds.map((mId) => {
																	const m = safeUsers.find((u) => u.id === mId);
																	return {
																		id: mId,
																		name: m?.name || "Member",
																		avatar: m?.avatar,
																	};
																});

													return (
														<>
															{displayMembers.slice(0, 3).map((m, idx) => (
																<div
																	key={m.id}
																	style={{
																		marginLeft: idx === 0 ? 0 : "-8px",
																		zIndex: 10 - idx,
																		borderRadius: "999px",
																		boxShadow: "0 0 0 2px var(--bg-surface)",
																		display: "inline-flex",
																	}}
																	title={m.name || "Member"}
																>
																	<Avatar name={m.name || "Member"} size={26} />
																</div>
															))}
															{displayMembers.length > 3 && (
																<div
																	style={{
																		marginLeft: "-8px",
																		zIndex: 5,
																		width: "26px",
																		height: "26px",
																		borderRadius: "999px",
																		background: "var(--bg-muted)",
																		boxShadow: "0 0 0 2px var(--bg-surface)",
																		display: "inline-flex",
																		alignItems: "center",
																		justifyContent: "center",
																		fontSize: "10.5px",
																		fontWeight: 700,
																		color: "var(--text-muted)",
																	}}
																>
																	+{displayMembers.length - 3}
																</div>
															)}
														</>
													);
												})()}
											</div>

											{isAssignedToProject ? (
												<span
													style={{
														fontSize: "11px",
														color: "var(--tint-teal-text)",
														fontWeight: 700,
														whiteSpace: "nowrap",
													}}
												>
													{myTasksInProj.length} tasks for you
												</span>
											) : (
												<span
													style={{
														fontSize: "11px",
														color: "var(--text-muted)",
														fontWeight: 500,
														whiteSpace: "nowrap",
													}}
												>
													{projTasks.length} total tasks
												</span>
											)}
										</div>

										<Link
											href={`/projects/${proj.id}`}
											style={{
												display: "inline-flex",
												alignItems: "center",
												justifyContent: "center",
												gap: "6px",
												padding: "6px 14px",
												borderRadius: "7px",
												fontSize: "12.5px",
												fontWeight: 700,
												color: "var(--tint-teal-text)",
												background: "var(--tint-teal-bg)",
												border: "1px solid var(--tint-teal-border)",
												transition: "all 0.15s",
												whiteSpace: "nowrap",
												flexShrink: 0,
											}}
										>
											<span>View Board</span>
											<span aria-hidden="true">→</span>
										</Link>
									</div>
								</div>
							</div>
						);
					})}
				</div>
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

		return {
			props: {},
		};
	} catch (err) {
		console.error("Member projects getServerSideProps error:", err);
		return {
			redirect: {
				destination: "/auth/login",
				permanent: false,
			},
		};
	}
};
