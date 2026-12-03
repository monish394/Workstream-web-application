import { zodResolver } from "@hookform/resolvers/zod";
import { useQueryClient } from "@tanstack/react-query";
import axios from "axios";
import {
	AlertCircle,
	Check,
	FolderKanban,
	Plus,
	Search,
	Trash2,
	X,
} from "lucide-react";
import type { GetServerSideProps } from "next";
import Link from "next/link";
import { useRouter } from "next/router";
import { getServerSession } from "next-auth/next";
import { useSession } from "next-auth/react";
import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import ConfirmModal from "@/components/common/ConfirmModal";
import { Avatar, Badge, PageLoader } from "@/components/layouts/AppLayout";
import { useDeleteProject, useProjects } from "@/hooks/projects";
import { useTasks } from "@/hooks/tasks";
import { useDebouncedValue } from "@/hooks/useDebouncedValue";
import { useUsers } from "@/hooks/users";
import { authOptions } from "@/lib/auth";
import { getApiBaseUrl } from "@/lib/axios";
import { toast } from "@/lib/toast";
import type { Project } from "@/types/project";

const createProjectSchema = z
	.object({
		name: z
			.string()
			.trim()
			.min(3, "Project Name must be at least 3 characters")
			.max(80, "Project Name must be under 80 characters"),
		description: z
			.string()
			.max(500, "Description cannot exceed 500 characters"),
		status: z.enum(["active", "completed", "archived"]),
		startDate: z.string().min(1, "Please specify a start date"),
		dueDate: z.string().min(1, "Please specify a target due date"),
		memberIds: z
			.array(z.string())
			.min(1, "Please select at least 1 project collaborator"),
	})
	.refine(
		(data) => {
			if (!data.startDate) return true;
			const today = new Date().toISOString().split("T")[0];
			return data.startDate >= today;
		},
		{
			message: "Start date cannot be in the past",
			path: ["startDate"],
		},
	)
	.refine(
		(data) => {
			if (!data.dueDate) return true;
			const today = new Date().toISOString().split("T")[0];
			return data.dueDate >= today;
		},
		{
			message: "Due date cannot be in the past",
			path: ["dueDate"],
		},
	)
	.refine(
		(data) => {
			if (!data.startDate || !data.dueDate) return true;
			return new Date(data.dueDate) >= new Date(data.startDate);
		},
		{
			message: "Due date cannot precede start date",
			path: ["dueDate"],
		},
	);

type CreateProjectFormData = z.infer<typeof createProjectSchema>;

