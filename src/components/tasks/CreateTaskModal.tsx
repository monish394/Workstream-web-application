import { zodResolver } from "@hookform/resolvers/zod";
import {
	AlertCircle,
	ArrowLeft,
	ArrowRight,
	Calendar,
	Check,
	FolderKanban,
	RotateCcw,
	Tag,
	User as UserIcon,
	X,
} from "lucide-react";
import type React from "react";
import { useEffect, useMemo, useRef, useState } from "react";
import { useForm } from "react-hook-form";
import { Avatar, Badge } from "@/components/layouts/AppLayout";
import api from "@/lib/axios";
import type { Project } from "@/types/project";
import type { Task } from "@/types/task";
import type { User } from "@/types/user";

import {
	type ReviewFormData,
	reviewSchema,
	step1Schema,
	step2Schema,
} from "@/validations/multistep";

export const taskValidationSchema = reviewSchema;
export type TaskFormValues = ReviewFormData;

const TASK_DRAFT_KEY = "workstream_task_draft";

export interface StoredDraftData {
	isOpen?: boolean;
	step?: number;
	values?: Partial<TaskFormValues>;
	updatedAt?: number;
}

export const getSavedDraft = (): StoredDraftData | null => {
	if (typeof window === "undefined") return null;
	try {
		const raw = localStorage.getItem(TASK_DRAFT_KEY);
		if (!raw) return null;
		return JSON.parse(raw);
	} catch {
		return null;
	}
};

interface CreateTaskModalProps {
	projectId?: string;
	projectName?: string;
	projectMembers?: (
		| User
		| {
				id: string;
				name: string;
				avatar?: string;
				email?: string;
				role?: string;
		  }
	)[];
	projects?: Project[];
	allUsers?: (
		| User
		| {
				id: string;
				name: string;
				avatar?: string;
				email?: string;
				role?: string;
		  }
	)[];
	initialTask?: Task | null;
	onClose: () => void;
	onSubmit: (taskData: {
		title: string;
		description: string;
		priority: Task["priority"];
		status?: Task["status"];
		assigneeId: string;
		startDate?: string;
		dueDate: string;
		tags: string[];
		projectId: string;
	}) => void;
	isPending: boolean;
}

