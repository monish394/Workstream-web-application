import { zodResolver } from "@hookform/resolvers/zod";
import { AlertCircle, FolderKanban, Lock, Search, X } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { Avatar, Badge } from "@/components/layouts/AppLayout";
import { useTasks } from "@/hooks/tasks";
import type { Project } from "@/types/project";
import type { User } from "@/types/user";

const baseProjectSchema = z.object({
	name: z
		.string()
		.trim()
		.min(3, "Project Name must be at least 3 characters")
		.max(80, "Project Name must be under 80 characters"),
	description: z.string().max(500, "Description cannot exceed 500 characters"),
	status: z.enum(["active", "completed", "archived"]),
	startDate: z.string().min(1, "Please specify a start date"),
	dueDate: z.string().min(1, "Please specify a target due date"),
	memberIds: z
		.array(z.string())
		.min(1, "Please select at least 1 project collaborator"),
});

function buildProjectSchema(isEdit: boolean) {
	return baseProjectSchema
		.refine(
			(data) => {
				if (isEdit || !data.startDate) return true;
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
				if (isEdit || !data.dueDate) return true;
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
}

export type ProjectFormData = z.infer<typeof baseProjectSchema>;

export interface ProjectModalProps {
	isOpen: boolean;
	mode?: "create" | "edit";
	initialProject?: Project | null;
	allUsers?: User[];
	onClose: () => void;
	onSubmit: (data: ProjectFormData) => void;
	isPending?: boolean;
}

export default function ProjectModal({
	isOpen,
	mode = "create",
	initialProject,
	allUsers = [],
	onClose,
	onSubmit,
	isPending = false,
}: ProjectModalProps) {
	const isEdit = mode === "edit";
	const [memberSearch, setMemberSearch] = useState("");
	const [hasSubmitted, setHasSubmitted] = useState(false);
	const [memberRemovalError, setMemberRemovalError] = useState<string | null>(
		null,
	);

	const defaultValues = useMemo<ProjectFormData>(() => {
		if (isEdit && initialProject) {
			const activeUserIds = new Set(allUsers.map((u) => u.id));
			return {
				name: initialProject.name || "",
				description: initialProject.description || "",
				status: initialProject.status || "active",
				startDate: initialProject.startDate
					? initialProject.startDate.split("T")[0]
					: new Date().toISOString().split("T")[0],
				dueDate: initialProject.dueDate
					? initialProject.dueDate.split("T")[0]
					: new Date(Date.now() + 30 * 86400000).toISOString().split("T")[0],
				memberIds: Array.isArray(initialProject.memberIds)
					? initialProject.memberIds.filter((id) => activeUserIds.has(id))
					: [],
			};
		}
		return {
			name: "",
			description: "",
			status: "active",
			startDate: "",
			dueDate: "",
			memberIds: [],
		};
	}, [isEdit, initialProject, allUsers]);

	const activeSchema = useMemo(() => buildProjectSchema(isEdit), [isEdit]);

	const {
		register,
		handleSubmit,
		setValue,
		watch,
		reset,
		formState: { errors, dirtyFields, touchedFields },
	} = useForm<ProjectFormData>({
		resolver: zodResolver(activeSchema),
		mode: "onChange",
		defaultValues,
	});

	// Reset form when modal opens or initialProject changes
	useEffect(() => {
		if (isOpen) {
			reset(defaultValues);
			setHasSubmitted(false);
			setMemberSearch("");
			setMemberRemovalError(null);
		}
	}, [isOpen, defaultValues, reset]);

	// Close on Escape key
	useEffect(() => {
		if (!isOpen) return;
		const handleKeyDown = (e: KeyboardEvent) => {
			if (e.key === "Escape" && !isPending) {
				onClose();
			}
		};
		window.addEventListener("keydown", handleKeyDown);
		return () => window.removeEventListener("keydown", handleKeyDown);
	}, [isOpen, isPending, onClose]);

	const watchedValues = watch();
	const selectedMemberIds = watchedValues.memberIds || [];
	const { tasks: allTasks = [] } = useTasks();

	const memberTaskCountMap = useMemo(() => {
		if (!isEdit || !initialProject) return new Map<string, number>();
		const map = new Map<string, number>();
		for (const t of allTasks) {
			if (t.projectId === initialProject.id && t.assigneeId) {
				map.set(t.assigneeId, (map.get(t.assigneeId) || 0) + 1);
			}
		}
		return map;
	}, [isEdit, initialProject, allTasks]);

	const hasChanges = useMemo(() => {
		if (!isEdit || !initialProject) return true;
		const nameChanged =
			(watchedValues.name || "").trim() !== (initialProject.name || "").trim();
		const descChanged =
			(watchedValues.description || "").trim() !==
			(initialProject.description || "").trim();
		const statusChanged =
			(watchedValues.status || "active") !==
			(initialProject.status || "active");

		const currentStartDate = (watchedValues.startDate || "").split("T")[0];
		const initialStartDate = initialProject.startDate
			? initialProject.startDate.split("T")[0]
			: "";
		const startDateChanged = currentStartDate !== initialStartDate;

		const currentDueDate = (watchedValues.dueDate || "").split("T")[0];
		const initialDueDate = initialProject.dueDate
			? initialProject.dueDate.split("T")[0]
			: "";
		const dueDateChanged = currentDueDate !== initialDueDate;

		const currentMembers = [...selectedMemberIds].sort();
		const initialMembers = [...(initialProject.memberIds || [])].sort();
		const membersChanged =
			currentMembers.length !== initialMembers.length ||
			currentMembers.some((id, idx) => id !== initialMembers[idx]);

		return (
			nameChanged ||
			descChanged ||
			statusChanged ||
			startDateChanged ||
			dueDateChanged ||
			membersChanged
		);
	}, [isEdit, initialProject, watchedValues, selectedMemberIds]);

	const filteredAvailableUsers = useMemo(() => {
		const query = memberSearch.toLowerCase().trim();
		return allUsers.filter((u) => {
			const normalizedStatus = String(u.status || "")
				.trim()
				.toLowerCase();
			const normalizedRole = String(u.role || "")
				.trim()
				.toLowerCase();
			const isEligible =
				!u.isDeleted &&
				normalizedStatus === "active" &&
				(normalizedRole === "admin" || normalizedRole === "member");
			if (!isEligible) return false;
			if (!query) return true;
			return (
				u.name.toLowerCase().includes(query) ||
				u.email.toLowerCase().includes(query) ||
				u.role.toLowerCase().includes(query)
			);
		});
	}, [allUsers, memberSearch]);

	const toggleMemberSelection = (userId: string) => {
		const current = [...selectedMemberIds];
		const idx = current.indexOf(userId);
		if (idx > -1) {
			const taskCount = memberTaskCountMap.get(userId) || 0;
			if (isEdit && taskCount > 0) {
				const u = allUsers.find((user) => user.id === userId);
				setMemberRemovalError(
					`Cannot remove "${u?.name || "Member"}" because they are assigned to ${taskCount} task${taskCount > 1 ? "s" : ""} in this project. Please reassign or delete their tasks before removing them.`,
				);
				return;
			}
			setMemberRemovalError(null);
			current.splice(idx, 1);
		} else {
			setMemberRemovalError(null);
			current.push(userId);
		}
		setValue("memberIds", current, {
			shouldValidate: true,
			shouldDirty: true,
			shouldTouch: true,
		});
	};

	const onFormSubmit = (data: ProjectFormData) => {
		setHasSubmitted(true);
		if (!data.memberIds || data.memberIds.length === 0) {
			return;
		}
		if (isEdit && initialProject) {
			for (const [memberId, count] of memberTaskCountMap.entries()) {
				if (count > 0 && !data.memberIds.includes(memberId)) {
					const u = allUsers.find((user) => user.id === memberId);
					setMemberRemovalError(
						`Cannot remove "${u?.name || "Member"}" because they have ${count} assigned task${count > 1 ? "s" : ""} in this project. Please reassign their tasks first.`,
					);
					return;
				}
			}
		}
		onSubmit({
			...data,
			name: data.name.trim(),
			description: (data.description || "").trim(),
		});
	};

	// Strict display condition: never show validation before typing unless submitted or members unselected
	const showNameError =
		(hasSubmitted || (dirtyFields.name && touchedFields.name)) &&
		Boolean(errors.name);
	const showStartDateError =
		(hasSubmitted || (dirtyFields.startDate && touchedFields.startDate)) &&
		Boolean(errors.startDate);
	const showDueDateError =
		(hasSubmitted || (dirtyFields.dueDate && touchedFields.dueDate)) &&
		Boolean(errors.dueDate);
	const isMembersEmpty = selectedMemberIds.length === 0;
	const showMembersError =
		(hasSubmitted || dirtyFields.memberIds || isEdit) && isMembersEmpty;

	if (!isOpen) return null;

	return (
		<div
			className="project-modal-backdrop"
			role="dialog"
			aria-modal="true"
			aria-labelledby="project-modal-title"
			tabIndex={-1}
		>
			<style>{`
				.project-modal-backdrop {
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
					animation: fadeIn 0.15s ease-out;
				}
				.project-modal-card {
					background: var(--bg-surface);
					border: 1px solid var(--border-color);
					border-radius: 16px;
					padding: 24px 28px;
					max-width: 800px;
					width: 100%;
					max-height: 92vh;
					overflow-y: auto;
					display: flex;
					flex-direction: column;
					justify-content: space-between;
					box-shadow: 0 20px 45px rgba(15, 23, 42, 0.18);
					animation: scaleUp 0.18s ease-out;
					box-sizing: border-box;
					margin: auto;
				}
				.project-top-grid {
					display: grid;
					grid-template-columns: 1.4fr 1fr;
					gap: 16px;
				}
				.project-main-grid {
					display: grid;
					grid-template-columns: 1.15fr 1fr;
					gap: 20px;
					align-items: start;
				}
				.project-dates-grid {
					display: grid;
					grid-template-columns: 1fr 1fr;
					gap: 10px;
				}
				.project-main-grid > div,
				.project-top-grid > div {
					min-width: 0;
				}
				.project-textarea {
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
					.project-modal-backdrop {
						padding: 12px 10px;
						align-items: flex-start;
					}
					.project-modal-card {
						padding: 18px 14px !important;
						max-height: 94vh !important;
						border-radius: 14px !important;
						margin-top: 10px;
						margin-bottom: 10px;
					}
					.project-top-grid {
						grid-template-columns: 100% !important;
						gap: 10px !important;
					}
					.project-main-grid {
						grid-template-columns: 100% !important;
						gap: 16px !important;
					}
					.project-textarea {
						height: 90px !important;
						min-height: 90px !important;
						max-height: 90px !important;
					}
				}
				@media (max-width: 440px) {
					.project-dates-grid {
						grid-template-columns: 100% !important;
						gap: 8px !important;
					}
				}
			`}</style>
			<div className="project-modal-card">
				{/* Modal Header */}
				<div
					style={{
						display: "flex",
						justifyContent: "space-between",
						alignItems: "flex-start",
						marginBottom: "14px",
					}}
				>
					<div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
						<div
							style={{
								width: "38px",
								height: "38px",
								borderRadius: "10px",
								background: isEdit ? "#f0fdfa" : "#f5f3ff",
								color: isEdit ? "#0d9488" : "#7c3aed",
								border: `1px solid ${isEdit ? "#99f6e4" : "#ddd6fe"}`,
								display: "flex",
								alignItems: "center",
								justifyContent: "center",
								flexShrink: 0,
							}}
						>
							<FolderKanban size={20} />
						</div>
						<div>
							<h2
								id="project-modal-title"
								style={{
									fontSize: "18px",
									fontWeight: 800,
									color: "var(--text-primary)",
									margin: 0,
								}}
							>
								{isEdit ? (
									<>
										Edit Project:{" "}
										<span style={{ color: "#0d9488" }}>
											{initialProject?.name}
										</span>
									</>
								) : (
									<>Create New Project</>
								)}
							</h2>
							<p
								style={{
									fontSize: "12px",
									color: "var(--text-muted)",
									margin: "2px 0 0 0",
								}}
							>
								{isEdit
									? "Update project details, timelines, and collaborator assignments"
									: "Set up project scope, timeline, and collaborators"}
							</p>
						</div>
					</div>

					<button
						type="button"
						onClick={onClose}
						disabled={isPending}
						style={{
							background: "var(--bg-muted)",
							border: "none",
							color: "var(--text-muted)",
							width: "32px",
							height: "32px",
							borderRadius: "8px",
							cursor: isPending ? "not-allowed" : "pointer",
							display: "flex",
							alignItems: "center",
							justifyContent: "center",
							transition: "background 0.15s",
						}}
						aria-label="Close modal"
					>
						<X size={18} />
					</button>
				</div>

				{/* Modal Form */}
				<form
					onSubmit={handleSubmit(onFormSubmit)}
					style={{
						display: "flex",
						flexDirection: "column",
						flex: 1,
						justifyContent: "space-between",
					}}
				>
					<div
						style={{ display: "flex", flexDirection: "column", gap: "12px" }}
					>
						{/* Top Row: Name & Status */}
						<div className="project-top-grid">
							<div>
								<label
									htmlFor="project-name-input"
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
									id="project-name-input"
									type="text"
									placeholder="e.g. Mobile App Redesign"
									{...register("name")}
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
									{showNameError && (
										<span
											style={{
												fontSize: "11px",
												color: "#dc2626",
												display: "flex",
												alignItems: "center",
												gap: "4px",
											}}
										>
											<AlertCircle size={12} /> {errors.name?.message}
										</span>
									)}
								</div>
							</div>

							<div>
								<label
									htmlFor="project-status-select"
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
									Project Status *
								</label>
								<select
									id="project-status-select"
									{...register("status")}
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
						<div className="project-main-grid">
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
											htmlFor="project-desc-input"
											style={{
												fontSize: "11px",
												fontWeight: 700,
												textTransform: "uppercase",
												color: "var(--text-label)",
												letterSpacing: "0.04em",
											}}
										>
											Description (Optional)
										</label>
										<span
											style={{
												fontSize: "10.5px",
												color:
													(watchedValues.description?.length || 0) > 450
														? "#dc2626"
														: "#94a3b8",
												fontWeight: 600,
											}}
										>
											{watchedValues.description?.length || 0} / 500 chars
										</span>
									</div>
									<textarea
										id="project-desc-input"
										rows={4}
										placeholder="Describe project scope, key milestones, deliverables, and team objectives..."
										{...register("description")}
										className="tf-input project-textarea"
									/>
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
									<div className="project-dates-grid">
										<div>
											<label
												htmlFor="project-start-date"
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
												id="project-start-date"
												type="date"
												min={
													isEdit
														? undefined
														: new Date().toISOString().split("T")[0]
												}
												{...register("startDate")}
												className="tf-input"
												style={{ height: "38px", fontSize: "12.5px" }}
											/>
										</div>

										<div>
											<label
												htmlFor="project-due-date"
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
												id="project-due-date"
												type="date"
												min={
													watchedValues.startDate ||
													(isEdit
														? undefined
														: new Date().toISOString().split("T")[0])
												}
												{...register("dueDate")}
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
										{(showStartDateError || showDueDateError) && (
											<span
												style={{
													fontSize: "11px",
													color: "#dc2626",
													display: "flex",
													alignItems: "center",
													gap: "4px",
												}}
											>
												<AlertCircle size={12} />{" "}
												{errors.startDate?.message || errors.dueDate?.message}
											</span>
										)}
									</div>
								</div>
							</div>

							{/* Right Column: Team Members Selection */}
							<div
								style={{ display: "flex", flexDirection: "column", gap: "8px" }}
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
										color={selectedMemberIds.length > 0 ? "active" : "neutral"}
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
										border: "1px solid var(--border-strong)",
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
											const m = allUsers.find((u) => u.id === mId);
											const taskCount = memberTaskCountMap.get(mId) || 0;
											const hasTasks = isEdit && taskCount > 0;
											return (
												<span
													key={mId}
													title={
														hasTasks
															? `Assigned to ${taskCount} task${taskCount > 1 ? "s" : ""} (cannot be removed)`
															: undefined
													}
													style={{
														display: "inline-flex",
														alignItems: "center",
														gap: "4px",
														background: hasTasks ? "#fef3c7" : "#f5f3ff",
														border: `1px solid ${hasTasks ? "#fde68a" : "#ddd6fe"}`,
														color: hasTasks ? "#92400e" : "#7c3aed",
														padding: "2px 7px",
														borderRadius: "6px",
														fontSize: "11.5px",
														fontWeight: 600,
														lineHeight: 1.4,
													}}
												>
													{hasTasks && (
														<Lock
															size={10}
															color="#b45309"
															style={{ flexShrink: 0 }}
														/>
													)}
													<span>{m?.name || "Member"}</span>
													<button
														type="button"
														onClick={() => toggleMemberSelection(mId)}
														aria-label={
															hasTasks
																? `Cannot remove ${m?.name || "Member"} - assigned to tasks`
																: `Remove member ${m?.name || "Member"}`
														}
														style={{
															background: "none",
															border: "none",
															cursor: "pointer",
															color: hasTasks ? "#b45309" : "#7c3aed",
															fontWeight: 700,
															padding: 0,
															display: "inline-flex",
															opacity: hasTasks ? 0.75 : 1,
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
											const uTaskCount = isEdit
												? memberTaskCountMap.get(u.id) || 0
												: 0;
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
														background: selected
															? "var(--tint-purple-bg)"
															: "var(--bg-surface)",
														border: selected
															? "1px solid #7c3aed"
															: "1px solid var(--border-color)",
														cursor: "pointer",
														textAlign: "left",
														transition: "all 0.1s",
													}}
												>
													<div
														style={{
															display: "flex",
															alignItems: "center",
															gap: "8px",
														}}
													>
														<Avatar name={u.name} size={22} />
														<div>
															<div
																style={{
																	display: "flex",
																	alignItems: "center",
																	gap: "6px",
																}}
															>
																<span
																	style={{
																		fontSize: "12px",
																		fontWeight: 600,
																		color: "var(--text-primary)",
																	}}
																>
																	{u.name}
																</span>
																{uTaskCount > 0 && (
																	<span
																		style={{
																			fontSize: "9.5px",
																			background: "#fef3c7",
																			border:
																				"1px solid var(--tint-amber-border)",
																			color: "#92400e",
																			padding: "1px 5px",
																			borderRadius: "4px",
																			display: "inline-flex",
																			alignItems: "center",
																			gap: "3px",
																			fontWeight: 700,
																		}}
																	>
																		<Lock size={9} /> {uTaskCount} task
																		{uTaskCount > 1 ? "s" : ""}
																	</span>
																)}
															</div>
															<div
																style={{
																	fontSize: "10px",
																	color: "var(--text-muted)",
																}}
															>
																{u.role}
															</div>
														</div>
													</div>
													<div
														style={{
															width: "16px",
															height: "16px",
															borderRadius: "4px",
															border: selected
																? "none"
																: "1.5px solid var(--border-strong)",
															background: selected ? "#7c3aed" : "transparent",
															display: "flex",
															alignItems: "center",
															justifyContent: "center",
															color: "#ffffff",
														}}
													>
														{selected && (
															<span
																style={{ fontSize: "10px", fontWeight: 800 }}
															>
																✓
															</span>
														)}
													</div>
												</button>
											);
										})
									)}
								</div>

								<div
									style={{
										height: "16px",
										marginTop: "1px",
										overflow: "hidden",
									}}
								>
									{(memberRemovalError || showMembersError) && (
										<span
											style={{
												fontSize: "11px",
												color: "#dc2626",
												display: "flex",
												alignItems: "center",
												gap: "4px",
												whiteSpace: "nowrap",
												overflow: "hidden",
												textOverflow: "ellipsis",
											}}
										>
											<AlertCircle size={12} style={{ flexShrink: 0 }} />{" "}
											{memberRemovalError ||
												errors.memberIds?.message ||
												"Please select at least 1 project collaborator"}
										</span>
									)}
								</div>
							</div>
						</div>
					</div>

					{/* Modal Footer Controls */}
					<div
						style={{
							display: "flex",
							justifyContent: memberRemovalError ? "space-between" : "flex-end",
							alignItems: "center",
							gap: "10px",
							paddingTop: "12px",
							borderTop: "1px solid var(--border-subtle)",
							marginTop: "8px",
						}}
					>
						{memberRemovalError ? (
							<div
								style={{
									display: "flex",
									alignItems: "center",
									gap: "6px",
									fontSize: "11.5px",
									color: "#dc2626",
									fontWeight: 500,
									maxWidth: "70%",
									lineHeight: 1.3,
								}}
							>
								<AlertCircle
									size={13}
									color="#dc2626"
									style={{ flexShrink: 0 }}
								/>
								<span
									style={{
										overflow: "hidden",
										textOverflow: "ellipsis",
										whiteSpace: "nowrap",
									}}
								>
									{memberRemovalError}
								</span>
							</div>
						) : (
							<div />
						)}

						<button
							type="submit"
							disabled={
								isPending ||
								selectedMemberIds.length === 0 ||
								(watchedValues.name?.trim().length || 0) < 3 ||
								(isEdit && !hasChanges)
							}
							className="btn-primary"
							style={{
								padding: "8px 24px",
								fontSize: "13px",
								opacity:
									isPending ||
									selectedMemberIds.length === 0 ||
									(watchedValues.name?.trim().length || 0) < 3 ||
									(isEdit && !hasChanges)
										? 0.5
										: 1,
								cursor:
									isPending ||
									selectedMemberIds.length === 0 ||
									(watchedValues.name?.trim().length || 0) < 3 ||
									(isEdit && !hasChanges)
										? "not-allowed"
										: "pointer",
								background: isEdit ? "#0d9488" : "#7c3aed",
								transition: "all 0.15s ease",
								flexShrink: 0,
							}}
						>
							{isPending
								? isEdit
									? "Saving..."
									: "Creating..."
								: isEdit
									? "Save Changes"
									: "Create Project"}
						</button>
					</div>
				</form>
			</div>
		</div>
	);
}