export default function AdminProjects() {
	const { data: session } = useSession();
	const router = useRouter();
	const [searchQuery, setSearchQuery] = useState("");
	const debouncedSearchQuery = useDebouncedValue(searchQuery, 500);
	const [statusFilter, setStatusFilter] = useState<string>("all");
	const [showCreateModal, setShowCreateModal] = useState(false);
	const [confirmDeleteProject, setConfirmDeleteProject] =
		useState<Project | null>(null);

	const [memberSearch, setMemberSearch] = useState("");
	const debouncedMemberSearch = useDebouncedValue(memberSearch, 500);
	const [formError, setFormError] = useState<string | null>(null);
	const [isCreatingProject, setIsCreatingProject] = useState(false);
	const queryClient = useQueryClient();

	// Auto-open modal when navigating from Admin Dashboard via /admin/projects?create=true
	useEffect(() => {
		if (router.query.create === "true" || router.query.action === "create") {
			setShowCreateModal(true);
			router.replace("/admin/projects", undefined, { shallow: true });
		}
	}, [router.query.create, router.query.action, router]);

	const {
		register: registerProject,
		handleSubmit: handleProjectSubmit,
		setValue: setProjectValue,
		watch: watchProject,
		reset: resetProjectForm,
		formState: { errors: projectErrors, isValid: isProjectValid },
	} = useForm<CreateProjectFormData>({
		resolver: zodResolver(createProjectSchema),
		mode: "onChange",
		defaultValues: {
			name: "",
			description: "",
			status: "active",
			startDate: "",
			dueDate: "",
			memberIds: [],
		},
	});

	const watchedProjectValues = watchProject();
	const selectedMemberIds = watchedProjectValues.memberIds || [];

	// Custom hooks powered by Axios
	const { projects = [], isLoading: pLoading } = useProjects(true);
	const { tasks = [], isLoading: tLoading } = useTasks();
	const { users = [], isLoading: uLoading } = useUsers();
	const deleteProjectMutation = useDeleteProject();

	if (pLoading || tLoading || uLoading) {
		return <PageLoader />;
	}

	const safeProjects = Array.isArray(projects) ? projects : [];
	const safeTasks = Array.isArray(tasks) ? tasks : [];
	const safeUsers = Array.isArray(users) ? users : [];

	const activeProjects = safeProjects.filter((proj) => !proj.isDeleted);

	const filteredProjects = activeProjects
		.filter((proj) => {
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

	const onProjectSubmit = (data: CreateProjectFormData) => {
		setFormError(null);
		const payload = {
			name: data.name.trim(),
			description: (data.description || "").trim(),
			status: data.status,
			startDate: data.startDate
				? new Date(data.startDate).toISOString()
				: undefined,
			dueDate: data.dueDate ? new Date(data.dueDate).toISOString() : undefined,
			memberIds: data.memberIds,
			createdBy: session?.user?.id || safeUsers[0]?.id || "usr-1",
		};
		const postProject = (token: string | null) =>
			axios.post(`${getApiBaseUrl()}/projects`, payload, {
				headers: token ? { Authorization: `Bearer ${token}` } : {},
			});

		setIsCreatingProject(true);
		void (async () => {
			try {
				try {
					await postProject(localStorage.getItem("workstream_access_token"));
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
						await postProject(access_token);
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

				await queryClient.invalidateQueries({ queryKey: ["projects"] });
				await queryClient.invalidateQueries({ queryKey: ["activities"] });
				toast.success(`Project "${data.name.trim()}" created successfully`);
				setShowCreateModal(false);
				resetProjectForm();
			} catch (error) {
				let message = "Failed to create project";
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
				setFormError(message);
			} finally {
				setIsCreatingProject(false);
			}
		})();
	};

	const toggleMemberSelection = (userId: string) => {
		const current = watchedProjectValues.memberIds || [];
		const next = current.includes(userId)
			? current.filter((id) => id !== userId)
			: [...current, userId];
		setProjectValue("memberIds", next, { shouldValidate: true });
	};

	const eligibleUsers = safeUsers.filter((u) => {
		const normalizedStatus = String(u.status || "")
			.trim()
			.toLowerCase();
		const normalizedRole = String(u.role || "")
			.trim()
			.toLowerCase();
		return (
			!u.isDeleted &&
			normalizedStatus === "active" &&
			(normalizedRole === "admin" || normalizedRole === "member")
		);
	});

	const filteredAvailableUsers = eligibleUsers.filter(
		(u) =>
			(u?.name || "")
				.toLowerCase()
				.includes(debouncedMemberSearch.toLowerCase()) ||
			(u?.email || "")
				.toLowerCase()
				.includes(debouncedMemberSearch.toLowerCase()),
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
					<h1
						style={{
							fontSize: "22px",
							fontWeight: 800,
							color: "var(--text-primary)",
						}}
					>
						Projects
					</h1>
					<p
						style={{
							color: "var(--text-muted)",
							fontSize: "13.5px",
							marginTop: "4px",
						}}
					>
						Workspace-wide project overview, milestone progress, and team
						assignments.
					</p>
				</div>
				<div style={{ display: "flex", gap: "8px", alignItems: "center" }}>
					<button
						type="button"
						onClick={() => {
							if (selectedMemberIds.length === 0 && eligibleUsers.length > 0) {
								setProjectValue("memberIds", [eligibleUsers[0].id], {
									shouldValidate: true,
								});
							}
							setShowCreateModal(true);
						}}
						className="btn-primary"
						style={{ display: "inline-flex", alignItems: "center", gap: "8px" }}
					>
						<Plus size={16} />
						<span>Create Project</span>
					</button>
				</div>
			</div>

			{/* Filter Toolbar */}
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
				<div
					style={{
						display: "flex",
						alignItems: "center",
						gap: "10px",
						flex: 1,
						minWidth: "260px",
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
						placeholder="Search projects..."
						value={searchQuery}
						onChange={(e) => setSearchQuery(e.target.value)}
						className="tf-input"
						style={{ paddingLeft: "36px" }}
					/>
				</div>

				<div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
					<span
						style={{
							fontSize: "12.5px",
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
						style={{ width: "auto", padding: "6px 12px", fontSize: "12.5px" }}
					>
						<option value="all">All</option>
						<option value="active">Active</option>
						<option value="completed">Completed</option>
						<option value="archived">Archived</option>
					</select>
				</div>
			</div>

			{/* Project Cards Grid */}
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
					<FolderKanban size={42} style={{ color: "var(--text-faint)" }} />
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
							maxWidth: "340px",
						}}
					>
						No projects match your filter criteria or no projects have been
						created yet.
					</p>
					<button
						type="button"
						onClick={() => setShowCreateModal(true)}
						className="btn-primary"
						style={{
							marginTop: "8px",
							display: "inline-flex",
							alignItems: "center",
							gap: "8px",
						}}
					>
						<Plus size={16} />
						<span>Create your first project</span>
					</button>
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
						const projTasks = safeTasks.filter((t) => t.projectId === proj.id);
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
								}}
							>
								<div style={{ minWidth: 0, overflow: "hidden" }}>
									<div
										style={{
											display: "flex",
											justifyContent: "space-between",
											alignItems: "flex-start",
											gap: "10px",
										}}
									>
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
										<Badge
											label={proj.status}
											color={proj.status === "active" ? "green" : "blue"}
										/>
									</div>
									<p
										style={{
											fontSize: "13px",
											color: "var(--text-muted)",
											lineHeight: 1.5,
											marginTop: "8px",
											minHeight: "40px",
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
									{/* Progress bar */}
									<div
										style={{
											display: "flex",
											justifyContent: "space-between",
											fontSize: "12px",
											color: "var(--text-label)",
											marginBottom: "6px",
										}}
									>
										<span>{progress}% progress</span>
										<span>
											<strong>{memberIds.length}</strong> members •{" "}
											<strong>{projTasks.length}</strong> tasks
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
												background: progress === 100 ? "#10b981" : "#7c3aed",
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
											marginTop: "16px",
											paddingTop: "14px",
											borderTop: "1px solid var(--border-subtle)",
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
											{memberIds.slice(0, 3).map((mId, idx) => {
												const m = safeUsers.find((u) => u.id === mId);
												return (
													<div
														key={mId}
														style={{
															marginLeft: idx === 0 ? 0 : "-8px",
															zIndex: 10 - idx,
															borderRadius: "999px",
															boxShadow: "0 0 0 2px var(--bg-surface)",
															display: "inline-flex",
														}}
														title={m?.name || "Member"}
													>
														<Avatar name={m?.name || "Member"} size={26} />
													</div>
												);
											})}
											{memberIds.length > 3 && (
												<div
													style={{
														marginLeft: "-8px",
														zIndex: 5,
														width: "26px",
														height: "26px",
														borderRadius: "999px",
														background: "var(--bg-muted)",
														boxShadow: "0 0 0 2px #ffffff",
														display: "inline-flex",
														alignItems: "center",
														justifyContent: "center",
														fontSize: "10.5px",
														fontWeight: 700,
														color: "var(--text-muted)",
														flexShrink: 0,
													}}
													title={`${memberIds.length - 3} more members`}
												>
													+{memberIds.length - 3}
												</div>
											)}
										</div>

										{/* Actions: Delete & View */}
										<div
											style={{
												display: "flex",
												alignItems: "center",
												gap: "8px",
												flexShrink: 0,
											}}
										>
											<button
												type="button"
												onClick={() => setConfirmDeleteProject(proj)}
												style={{
													display: "inline-flex",
													alignItems: "center",
													gap: "5px",
													padding: "6px 11px",
													borderRadius: "7px",
													fontSize: "12px",
													fontWeight: 600,
													color: "var(--tint-red-text)",
													background: "var(--tint-red-bg)",
													border: "1px solid var(--tint-red-border)",
													cursor: "pointer",
													transition: "all 0.15s",
													whiteSpace: "nowrap",
													flexShrink: 0,
												}}
												title="Archive Project"
											>
												<Trash2 size={13} />
												<span>Archive</span>
											</button>

											<Link
												href={`/projects/${proj.id}`}
												style={{
													display: "inline-flex",
													alignItems: "center",
													gap: "6px",
													padding: "6px 14px",
													borderRadius: "7px",
													fontSize: "12.5px",
													fontWeight: 700,
													color: "var(--tint-purple-text)",
													background: "var(--tint-purple-bg)",
													border: "1px solid var(--tint-purple-border)",
													transition: "all 0.15s",
													whiteSpace: "nowrap",
													flexShrink: 0,
												}}
											>
												<span>View</span>
												<span>→</span>
											</Link>
										</div>
									</div>
								</div>
							</div>
						);
					})}
				</div>
			)}

			{/* Create Project Modal (Wide, Professional 2-Column Layout) */}
			{showCreateModal && (
				<div
					className="admin-project-modal-backdrop"
					role="dialog"
					aria-modal="true"
					aria-labelledby="create-project-title"
					tabIndex={-1}
					onKeyDown={(e) => {
						if (e.key === "Escape") {
							setShowCreateModal(false);
							resetProjectForm();
							setFormError(null);
						}
					}}
				>
					<style>{`
						.admin-project-modal-backdrop {
							position: fixed;
							inset: 0;
							background: rgba(15, 23, 42, 0.6);
							backdrop-filter: blur(4px);
							display: flex;
							align-items: center;
							justify-content: center;
							z-index: 1000;
							padding: 16px;
							overflow-y: auto;
						}
						.admin-project-modal-card {
							background: var(--bg-surface);
							border: 1px solid var(--border-color);
							border-radius: 18px;
							padding: 24px 28px;
							max-width: 800px;
							width: 100%;
							max-height: 92vh;
							overflow-y: auto;
							display: flex;
							flex-direction: column;
							justify-content: space-between;
							box-shadow: 0 25px 50px -12px rgba(15, 23, 42, 0.25);
							box-sizing: border-box;
							margin: auto;
						}
						.admin-project-top-row {
							display: grid;
							grid-template-columns: 1.8fr 1fr;
							gap: 14px;
							align-items: flex-start;
							flex-shrink: 0;
						}
						.admin-project-main-grid {
							display: grid;
							grid-template-columns: 1.15fr 1fr;
							gap: 20px;
							align-items: start;
						}
						.admin-project-dates-row {
							display: grid;
							grid-template-columns: 1fr 1fr;
							gap: 10px;
						}
						.admin-project-main-grid > div,
						.admin-project-top-row > div {
							min-width: 0;
						}
						.admin-project-textarea {
							resize: none;
							height: 125px;
							min-height: 125px;
							max-height: 125px;
							font-size: 12.5px;
							line-height: 1.5;
							padding: 10px 12px;
							box-sizing: border-box;
						}
						@media (max-width: 768px) {
							.admin-project-modal-backdrop {
								padding: 12px 10px;
								align-items: flex-start;
							}
							.admin-project-modal-card {
								padding: 18px 14px !important;
								max-height: 94vh !important;
								border-radius: 14px !important;
								margin-top: 10px;
								margin-bottom: 10px;
							}
							.admin-project-top-row {
								grid-template-columns: 100% !important;
								gap: 10px !important;
							}
							.admin-project-main-grid {
								grid-template-columns: 100% !important;
								gap: 16px !important;
							}
							.admin-project-textarea {
								height: 90px !important;
								min-height: 90px !important;
								max-height: 90px !important;
							}
						}
						@media (max-width: 440px) {
							.admin-project-dates-row {
								grid-template-columns: 100% !important;
								gap: 8px !important;
							}
						}
					`}</style>
					<div className="admin-project-modal-card">
						{/* Header */}
						<div
							style={{
								display: "flex",
								justifyContent: "space-between",
								alignItems: "flex-start",
								flexShrink: 0,
							}}
						>
							<div
								style={{ display: "flex", alignItems: "center", gap: "10px" }}
							>
								<div
									style={{
										width: "38px",
										height: "38px",
										borderRadius: "10px",
										background: "var(--tint-purple-bg)",
										border: "1px solid var(--tint-purple-border)",
										display: "flex",
										alignItems: "center",
										justifyContent: "center",
									}}
								>
									<FolderKanban size={18} color="#7c3aed" />
								</div>
								<div>
									<h3
										style={{
											fontSize: "17px",
											fontWeight: 800,
											color: "var(--text-primary)",
										}}
									>
										Create New Project
									</h3>
									<p
										style={{
											fontSize: "12px",
											color: "var(--text-muted)",
											marginTop: "1px",
										}}
									>
										Set up project identity, timeline milestones, and assign
										core team members.
									</p>
								</div>
							</div>
							<button
								type="button"
								onClick={() => {
									setShowCreateModal(false);
									resetProjectForm();
									setFormError(null);
								}}
								aria-label="Close modal"
								style={{
									background: "var(--bg-muted)",
									border: "none",
									color: "var(--text-muted)",
									width: "32px",
									height: "32px",
									borderRadius: "8px",
									cursor: "pointer",
									display: "flex",
									alignItems: "center",
									justifyContent: "center",
								}}
							>
								<X size={16} />
							</button>
						</div>

						{formError && (
							<div
								style={{
									padding: "8px 12px",
									background: "var(--tint-red-bg)",
									border: "1px solid var(--tint-red-border)",
									borderRadius: "8px",
									color: "#dc2626",
									fontSize: "12px",
									fontWeight: 500,
									display: "flex",
									alignItems: "center",
									gap: "8px",
									flexShrink: 0,
								}}
							>
								<AlertCircle size={15} />
								<span>{formError}</span>
							</div>
						)}

						<form
							onSubmit={handleProjectSubmit(onProjectSubmit)}
							style={{
								display: "flex",
								flexDirection: "column",
								justifyContent: "space-between",
								flex: 1,
								marginTop: "10px",
							}}
						>
							{/* Top Row: Project Name & Initial Status */}
							<div className="admin-project-top-row">
								<div>
									<label
										htmlFor="create-project-name"
										style={{
											display: "block",
											fontSize: "11px",
											fontWeight: 700,
											textTransform: "uppercase",
											color: "var(--text-label)",
											marginBottom: "4px",
											letterSpacing: "0.04em",
										}}
									>
										Project Name *
									</label>
									<input
										id="create-project-name"
										type="text"
										placeholder="e.g. Enterprise Mobile App Redesign"
										{...registerProject("name")}
										className="tf-input"
										style={{ height: "38px", fontSize: "13px" }}
									/>
									<div
										style={{
											height: "16px",
											marginTop: "3px",
											overflow: "hidden",
										}}
									>
										{projectErrors.name && (
											<span
												style={{
													fontSize: "11px",
													color: "var(--tint-red-text)",
													display: "flex",
													alignItems: "center",
													gap: "4px",
												}}
											>
												<AlertCircle size={12} /> {projectErrors.name.message}
											</span>
										)}
									</div>
								</div>

								<div>
									<label
										htmlFor="create-project-status"
										style={{
											display: "block",
											fontSize: "11px",
											fontWeight: 700,
											textTransform: "uppercase",
											color: "var(--text-label)",
											marginBottom: "4px",
											letterSpacing: "0.04em",
										}}
									>
										Initial Status
									</label>
									<select
										id="create-project-status"
										{...registerProject("status")}
										className="tf-input"
										style={{ height: "38px", fontSize: "13px" }}
									>
										<option value="active">Active</option>
										<option value="completed">Completed</option>
										<option value="archived">On Hold / Archived</option>
									</select>
								</div>
							</div>

							{/* Main 2-Column Section: Left (Description + Symmetrical Dates) & Right (Team Selection) */}
							<div className="admin-project-main-grid">
								{/* Left Column: Description & Timeline */}
								<div
									style={{
										display: "flex",
										flexDirection: "column",
										gap: "10px",
									}}
								>
									{/* Description with Character Counter */}
									<div>
										<div
											style={{
												display: "flex",
												justifyContent: "space-between",
												alignItems: "center",
												marginBottom: "4px",
											}}
										>
											<label
												htmlFor="create-project-desc"
												style={{
													fontSize: "11px",
													fontWeight: 700,
													textTransform: "uppercase",
													color: "var(--text-label)",
													letterSpacing: "0.04em",
												}}
											>
												Project Description (Optional)
											</label>
											<span
												style={{
													fontSize: "10.5px",
													color:
														(watchedProjectValues.description?.length || 0) >
														450
															? "#dc2626"
															: "#94a3b8",
													fontWeight: 600,
												}}
											>
												{watchedProjectValues.description?.length || 0} / 500
												chars
											</span>
										</div>
										<textarea
											id="create-project-desc"
											rows={4}
											placeholder="Describe project scope, key milestones, deliverables, and team objectives..."
											{...registerProject("description")}
											className="tf-input admin-project-textarea"
										/>
										<div
											style={{
												height: "16px",
												marginTop: "3px",
												overflow: "hidden",
											}}
										>
											{projectErrors.description && (
												<span
													style={{
														fontSize: "11px",
														color: "var(--tint-red-text)",
														display: "block",
													}}
												>
													{projectErrors.description.message}
												</span>
											)}
										</div>
									</div>

									{/* Symmetrical Dates Grid */}
									<div>
										<span
											style={{
												display: "block",
												fontSize: "11px",
												fontWeight: 700,
												textTransform: "uppercase",
												color: "var(--text-label)",
												marginBottom: "4px",
												letterSpacing: "0.04em",
											}}
										>
											Project Timeline *
										</span>
										<div className="admin-project-dates-row">
											<div>
												<label
													htmlFor="create-project-start-date"
													style={{
														display: "block",
														fontSize: "10.5px",
														fontWeight: 600,
														color: "var(--text-muted)",
														marginBottom: "3px",
													}}
												>
													Start Date
												</label>
												<input
													id="create-project-start-date"
													type="date"
													min={new Date().toISOString().split("T")[0]}
													{...registerProject("startDate")}
													className="tf-input"
													style={{ height: "38px", fontSize: "12.5px" }}
												/>
											</div>

											<div>
												<label
													htmlFor="create-project-due-date"
													style={{
														display: "block",
														fontSize: "10.5px",
														fontWeight: 600,
														color: "var(--text-muted)",
														marginBottom: "3px",
													}}
												>
													Target Due Date
												</label>
												<input
													id="create-project-due-date"
													type="date"
													min={
														watchedProjectValues.startDate ||
														new Date().toISOString().split("T")[0]
													}
													{...registerProject("dueDate")}
													className="tf-input"
													style={{ height: "38px", fontSize: "12.5px" }}
												/>
											</div>
										</div>
										<div
											style={{
												height: "16px",
												marginTop: "3px",
												overflow: "hidden",
											}}
										>
											{(projectErrors.startDate || projectErrors.dueDate) && (
												<span
													style={{
														fontSize: "11px",
														color: "var(--tint-red-text)",
														display: "flex",
														alignItems: "center",
														gap: "4px",
													}}
												>
													<AlertCircle size={12} />{" "}
													{projectErrors.startDate?.message ||
														projectErrors.dueDate?.message}
												</span>
											)}
										</div>
									</div>
								</div>

								{/* Right Column: Team Members Selection */}
								<div
									style={{
										display: "flex",
										flexDirection: "column",
										gap: "8px",
									}}
								>
									<div
										style={{
											display: "flex",
											justifyContent: "space-between",
											alignItems: "center",
										}}
									>
										<span
											style={{
												fontSize: "11px",
												fontWeight: 700,
												textTransform: "uppercase",
												color: "var(--text-label)",
												letterSpacing: "0.04em",
											}}
										>
											Assign Team Collaborators *
										</span>
										<Badge
											label={`${selectedMemberIds.length} Selected`}
											color={
												selectedMemberIds.length > 0 ? "active" : "neutral"
											}
										/>
									</div>

									{/* Selected Members Badges - Fixed Height to prevent layout shifts */}
									<div
										style={{
											display: "flex",
											flexWrap: "wrap",
											gap: "5px",
											height: "56px",
											minHeight: "56px",
											maxHeight: "56px",
											overflowY: "auto",
											padding: "4px 8px",
											background: "var(--bg-subtle)",
											border: "1px dashed #cbd5e1",
											borderRadius: "8px",
											alignContent: "flex-start",
											boxSizing: "border-box",
										}}
									>
										{selectedMemberIds.length === 0 ? (
											<div
												style={{
													display: "flex",
													alignItems: "center",
													height: "100%",
													width: "100%",
												}}
											>
												<span
													style={{
														fontSize: "11.5px",
														color: "var(--text-faint)",
													}}
												>
													No members selected yet
												</span>
											</div>
										) : (
											selectedMemberIds.map((mId) => {
												const m = safeUsers.find((u) => u.id === mId);
												return (
													<span
														key={mId}
														style={{
															display: "inline-flex",
															alignItems: "center",
															gap: "4px",
															background: "var(--tint-purple-bg)",
															border: "1px solid var(--tint-purple-border)",
															color: "var(--tint-purple-text)",
															padding: "2px 7px",
															borderRadius: "6px",
															fontSize: "11.5px",
															fontWeight: 600,
															lineHeight: 1.4,
														}}
													>
														<span>{m?.name || "Member"}</span>
														<button
															type="button"
															onClick={() => toggleMemberSelection(mId)}
															aria-label={`Remove member ${m?.name || "Member"}`}
															style={{
																background: "none",
																border: "none",
																cursor: "pointer",
																color: "var(--tint-purple-text)",
																fontWeight: 700,
																padding: 0,
																display: "inline-flex",
															}}
														>
															<X size={12} />
														</button>
													</span>
												);
											})
										)}
									</div>

									{/* Search Member Input */}
									<div style={{ position: "relative" }}>
										<input
											type="text"
											placeholder="Search team members by name or role…"
											value={memberSearch}
											onChange={(e) => setMemberSearch(e.target.value)}
											className="tf-input"
											style={{
												paddingLeft: "30px",
												height: "36px",
												fontSize: "12px",
											}}
										/>
										<Search
											size={13}
											color="#94a3b8"
											style={{
												position: "absolute",
												left: "10px",
												top: "50%",
												transform: "translateY(-50%)",
											}}
										/>
									</div>

									{/* Available Member Scroll List */}
									<div
										style={{
											display: "flex",
											flexDirection: "column",
											gap: "4px",
											height: "140px",
											overflowY: "auto",
											padding: "6px",
											background: "var(--bg-subtle)",
											border: "1px solid var(--border-color)",
											borderRadius: "8px",
										}}
									>
										{filteredAvailableUsers.length === 0 ? (
											<div
												style={{
													padding: "12px",
													textAlign: "center",
													color: "var(--text-faint)",
													fontSize: "12px",
												}}
											>
												No matching team members found
											</div>
										) : (
											filteredAvailableUsers.map((u) => {
												const selected = selectedMemberIds.includes(u.id);
												return (
													<button
														key={u.id}
														type="button"
														onClick={() => toggleMemberSelection(u.id)}
														style={{
															display: "flex",
															alignItems: "center",
															justifyContent: "space-between",
															padding: "6px 9px",
															borderRadius: "6px",
															background: selected ? "#f5f3ff" : "#ffffff",
															border: selected
																? "1px solid #7c3aed"
																: "1px solid var(--border-color)",
															cursor: "pointer",
															fontSize: "12px",
															width: "100%",
															textAlign: "left",
															transition: "all 0.15s",
														}}
													>
														<div
															style={{
																display: "flex",
																alignItems: "center",
																gap: "6px",
															}}
														>
															<Avatar name={u.name} size={20} />
															<span
																style={{
																	fontWeight: 600,
																	color: "var(--text-primary)",
																}}
															>
																{u.name}
															</span>
															<span
																style={{
																	color: "var(--text-muted)",
																	fontSize: "10.5px",
																}}
															>
																({u.role})
															</span>
														</div>
														<span
															style={{
																fontSize: "11.5px",
																color: selected ? "#7c3aed" : "#94a3b8",
																display: "inline-flex",
																alignItems: "center",
																gap: "3px",
																fontWeight: 600,
															}}
														>
															{selected ? (
																<>
																	<Check size={12} />
																	<span>Added</span>
																</>
															) : (
																"+ Add"
															)}
														</span>
													</button>
												);
											})
										)}
									</div>
									<div style={{ height: "16px", overflow: "hidden" }}>
										{projectErrors.memberIds && (
											<span
												style={{
													fontSize: "11px",
													color: "var(--tint-red-text)",
													display: "flex",
													alignItems: "center",
													gap: "4px",
												}}
											>
												<AlertCircle size={12} />{" "}
												{projectErrors.memberIds.message}
											</span>
										)}
									</div>
								</div>
							</div>

							{/* Footer Buttons */}
							<div
								style={{
									display: "flex",
									justifyContent: "flex-end",
									alignItems: "center",
									gap: "10px",
									paddingTop: "12px",
									borderTop: "1px solid var(--border-subtle)",
									flexShrink: 0,
								}}
							>
								<button
									type="submit"
									disabled={isCreatingProject || !isProjectValid}
									className="btn-primary"
									style={{
										display: "inline-flex",
										alignItems: "center",
										gap: "6px",
										opacity: !isProjectValid ? 0.5 : 1,
										cursor: !isProjectValid ? "not-allowed" : "pointer",
									}}
								>
									{isCreatingProject ? "Creating…" : "Create Project"}
								</button>
							</div>
						</form>
					</div>
				</div>
			)}

			{/* Project Deletion Confirmation Modal */}
			<ConfirmModal
				isOpen={Boolean(confirmDeleteProject)}
				title="Archive Project"
				subtitle="Remove the project and associated tasks from active lists"
				variant="primary"
				confirmText="Archive Project"
				cancelText="Keep Project"
				isLoading={deleteProjectMutation.isPending}
				onConfirm={() => {
					if (confirmDeleteProject) {
						deleteProjectMutation.mutate(confirmDeleteProject.id, {
							onSuccess: () => {
								toast.success(
									`Project "${confirmDeleteProject.name}" moved to Archived Projects`,
								);
							},
							onError: () => {
								toast.error("Failed to delete project");
							},
							onSettled: () => setConfirmDeleteProject(null),
						});
					}
				}}
				onClose={() => setConfirmDeleteProject(null)}
				message={
					confirmDeleteProject && (
						<div
							style={{ display: "flex", flexDirection: "column", gap: "14px" }}
						>
							{/* Project Item Card */}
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
									{confirmDeleteProject.name}
								</div>
								{confirmDeleteProject.description && (
									<div
										style={{
											fontSize: "12.5px",
											color: "var(--text-muted)",
											lineHeight: 1.4,
											overflowWrap: "anywhere",
											wordBreak: "break-word",
											maxHeight: "72px",
											overflowY: "auto",
										}}
									>
										{confirmDeleteProject.description}
									</div>
								)}
							</div>

							{(() => {
								const linkedTasksCount = safeTasks.filter(
									(t) => t.projectId === confirmDeleteProject.id,
								).length;
								return (
									<div
										style={{
											display: "flex",
											alignItems: "flex-start",
											gap: "10px",
											background: "var(--tint-red-bg)",
											border: "1px solid var(--tint-red-border)",
											borderRadius: "10px",
											padding: "12px 14px",
											fontSize: "12.5px",
											color: "var(--tint-red-text)",
											lineHeight: 1.45,
										}}
									>
										<AlertCircle
											size={16}
											color="#dc2626"
											style={{ flexShrink: 0, marginTop: "1px" }}
										/>
										<div>
											<strong>Archive project.</strong> This project contains{" "}
											<strong>
												{linkedTasksCount}{" "}
												{linkedTasksCount === 1 ? "task" : "tasks"}
											</strong>
											. The project will be moved to Archived Projects and can
											be restored later without deleting its data.
										</div>
									</div>
								);
							})()}
						</div>
					)
				}
			/>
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
		console.error("Admin projects getServerSideProps error:", err);
		return {
			redirect: {
				destination: "/auth/login",
				permanent: false,
			},
		};
	}
};