export default function CreateTaskModal({
	projectId: initialProjectId,
	projectName: initialProjectName,
	projectMembers: initialProjectMembers,
	projects,
	allUsers,
	initialTask,
	onClose,
	onSubmit,
	isPending,
}: CreateTaskModalProps) {
	const isEditMode = Boolean(initialTask);

	// Initialize step from localStorage
	const [step, setStep] = useState<1 | 2 | 3>(() => {
		if (initialTask) return 1;
		const draft = getSavedDraft();
		if (
			draft?.step &&
			(draft.step === 1 || draft.step === 2 || draft.step === 3)
		) {
			return draft.step as 1 | 2 | 3;
		}
		return 1;
	});

	const [tagInput, setTagInput] = useState("");
	const [hasAttemptedStep1, setHasAttemptedStep1] = useState(false);
	const [hasAttemptedStep2, setHasAttemptedStep2] = useState(false);
	const isClosingRef = useRef(false);

	const defaultProjectId =
		initialTask?.projectId || initialProjectId || projects?.[0]?.id || "";

	const defaultEligibleMembers = useMemo(() => {
		if (initialProjectMembers && initialProjectMembers.length > 0) {
			return initialProjectMembers;
		}
		if (projects && projects.length > 0 && allUsers) {
			const defaultProj =
				projects.find((p) => p.id === defaultProjectId) || projects[0];
			if (defaultProj) {
				return allUsers.filter((u) => defaultProj.memberIds.includes(u.id));
			}
		}
		return allUsers || [];
	}, [initialProjectMembers, projects, defaultProjectId, allUsers]);

	// Synchronously initialize form values from initialTask or localStorage draft
	const initialFormValues = useMemo<TaskFormValues>(() => {
		if (initialTask) {
			return {
				projectId: initialTask.projectId || defaultProjectId,
				title: initialTask.title || "",
				description: initialTask.description || "",
				priority: initialTask.priority || "medium",
				assigneeId:
					initialTask.assigneeId || defaultEligibleMembers[0]?.id || "",
				startDate: initialTask.startDate
					? initialTask.startDate.split("T")[0]
					: "",
				dueDate: initialTask.dueDate ? initialTask.dueDate.split("T")[0] : "",
				tags:
					Array.isArray(initialTask.tags) && initialTask.tags.length > 0
						? initialTask.tags
						: ["feature"],
			};
		}
		const draft = getSavedDraft();
		const dVal = draft?.values || {};
		return {
			projectId: initialProjectId || dVal.projectId || defaultProjectId,
			title: typeof dVal.title === "string" ? dVal.title : "",
			description: typeof dVal.description === "string" ? dVal.description : "",
			priority: (dVal.priority as "low" | "medium" | "high") || "medium",
			assigneeId: dVal.assigneeId || defaultEligibleMembers[0]?.id || "",
			startDate: dVal.startDate || "",
			dueDate: dVal.dueDate || "",
			tags:
				Array.isArray(dVal.tags) && dVal.tags.length > 0
					? dVal.tags
					: ["feature"],
		};
	}, [initialTask, initialProjectId, defaultProjectId, defaultEligibleMembers]);

	const [isDraftRestored, setIsDraftRestored] = useState<boolean>(() => {
		if (initialTask) return false;
		const draft = getSavedDraft();
		return Boolean(
			draft?.values && (draft.values.title || draft.values.description),
		);
	});

	const {
		register,
		handleSubmit,
		setValue,
		watch,
		reset,
		getValues,
		trigger,
		formState: { errors, dirtyFields, touchedFields },
	} = useForm<TaskFormValues>({
		resolver: zodResolver(taskValidationSchema),
		mode: "onTouched",
		defaultValues: initialFormValues,
	});

	// Reset form when initialTask changes
	useEffect(() => {
		if (initialTask) {
			reset(initialFormValues);
			setStep(1);
			setHasAttemptedStep1(false);
			setHasAttemptedStep2(false);
		}
	}, [initialTask, initialFormValues, reset]);

	const watchedValues = watch();
	const selectedProjectId = watchedValues.projectId || defaultProjectId;
	const activeProject = useMemo(() => {
		if (projects && projects.length > 0) {
			return projects.find((p) => p.id === selectedProjectId) || projects[0];
		}
		return null;
	}, [projects, selectedProjectId]);
	const eligibleMembers = useMemo(() => {
		if (initialProjectMembers && initialProjectMembers.length > 0) {
			return initialProjectMembers;
		}
		if (activeProject && allUsers) {
			return allUsers.filter((u) => activeProject.memberIds.includes(u.id));
		}
		return allUsers || [];
	}, [initialProjectMembers, activeProject, allUsers]);
	const currentProjectName =
		initialProjectName || activeProject?.name || "Project";
	const currentProjectId =
		initialProjectId || activeProject?.id || selectedProjectId;

	const todayDateStr = new Date().toISOString().split("T")[0];
	const projectStartDateStr = activeProject?.startDate
		? activeProject.startDate.split("T")[0]
		: "";
	const projectDueDateStr = activeProject?.dueDate
		? activeProject.dueDate.split("T")[0]
		: "";
	const isProjectDueDatePassed =
		!isEditMode &&
		Boolean(projectDueDateStr && projectDueDateStr < todayDateStr);

	const taskDateRangeError = useMemo(() => {
		if (isProjectDueDatePassed) {
			return `Cannot create a task because project due date (${projectDueDateStr}) has already passed.`;
		}
		const sDate = watchedValues.startDate;
		const dDate = watchedValues.dueDate;
		if (projectStartDateStr && sDate && sDate < projectStartDateStr) {
			return `Start date cannot be earlier than project start date (${projectStartDateStr}).`;
		}
		if (projectDueDateStr && sDate && sDate > projectDueDateStr) {
			return `Start date cannot be after project due date (${projectDueDateStr}).`;
		}
		if (projectStartDateStr && dDate && dDate < projectStartDateStr) {
			return `Due date cannot be earlier than project start date (${projectStartDateStr}).`;
		}
		if (projectDueDateStr && dDate && dDate > projectDueDateStr) {
			return `Due date cannot exceed project due date (${projectDueDateStr}).`;
		}
		return null;
	}, [
		isProjectDueDatePassed,
		projectStartDateStr,
		projectDueDateStr,
		watchedValues.startDate,
		watchedValues.dueDate,
	]);

	// Keep assignee initialized if empty
	useEffect(() => {
		if (eligibleMembers.length > 0 && !watchedValues.assigneeId) {
			setValue("assigneeId", eligibleMembers[0].id, { shouldValidate: true });
		}
	}, [eligibleMembers, watchedValues.assigneeId, setValue]);

	// Persist draft to localStorage (only in create mode, not edit mode)
	useEffect(() => {
		const subscription = watch((currentValues) => {
			if (isClosingRef.current || isEditMode) return;
			try {
				const draftPayload: StoredDraftData = {
					isOpen: true,
					step,
					values: {
						projectId: currentValues.projectId || defaultProjectId,
						title: currentValues.title || "",
						description: currentValues.description || "",
						priority: currentValues.priority || "medium",
						assigneeId: currentValues.assigneeId || "",
						startDate: currentValues.startDate || "",
						dueDate: currentValues.dueDate || "",
						tags: Array.isArray(currentValues.tags)
							? currentValues.tags
							: ["feature"],
					},
					updatedAt: Date.now(),
				};
				localStorage.setItem(TASK_DRAFT_KEY, JSON.stringify(draftPayload));
			} catch (e) {
				console.error("Failed to persist draft to localStorage:", e);
			}
		});
		return () => subscription.unsubscribe();
	}, [watch, step, defaultProjectId, isEditMode]);

	useEffect(() => {
		if (isClosingRef.current || isEditMode) return;
		try {
			const current = getValues();
			const draftPayload = {
				isOpen: true,
				step,
				values: current,
				updatedAt: Date.now(),
			};
			localStorage.setItem(TASK_DRAFT_KEY, JSON.stringify(draftPayload));
			api.post("/multistep", draftPayload).catch(() => {});
		} catch {}
	}, [step, getValues, isEditMode]);

	const handleDiscardDraft = () => {
		isClosingRef.current = true;
		try {
			localStorage.removeItem(TASK_DRAFT_KEY);
			api.delete("/multistep").catch(() => {});
		} catch {}
		reset({
			projectId: initialProjectId || defaultProjectId,
			title: "",
			description: "",
			priority: "medium",
			assigneeId: eligibleMembers[0]?.id || "",
			startDate: "",
			dueDate: "",
			tags: ["feature"],
		});
		setStep(1);
		setHasAttemptedStep1(false);
		setHasAttemptedStep2(false);
		setIsDraftRestored(false);
	};

	const handleCloseModal = () => {
		isClosingRef.current = true;
		try {
			localStorage.removeItem(TASK_DRAFT_KEY);
			api.delete("/multistep").catch(() => {});
		} catch {}
		reset({
			projectId: initialProjectId || defaultProjectId,
			title: "",
			description: "",
			priority: "medium",
			assigneeId: eligibleMembers[0]?.id || "",
			startDate: "",
			dueDate: "",
			tags: ["feature"],
		});
		setStep(1);
		setHasAttemptedStep1(false);
		setHasAttemptedStep2(false);
		setIsDraftRestored(false);
		onClose();
	};

	// Validation checks for enabling Next button (without displaying premature errors)
	const isStep1Valid = useMemo(() => {
		if (isProjectDueDatePassed) return false;
		const res = step1Schema.safeParse({
			projectId: currentProjectId,
			title: watchedValues.title,
			description: watchedValues.description || "",
		});
		return res.success;
	}, [
		isProjectDueDatePassed,
		watchedValues.title,
		watchedValues.description,
		currentProjectId,
	]);

	const isStep2Valid = useMemo(() => {
		if (taskDateRangeError) return false;
		const res = step2Schema.safeParse({
			priority: watchedValues.priority,
			assigneeId: watchedValues.assigneeId,
			startDate: watchedValues.startDate,
			dueDate: watchedValues.dueDate,
		});
		return res.success;
	}, [
		taskDateRangeError,
		watchedValues.priority,
		watchedValues.assigneeId,
		watchedValues.startDate,
		watchedValues.dueDate,
	]);

	const isReviewValid = useMemo(() => {
		if (taskDateRangeError) return false;
		const res = reviewSchema.safeParse({
			projectId: currentProjectId,
			title: watchedValues.title,
			description: watchedValues.description || "",
			priority: watchedValues.priority,
			assigneeId: watchedValues.assigneeId,
			startDate: watchedValues.startDate,
			dueDate: watchedValues.dueDate,
			tags: watchedValues.tags || [],
		});
		return res.success;
	}, [taskDateRangeError, currentProjectId, watchedValues]);

	// Tags handling
	const handleAddTag = () => {
		const trimmed = tagInput.trim().toLowerCase();
		const currentTags = getValues("tags") || [];
		if (trimmed && !currentTags.includes(trimmed)) {
			setValue("tags", [...currentTags, trimmed], {
				shouldDirty: true,
				shouldValidate: true,
			});
			setTagInput("");
		}
	};

	const handleQuickAddTag = (tag: string) => {
		const currentTags = getValues("tags") || [];
		if (!currentTags.includes(tag)) {
			setValue("tags", [...currentTags, tag], {
				shouldDirty: true,
				shouldValidate: true,
			});
		}
	};

	const handleRemoveTag = (tagToRemove: string) => {
		const currentTags = getValues("tags") || [];
		setValue(
			"tags",
			currentTags.filter((t) => t !== tagToRemove),
			{ shouldDirty: true, shouldValidate: true },
		);
	};

	const selectedAssignee = useMemo(() => {
		return (
			eligibleMembers.find((m) => m.id === watchedValues.assigneeId) ||
			eligibleMembers[0]
		);
	}, [eligibleMembers, watchedValues.assigneeId]);

	// Next step click handler
	const onStepNext = async (e: React.MouseEvent) => {
		e.preventDefault();
		if (step === 1) {
			setHasAttemptedStep1(true);
			const valid = await trigger(["projectId", "title"]);
			if (valid && isStep1Valid) {
				const nextValues = { ...getValues(), projectId: currentProjectId };
				if (!isEditMode) {
					try {
						localStorage.setItem(
							TASK_DRAFT_KEY,
							JSON.stringify({
								isOpen: true,
								step: 2,
								values: nextValues,
								updatedAt: Date.now(),
							}),
						);
						api.post("/multistep/step1", nextValues).catch(() => {});
						api
							.post("/multistep", {
								step: 1,
								action: "step1",
								data: nextValues,
							})
							.catch(() => {});
					} catch {}
				}
				setStep(2);
			}
		} else if (step === 2) {
			setHasAttemptedStep2(true);
			const valid = await trigger([
				"priority",
				"assigneeId",
				"startDate",
				"dueDate",
			]);
			if (valid && isStep2Valid) {
				const nextValues = { ...getValues(), projectId: currentProjectId };
				if (!isEditMode) {
					try {
						localStorage.setItem(
							TASK_DRAFT_KEY,
							JSON.stringify({
								isOpen: true,
								step: 3,
								values: nextValues,
								updatedAt: Date.now(),
							}),
						);
						api.post("/multistep/step2", nextValues).catch(() => {});
						api
							.post("/multistep", {
								step: 2,
								action: "step2",
								data: nextValues,
							})
							.catch(() => {});
					} catch {}
				}
				setStep(3);
			}
		}
	};

	// Final Form Submission
	const onFormSubmit = (data: TaskFormValues) => {
		const currentTags = getValues("tags") || data.tags || [];
		const pendingTag = tagInput.trim().toLowerCase();
		const tags =
			pendingTag && !currentTags.includes(pendingTag)
				? [...currentTags, pendingTag]
				: currentTags;
		isClosingRef.current = true;
		try {
			localStorage.removeItem(TASK_DRAFT_KEY);
			api.delete("/multistep").catch(() => {});
		} catch {}

		onSubmit({
			title: data.title.trim(),
			description: (data.description || "").trim(),
			priority: data.priority,
			...(!isEditMode ? { status: "todo" as const } : {}),
			assigneeId: data.assigneeId,
			startDate: data.startDate
				? new Date(data.startDate).toISOString()
				: new Date().toISOString(),
			dueDate: new Date(data.dueDate).toISOString(),
			tags,
			projectId: currentProjectId,
		});
	};

	// Strict display condition: ONLY show validation if user has touched/typed the field OR attempted to advance step
	const showTitleError =
		(hasAttemptedStep1 ||
			(dirtyFields.title && touchedFields.title) ||
			(watchedValues.title?.length ?? 0) > 100) &&
		(Boolean(errors.title) || (watchedValues.title?.length ?? 0) > 100);
	const showProjectError = hasAttemptedStep1 && Boolean(errors.projectId);
	const showAssigneeError = hasAttemptedStep2 && Boolean(errors.assigneeId);
	const showStartDateError =
		(hasAttemptedStep2 || (dirtyFields.startDate && touchedFields.startDate)) &&
		Boolean(errors.startDate);
	const showDueDateError =
		(hasAttemptedStep2 || (dirtyFields.dueDate && touchedFields.dueDate)) &&
		Boolean(errors.dueDate);

	return (
		<div
			role="dialog"
			aria-modal="true"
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
				animation: "fadeIn 0.15s ease-out",
			}}
		>
			<style>{`
				.task-modal-card {
					background: var(--bg-surface);
					border: 1px solid var(--border-color);
					border-radius: 16px;
					padding: 22px 26px;
					max-width: 560px;
					width: 100%;
					max-height: 90vh;
					display: flex;
					flex-direction: column;
					box-shadow: 0 20px 45px rgba(15, 23, 42, 0.18);
					animation: scaleUp 0.18s ease-out;
					box-sizing: border-box;
				}
				.task-step-container {
					height: 330px;
					min-height: 330px;
					max-height: 330px;
					overflow-y: auto;
					overflow-x: hidden;
					padding: 2px 4px 2px 0;
					display: flex;
					flex-direction: column;
					gap: 12px;
				}
				@media (max-width: 540px) {
					.task-modal-card {
						padding: 16px 14px !important;
						max-height: 94vh !important;
						border-radius: 14px !important;
					}
					.task-step-container {
						height: 310px !important;
						min-height: 310px !important;
						max-height: 310px !important;
					}
					.task-step-label {
						display: none !important;
					}
					.task-priority-subtitle {
						display: none !important;
					}
				}
			`}</style>
			<div className="task-modal-card">
				{/* Header */}
				<div>
					<div
						style={{
							display: "flex",
							justifyContent: "space-between",
							alignItems: "flex-start",
						}}
					>
						<div>
							<h2
								style={{
									fontSize: "18px",
									fontWeight: 800,
									color: "var(--text-primary)",
									margin: 0,
								}}
							>
								{isEditMode ? "Edit Task: " : "Create Task in "}
								<span style={{ color: "#7c3aed" }}>
									{isEditMode
										? initialTask?.title || "Task"
										: currentProjectName}
								</span>
							</h2>
							<p
								style={{
									fontSize: "12.5px",
									color: "var(--text-muted)",
									margin: "4px 0 0 0",
								}}
							>
								{isEditMode
									? "Update task details, assignees, priorities, and tags"
									: "Multi-stage task creation with validated collaborators and auto-saved draft"}
							</p>
						</div>

						<button
							type="button"
							onClick={handleCloseModal}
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
								transition: "background 0.15s",
							}}
							aria-label="Close modal"
						>
							<X size={18} />
						</button>
					</div>

					{/* 3-Step Indicator Bar */}
					<div
						style={{
							display: "flex",
							alignItems: "center",
							justifyContent: "space-between",
							position: "relative",
							padding: "0 4px",
							marginTop: "16px",
							marginBottom: "16px",
						}}
					>
						{/* Background connecting track */}
						<div
							style={{
								position: "absolute",
								top: "14px",
								left: "24px",
								right: "24px",
								height: "2px",
								background: "var(--bg-muted)",
								zIndex: 1,
							}}
						>
							<div
								style={{
									height: "100%",
									background: "#7c3aed",
									width: step === 1 ? "0%" : step === 2 ? "50%" : "100%",
									transition: "width 0.25s ease-out",
								}}
							/>
						</div>

						{[
							{ num: 1, label: "Basic Info" },
							{ num: 2, label: "Details" },
							{ num: 3, label: "Tags & Review" },
						].map(({ num, label }) => {
							const isCurrent = step === num;
							const isPassed = step > num;
							return (
								<div
									key={num}
									style={{
										display: "flex",
										alignItems: "center",
										gap: "8px",
										zIndex: 2,
										background: "var(--bg-surface)",
										padding: "0 6px",
									}}
								>
									<div
										style={{
											width: "28px",
											height: "28px",
											borderRadius: "50%",
											background: isPassed
												? "#10b981"
												: isCurrent
													? "#7c3aed"
													: "var(--bg-surface)",
											border: isPassed
												? "2px solid #10b981"
												: isCurrent
													? "2px solid #7c3aed"
													: "2px solid var(--border-strong)",
											color:
												isPassed || isCurrent ? "#ffffff" : "var(--text-muted)",
											fontSize: "12px",
											fontWeight: 700,
											display: "flex",
											alignItems: "center",
											justifyContent: "center",
											boxShadow: isCurrent
												? "0 0 0 3px rgba(124, 58, 237, 0.15)"
												: "none",
											transition: "all 0.2s",
										}}
									>
										{isPassed ? <Check size={14} strokeWidth={3} /> : num}
									</div>
									<span
										className="task-step-label"
										style={{
											fontSize: "12.5px",
											fontWeight: isCurrent ? 700 : 500,
											color: isCurrent
												? "var(--text-primary)"
												: "var(--text-muted)",
										}}
									>
										{label}
									</span>
								</div>
							);
						})}
					</div>

					{/* Draft auto-restored banner */}
					{isDraftRestored && (
						<div
							style={{
								padding: "8px 12px",
								background: "var(--tint-green-bg)",
								border: "1px solid var(--tint-green-border)",
								borderRadius: "8px",
								display: "flex",
								alignItems: "center",
								justifyContent: "space-between",
								fontSize: "12px",
								color: "#15803d",
								marginBottom: "12px",
							}}
						>
							<div
								style={{ display: "flex", alignItems: "center", gap: "6px" }}
							>
								<RotateCcw size={13} />
								<span>Unsaved task draft restored from previous session.</span>
							</div>
							<button
								type="button"
								onClick={handleDiscardDraft}
								style={{
									background: "none",
									border: "none",
									color: "#dc2626",
									cursor: "pointer",
									fontWeight: 700,
									fontSize: "11px",
								}}
							>
								Discard
							</button>
						</div>
					)}
				</div>

				{/* Form Body */}
				<form
					onSubmit={handleSubmit(onFormSubmit)}
					style={{
						display: "flex",
						flexDirection: "column",
						gap: "12px",
						margin: 0,
					}}
				>
					{/* STEP 1: Basic Info */}
					{step === 1 && (
						<div className="task-step-container">
							{/* Target Project Dropdown or Project Context Banner */}
							{projects && projects.length > 0 ? (
								<div>
									<label
										htmlFor="task-project-select"
										style={{
											display: "block",
											fontSize: "12px",
											fontWeight: 700,
											color: "var(--text-secondary)",
											marginBottom: "6px",
										}}
									>
										Target Project *
									</label>
									<select
										id="task-project-select"
										{...register("projectId")}
										onChange={(e) => {
											const nextId = e.target.value;
											setValue("projectId", nextId, { shouldValidate: true });
											const nextProj = projects.find((p) => p.id === nextId);
											const nextMembers = allUsers
												? allUsers.filter((u) =>
														nextProj?.memberIds.includes(u.id),
													)
												: [];
											if (nextMembers.length > 0) {
												setValue("assigneeId", nextMembers[0].id, {
													shouldValidate: true,
												});
											}
										}}
										className="tf-input"
									>
										{projects.map((p) => (
											<option key={p.id} value={p.id}>
												{p.name} ({p.status} • {p.memberIds.length} members)
											</option>
										))}
									</select>
									<div style={{ minHeight: "18px", marginTop: "2px" }}>
										{showProjectError && (
											<span
												style={{
													fontSize: "11.5px",
													color: "#dc2626",
													display: "flex",
													alignItems: "center",
													gap: "4px",
													lineHeight: "16px",
												}}
											>
												<AlertCircle size={12} /> {errors.projectId?.message}
											</span>
										)}
									</div>
								</div>
							) : (
								<div
									style={{
										display: "flex",
										alignItems: "center",
										justifyContent: "space-between",
										padding: "10px 14px",
										background: "var(--bg-subtle)",
										border: "1px solid var(--border-color)",
										borderRadius: "10px",
									}}
								>
									<div
										style={{
											display: "flex",
											alignItems: "center",
											gap: "10px",
										}}
									>
										<div
											style={{
												width: "32px",
												height: "32px",
												borderRadius: "8px",
												background: "var(--tint-purple-bg)",
												color: "#7c3aed",
												display: "flex",
												alignItems: "center",
												justifyContent: "center",
											}}
										>
											<FolderKanban size={17} />
										</div>
										<div>
											<span
												style={{
													fontSize: "10.5px",
													color: "var(--text-muted)",
													fontWeight: 700,
													textTransform: "uppercase",
													letterSpacing: "0.04em",
													display: "block",
												}}
											>
												Target Project
											</span>
											<span
												style={{
													fontSize: "13.5px",
													fontWeight: 700,
													color: "var(--text-primary)",
												}}
											>
												{currentProjectName}
											</span>
										</div>
									</div>
									<span
										style={{
											fontSize: "11px",
											fontWeight: 700,
											color: "#0d9488",
											background: "var(--tint-teal-bg)",
											border: "1px solid var(--tint-teal-border)",
											padding: "2px 8px",
											borderRadius: "6px",
										}}
									>
										Active
									</span>
								</div>
							)}

							{isProjectDueDatePassed && (
								<div
									style={{
										padding: "10px 12px",
										borderRadius: "8px",
										background: "var(--tint-red-bg)",
										border: "1px solid var(--tint-red-border)",
										color: "var(--tint-red-text)",
										fontSize: "12px",
										fontWeight: 600,
										display: "flex",
										alignItems: "center",
										gap: "8px",
									}}
								>
									<AlertCircle size={15} style={{ flexShrink: 0 }} />
									<span>
										This project&apos;s due date ({projectDueDateStr}) has
										already passed. New tasks cannot be created under it.
									</span>
								</div>
							)}

							{/* Task Title */}
							<div>
								<label
									htmlFor="task-title"
									style={{
										display: "block",
										fontSize: "12px",
										fontWeight: 700,
										color: "var(--text-secondary)",
										marginBottom: "6px",
									}}
								>
									Task Title *
								</label>
								<input
									id="task-title"
									type="text"
									placeholder="e.g. Implement authentication API"
									{...register("title")}
									className="tf-input"
								/>
								<div style={{ minHeight: "18px", marginTop: "2px" }}>
									{showTitleError && (
										<span
											style={{
												fontSize: "11.5px",
												color: "#dc2626",
												display: "flex",
												alignItems: "center",
												gap: "4px",
												lineHeight: "16px",
											}}
										>
											<AlertCircle size={12} />{" "}
											{errors.title?.message ||
												((watchedValues.title?.length ?? 0) > 100
													? "Task title must be under 100 characters"
													: "")}
										</span>
									)}
								</div>
							</div>

							{/* Description */}
							<div>
								<div
									style={{
										display: "flex",
										justifyContent: "space-between",
										alignItems: "center",
										marginBottom: "6px",
									}}
								>
									<label
										htmlFor="task-desc"
										style={{
											fontSize: "12px",
											fontWeight: 700,
											color: "var(--text-secondary)",
										}}
									>
										Description (Optional)
									</label>
									<span
										style={{ fontSize: "11px", color: "var(--text-faint)" }}
									>
										{(watchedValues.description || "").length} characters
									</span>
								</div>
								<textarea
									id="task-desc"
									rows={4}
									placeholder="Describe acceptance criteria, deliverable requirements, or technical context..."
									{...register("description")}
									className="tf-input"
									style={{
										resize: "none",
										minHeight: "82px",
										height: "82px",
										lineHeight: 1.5,
										padding: "10px 12px",
									}}
								/>
							</div>
						</div>
					)}

					{/* STEP 2: Details */}
					{step === 2 && (
						<div className="task-step-container">
							{/* Priority Selection */}
							<div>
								<span
									style={{
										display: "block",
										fontSize: "12px",
										fontWeight: 700,
										color: "var(--text-secondary)",
										marginBottom: "8px",
									}}
								>
									Priority Level *
								</span>
								<div
									style={{
										display: "grid",
										gridTemplateColumns: "repeat(3, 1fr)",
										gap: "10px",
									}}
								>
									{(["low", "medium", "high"] as const).map((p) => {
										const isSelected = watchedValues.priority === p;
										const meta = {
											low: {
												label: "Low",
												color: "#16a34a",
												bg: "#f0fdf4",
												border: "#bbf7d0",
												desc: "Minor / backlog item",
											},
											medium: {
												label: "Medium",
												color: "#d97706",
												bg: "var(--tint-amber-bg)",
												border: "var(--tint-amber-border)",
												desc: "Standard workflow task",
											},
											high: {
												label: "High",
												color: "#dc2626",
												bg: "var(--tint-red-bg)",
												border: "var(--tint-red-border)",
												desc: "Urgent blocker / release",
											},
										}[p];

										return (
											<button
												key={p}
												type="button"
												onClick={() =>
													setValue("priority", p, {
														shouldValidate: true,
														shouldDirty: true,
													})
												}
												style={{
													border: isSelected
														? `2px solid ${meta.color}`
														: "1px solid var(--border-color)",
													background: isSelected
														? meta.bg
														: "var(--bg-surface)",
													borderRadius: "10px",
													padding: "8px 6px",
													textAlign: "center",
													cursor: "pointer",
													display: "flex",
													flexDirection: "column",
													alignItems: "center",
													gap: "2px",
													transition: "all 0.15s ease",
												}}
											>
												<span
													style={{
														fontSize: "13px",
														fontWeight: 700,
														color: isSelected
															? meta.color
															: "var(--text-secondary)",
													}}
												>
													{meta.label}
												</span>
												<span
													className="task-priority-subtitle"
													style={{
														fontSize: "10.5px",
														color: "var(--text-muted)",
													}}
												>
													{meta.desc}
												</span>
											</button>
										);
									})}
								</div>
							</div>

							{/* Assignee Selection */}
							<div>
								<label
									htmlFor="task-assignee"
									style={{
										display: "block",
										fontSize: "12px",
										fontWeight: 700,
										color: "var(--text-secondary)",
										marginBottom: "6px",
									}}
								>
									Assignee * (Project Collaborators)
								</label>

								{eligibleMembers.length === 0 ? (
									<div
										style={{
											padding: "10px 12px",
											background: "var(--tint-red-bg)",
											border: "1px solid var(--tint-red-border)",
											borderRadius: "8px",
											color: "#dc2626",
											fontSize: "12.5px",
										}}
									>
										No team members have been assigned to this project yet.
									</div>
								) : (
									<select
										id="task-assignee"
										{...register("assigneeId")}
										className="tf-input"
									>
										{eligibleMembers.map((m) => (
											<option key={m.id} value={m.id}>
												{m.name} ({m.role})
											</option>
										))}
									</select>
								)}
								<div style={{ minHeight: "18px", marginTop: "2px" }}>
									{showAssigneeError && (
										<span
											style={{
												fontSize: "11.5px",
												color: "#dc2626",
												display: "flex",
												alignItems: "center",
												gap: "4px",
												lineHeight: "16px",
											}}
										>
											<AlertCircle size={12} /> {errors.assigneeId?.message}
										</span>
									)}
								</div>
							</div>

							{/* Task Timeline: Start Date & Target Due Date */}
							<div>
								<span
									style={{
										display: "block",
										fontSize: "12px",
										fontWeight: 700,
										color: "var(--text-secondary)",
										marginBottom: "6px",
									}}
								>
									Task Timeline *
								</span>
								<div
									style={{
										display: "grid",
										gridTemplateColumns: "1fr 1fr",
										gap: "10px",
									}}
								>
									<div>
										<label
											htmlFor="task-start-date"
											style={{
												display: "block",
												fontSize: "11px",
												fontWeight: 600,
												color: "var(--text-muted)",
												marginBottom: "4px",
											}}
										>
											Start Date
										</label>
										<input
											id="task-start-date"
											type="date"
											min={
												!isEditMode &&
												projectStartDateStr &&
												projectStartDateStr > todayDateStr
													? projectStartDateStr
													: !isEditMode
														? todayDateStr
														: projectStartDateStr || undefined
											}
											max={projectDueDateStr || undefined}
											{...register("startDate")}
											className="tf-input"
											style={{ height: "38px", fontSize: "12.5px" }}
										/>
									</div>

									<div>
										<label
											htmlFor="task-due-date"
											style={{
												display: "block",
												fontSize: "11px",
												fontWeight: 600,
												color: "var(--text-muted)",
												marginBottom: "4px",
											}}
										>
											Target Due Date
										</label>
										<input
											id="task-due-date"
											type="date"
											min={
												watchedValues.startDate ||
												(projectStartDateStr &&
												projectStartDateStr > todayDateStr
													? projectStartDateStr
													: todayDateStr)
											}
											max={projectDueDateStr || undefined}
											{...register("dueDate")}
											className="tf-input"
											style={{ height: "38px", fontSize: "12.5px" }}
										/>
									</div>
								</div>
								{(projectStartDateStr || projectDueDateStr) && (
									<div
										style={{
											fontSize: "11px",
											color: "var(--text-muted)",
											marginTop: "4px",
										}}
									>
										Project window: {projectStartDateStr || "Any"} →{" "}
										{projectDueDateStr || "Any"}
									</div>
								)}
								<div style={{ minHeight: "18px", marginTop: "2px" }}>
									{(showDueDateError ||
										showStartDateError ||
										taskDateRangeError) && (
										<span
											style={{
												fontSize: "11.5px",
												color: "#dc2626",
												display: "flex",
												alignItems: "center",
												gap: "4px",
												lineHeight: "16px",
											}}
										>
											<AlertCircle size={12} />{" "}
											{taskDateRangeError ||
												errors.dueDate?.message ||
												errors.startDate?.message}
										</span>
									)}
								</div>
							</div>
						</div>
					)}

					{/* STEP 3: Tags & Review */}
					{step === 3 && (
						<div className="task-step-container">
							{/* Tags Input & Chips */}
							<div>
								<label
									htmlFor="task-tag-input"
									style={{
										display: "block",
										fontSize: "12px",
										fontWeight: 700,
										color: "var(--text-secondary)",
										marginBottom: "6px",
									}}
								>
									Categorization Tags
								</label>
								<div
									style={{ display: "flex", gap: "8px", marginBottom: "6px" }}
								>
									<input
										id="task-tag-input"
										type="text"
										placeholder="Add tag (e.g. backend, ui, api)..."
										value={tagInput}
										onChange={(e) => setTagInput(e.target.value)}
										onKeyDown={(e) => {
											if (e.key === "Enter") {
												e.preventDefault();
												handleAddTag();
											}
										}}
										className="tf-input"
										style={{ flex: 1 }}
									/>
									<button
										type="button"
										onClick={handleAddTag}
										className="btn-secondary"
										style={{ padding: "0 14px", height: "38px" }}
									>
										Add
									</button>
								</div>

								{/* Quick suggestions */}
								<div
									style={{
										display: "flex",
										alignItems: "center",
										gap: "6px",
										flexWrap: "wrap",
										marginBottom: "6px",
									}}
								>
									<span
										style={{
											fontSize: "11px",
											color: "var(--text-muted)",
											fontWeight: 600,
										}}
									>
										Quick Add:
									</span>
									{["feature", "bug", "ui", "backend", "api", "docs"].map(
										(suggested) => {
											const hasTag = (watchedValues.tags || []).includes(
												suggested,
											);
											if (hasTag) return null;
											return (
												<button
													key={suggested}
													type="button"
													onClick={() => handleQuickAddTag(suggested)}
													style={{
														fontSize: "10.5px",
														background: "var(--bg-muted)",
														color: "var(--text-label)",
														border: "1px dashed #cbd5e1",
														borderRadius: "4px",
														padding: "1px 6px",
														cursor: "pointer",
													}}
												>
													+ {suggested}
												</button>
											);
										},
									)}
								</div>

								{/* Tag badges - fixed height box */}
								<div
									style={{
										display: "flex",
										flexWrap: "wrap",
										gap: "5px",
										height: "46px",
										minHeight: "46px",
										maxHeight: "46px",
										overflowY: "auto",
										padding: "2px 0",
										boxSizing: "border-box",
									}}
								>
									{(watchedValues.tags || []).length === 0 ? (
										<span
											style={{
												fontSize: "11px",
												color: "var(--text-faint)",
												fontStyle: "italic",
												alignSelf: "center",
											}}
										>
											No tags added yet
										</span>
									) : (
										(watchedValues.tags || []).map((t) => (
											<span
												key={t}
												style={{
													display: "inline-flex",
													alignItems: "center",
													gap: "4px",
													background: "var(--tint-purple-bg)",
													border: "1px solid var(--tint-purple-border)",
													color: "#6d28d9",
													fontSize: "11px",
													padding: "2px 7px",
													borderRadius: "6px",
													fontWeight: 600,
													maxWidth: "100%",
													height: "22px",
													boxSizing: "border-box",
												}}
											>
												<Tag size={10} style={{ flexShrink: 0 }} />
												<span
													style={{
														overflow: "hidden",
														textOverflow: "ellipsis",
														whiteSpace: "nowrap",
														maxWidth: "140px",
													}}
													title={t}
												>
													{t}
												</span>
												<button
													type="button"
													onClick={() => handleRemoveTag(t)}
													style={{
														background: "none",
														border: "none",
														padding: 0,
														marginLeft: "2px",
														cursor: "pointer",
														display: "flex",
														alignItems: "center",
														color: "#7c3aed",
														flexShrink: 0,
													}}
													aria-label={`Remove tag ${t}`}
												>
													<X size={11} />
												</button>
											</span>
										))
									)}
								</div>
							</div>

							{/* Summary Confirmation Card */}
							<div
								style={{
									padding: "10px 14px",
									background: "var(--bg-subtle)",
									border: "1px solid var(--border-color)",
									borderRadius: "10px",
									display: "flex",
									flexDirection: "column",
									gap: "6px",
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
											fontSize: "10.5px",
											fontWeight: 700,
											textTransform: "uppercase",
											color: "var(--text-muted)",
											letterSpacing: "0.05em",
										}}
									>
										Configuration Summary
									</span>
								</div>

								<div
									style={{
										fontSize: "13.5px",
										fontWeight: 700,
										color: "var(--text-primary)",
										whiteSpace: "nowrap",
										overflow: "hidden",
										textOverflow: "ellipsis",
									}}
								>
									{watchedValues.title || "Untitled Task"}
								</div>

								<div
									style={{
										display: "flex",
										alignItems: "center",
										gap: "12px",
										flexWrap: "wrap",
										fontSize: "11.5px",
										marginTop: "1px",
									}}
								>
									<div
										style={{
											display: "flex",
											alignItems: "center",
											gap: "5px",
										}}
									>
										<span style={{ color: "var(--text-muted)" }}>
											Priority:
										</span>
										<Badge
											label={watchedValues.priority || "medium"}
											color={watchedValues.priority || "medium"}
										/>
									</div>

									<div
										style={{
											display: "flex",
											alignItems: "center",
											gap: "5px",
										}}
									>
										<UserIcon size={12} color="#64748b" />
										<span style={{ color: "var(--text-muted)" }}>
											Assignee:
										</span>
										<Avatar
											name={selectedAssignee?.name || "Assignee"}
											size={16}
										/>
										<span
											style={{ fontWeight: 600, color: "var(--text-primary)" }}
										>
											{selectedAssignee?.name || "Assignee"}
										</span>
									</div>

									<div
										style={{
											display: "flex",
											alignItems: "center",
											gap: "5px",
										}}
									>
										<Calendar size={12} color="#64748b" />
										<span style={{ color: "var(--text-muted)" }}>
											Timeline:
										</span>
										<span
											style={{ fontWeight: 600, color: "var(--text-primary)" }}
										>
											{watchedValues.startDate} → {watchedValues.dueDate}
										</span>
									</div>
								</div>
							</div>
						</div>
					)}

					{/* Modal Footer Controls */}
					<div
						style={{
							display: "flex",
							justifyContent: "space-between",
							alignItems: "center",
							marginTop: "14px",
							paddingTop: "14px",
							borderTop: "1px solid var(--border-subtle)",
						}}
					>
						{step > 1 ? (
							<button
								type="button"
								onClick={() => setStep((s) => (s - 1) as 1 | 2)}
								className="btn-secondary"
								style={{
									display: "inline-flex",
									alignItems: "center",
									gap: "6px",
								}}
							>
								<ArrowLeft size={14} /> Back
							</button>
						) : (
							<div />
						)}

						<div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
							{step < 3 ? (
								<button
									type="button"
									onClick={onStepNext}
									disabled={step === 1 ? !isStep1Valid : !isStep2Valid}
									className="btn-primary"
									style={{
										display: "inline-flex",
										alignItems: "center",
										gap: "6px",
										opacity: (step === 1 ? !isStep1Valid : !isStep2Valid)
											? 0.6
											: 1,
										cursor: (step === 1 ? !isStep1Valid : !isStep2Valid)
											? "not-allowed"
											: "pointer",
									}}
								>
									Next <ArrowRight size={14} />
								</button>
							) : (
								<button
									type="submit"
									disabled={isPending || !isReviewValid}
									className="btn-primary"
									style={{
										display: "inline-flex",
										alignItems: "center",
										gap: "6px",
										opacity: isPending || !isReviewValid ? 0.6 : 1,
										cursor:
											isPending || !isReviewValid ? "not-allowed" : "pointer",
									}}
								>
									{isPending
										? isEditMode
											? "Saving…"
											: "Creating…"
										: isEditMode
											? "Save Changes"
											: "Create Task"}
								</button>
							)}
						</div>
					</div>
				</form>
			</div>
		</div>
	);
}
