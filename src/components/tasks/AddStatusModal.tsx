import {
	AlertCircle,
	AlertTriangle,
	Check,
	Lock,
	Plus,
	Trash2,
	X,
} from "lucide-react";
import type React from "react";
import { useEffect, useMemo, useState } from "react";
import ConfirmModal from "@/components/common/ConfirmModal";
import {
	useCreateStatus,
	useDeleteStatus,
	useStatuses,
} from "@/hooks/statuses";
import { useTasks } from "@/hooks/tasks";
import { toast } from "@/lib/toast";
import type { TaskStatusConfig } from "@/types/status";

interface AddStatusModalProps {
	isOpen: boolean;
	projectId: string;
	onClose: () => void;
}

interface PredefinedStatusOption {
	slug: string;
	label: string;
	color: string;
	description: string;
}

const PREDEFINED_STATUS_OPTIONS: PredefinedStatusOption[] = [
	{
		slug: "qa-testing",
		label: "QA & Testing",
		color: "#0284c7",
		description: "Undergoing QA or test validation",
	},
	{
		slug: "backlog",
		label: "Backlog",
		color: "var(--text-label)",
		description: "Queued for future sprint cycles",
	},
	{
		slug: "blocked",
		label: "Blocked",
		color: "#e11d48",
		description: "Impasse requiring external unblocking",
	},
	{
		slug: "ready-for-deploy",
		label: "Ready for Deploy",
		color: "#0d9488",
		description: "Verified changes staged for production rollout",
	},
	{
		slug: "on-hold",
		label: "On Hold",
		color: "#ea580c",
		description: "Temporarily paused initiatives",
	},
];

const PRESET_COLORS = [
	{ name: "Purple", hex: "#8b5cf6" },
	{ name: "Indigo", hex: "#6366f1" },
	{ name: "Blue", hex: "#0284c7" },
	{ name: "Teal", hex: "#0d9488" },
	{ name: "Amber", hex: "#f59e0b" },
	{ name: "Orange", hex: "#ea580c" },
	{ name: "Rose", hex: "#e11d48" },
	{ name: "Slate", hex: "#475569" },
];

const CUSTOM_STATUS = "__custom__";

export default function AddStatusModal({
	isOpen,
	projectId,
	onClose,
}: AddStatusModalProps) {
	const { statuses } = useStatuses(projectId);

	const { tasks = [] } = useTasks();
	const createStatusMutation = useCreateStatus(projectId);
	const deleteStatusMutation = useDeleteStatus(projectId);

	// Filter available predefined statuses that aren't already configured
	const availableOptions = useMemo(() => {
		return PREDEFINED_STATUS_OPTIONS.filter((opt) => {
			return !statuses.some(
				(s) =>
					s.id.toLowerCase() === opt.slug.toLowerCase() ||
					s.label.toLowerCase() === opt.label.toLowerCase(),
			);
		});
	}, [statuses]);

	const firstOption = availableOptions[0];

	const [selectedSlug, setSelectedSlug] = useState<string>("");
	const [customLabel, setCustomLabel] = useState("");
	const [selectedColor, setSelectedColor] = useState(PRESET_COLORS[0].hex);
	const [error, setError] = useState<string | null>(null);

	// Status Deletion State
	const [statusToDelete, setStatusToDelete] = useState<TaskStatusConfig | null>(
		null,
	);
	const [deleteError, setDeleteError] = useState<string | null>(null);

	// Close on Escape key
	useEffect(() => {
		if (!isOpen) return;
		const handleKeyDown = (e: KeyboardEvent) => {
			if (
				e.key === "Escape" &&
				!createStatusMutation.isPending &&
				!deleteStatusMutation.isPending
			) {
				onClose();
			}
		};
		window.addEventListener("keydown", handleKeyDown);
		return () => window.removeEventListener("keydown", handleKeyDown);
	}, [
		isOpen,
		createStatusMutation.isPending,
		deleteStatusMutation.isPending,
		onClose,
	]);

	// Reset state when opening or when available options change
	useEffect(() => {
		if (isOpen) {
			if (firstOption) {
				setSelectedSlug(firstOption.slug);
				setSelectedColor(firstOption.color);
			} else {
				setSelectedSlug(CUSTOM_STATUS);
				setSelectedColor(PRESET_COLORS[0].hex);
			}
			setCustomLabel("");
			setError(null);
			setStatusToDelete(null);
			setDeleteError(null);
		}
	}, [isOpen, firstOption]);

	if (!isOpen) return null;

	const isLimitReached = statuses.length >= 5;
	const selectedPreset = PREDEFINED_STATUS_OPTIONS.find(
		(option) => option.slug === selectedSlug,
	);
	const customSlug = customLabel
		.trim()
		.toLowerCase()
		.replace(/[^a-z0-9]+/g, "-")
		.replace(/^-+|-+$/g, "")
		.slice(0, 50);
	const canSubmit =
		selectedSlug === CUSTOM_STATUS
			? customLabel.trim().length >= 2 && customSlug.length >= 2
			: Boolean(selectedPreset);

	const handleSubmit = (e: React.FormEvent) => {
		e.preventDefault();
		if (isLimitReached) {
			setError("Maximum limit of 5 statuses reached.");
			return;
		}
		const label =
			selectedSlug === CUSTOM_STATUS
				? customLabel.trim()
				: selectedPreset?.label;
		const slug =
			selectedSlug === CUSTOM_STATUS ? customSlug : selectedPreset?.slug;
		if (!label || !slug) {
			setError("Select a preset status or enter a valid custom status name.");
			return;
		}

		createStatusMutation.mutate(
			{ slug, label, color: selectedColor },
			{
				onSuccess: () => {
					setError(null);
					toast.success(`Workflow status "${label}" created`);
					onClose();
				},
				onError: (err: any) => {
					const msg =
						err?.response?.data?.message ||
						err?.response?.data?.detail ||
						(err instanceof Error
							? err.message
							: "Failed to create task status.");
					setError(msg);
				},
			},
		);
	};

	const handleDeleteStatusConfirm = () => {
		if (!statusToDelete) return;
		const tasksInStatus = tasks.filter((t) => t.status === statusToDelete.id);

		deleteStatusMutation.mutate(statusToDelete.id, {
			onSuccess: () => {
				toast.success(
					tasksInStatus.length > 0
						? `Status "${statusToDelete.label}" deleted. ${tasksInStatus.length} task(s) moved to To Do.`
						: `Workflow status "${statusToDelete.label}" deleted`,
				);
				setStatusToDelete(null);
				setDeleteError(null);
			},
			onError: (err: any) => {
				setDeleteError(
					err?.response?.data?.message ||
						err?.message ||
						"Failed to delete status.",
				);
			},
		});
	};

	return (
		<>
			<div
				role="dialog"
				aria-modal="true"
				aria-labelledby="add-status-title"
				style={{
					position: "fixed",
					inset: 0,
					zIndex: 9999,
					display: "flex",
					alignItems: "center",
					justifyContent: "center",
					background: "var(--bg-overlay)",
					backdropFilter: "blur(4px)",
					padding: "16px",
				}}
				onKeyDown={(e) => {
					if (
						e.key === "Escape" &&
						!createStatusMutation.isPending &&
						!deleteStatusMutation.isPending
					) {
						onClose();
					}
				}}
			>
				<div
					style={{
						background: "var(--bg-surface)",
						borderRadius: "14px",
						width: "100%",
						maxWidth: "460px",
						boxShadow:
							"0 20px 25px -5px rgba(0, 0, 0, 0.1), 0 8px 10px -6px rgba(0, 0, 0, 0.05)",
						border: "1px solid var(--border-color)",
						overflow: "hidden",
						display: "flex",
						flexDirection: "column",
						position: "relative",
						animation: "scaleUp 0.15s ease-out",
						maxHeight: "90vh",
					}}
				>
					{/* Top Bar */}
					<div
						style={{
							padding: "16px 20px 14px 20px",
							borderBottom: "1px solid var(--border-subtle)",
							display: "flex",
							alignItems: "center",
							justifyContent: "space-between",
						}}
					>
						<div>
							<h3
								id="add-status-title"
								style={{
									fontSize: "16px",
									fontWeight: 700,
									color: "var(--text-primary)",
									margin: 0,
								}}
							>
								Workflow Statuses
							</h3>
							<p
								style={{
									margin: "2px 0 0 0",
									fontSize: "12px",
									color: "var(--text-muted)",
								}}
							>
								Pipeline capacity: {statuses.length}/5 columns configured
							</p>
						</div>

						<button
							type="button"
							onClick={onClose}
							disabled={
								createStatusMutation.isPending || deleteStatusMutation.isPending
							}
							style={{
								background: "none",
								border: "none",
								color: "var(--text-faint)",
								cursor: "pointer",
								padding: "4px",
								borderRadius: "6px",
								display: "flex",
								alignItems: "center",
							}}
						>
							<X size={18} />
						</button>
					</div>

					<div
						style={{
							padding: "16px 20px",
							overflowY: "auto",
							display: "flex",
							flexDirection: "column",
							gap: "14px",
						}}
					>
						{/* Current Statuses List */}
						<div>
							<span
								style={{
									display: "block",
									fontSize: "11.5px",
									fontWeight: 700,
									color: "var(--text-muted)",
									textTransform: "uppercase",
									letterSpacing: "0.04em",
									marginBottom: "8px",
								}}
							>
								Active Workflow Columns ({statuses.length}/5)
							</span>

							<div
								style={{
									display: "flex",
									flexDirection: "column",
									gap: "6px",
									maxHeight: "135px",
									overflowY: "auto",
								}}
							>
								{statuses.map((s) => {
									const tasksInCol = tasks.filter(
										(t) => t.status === s.id,
									).length;
									return (
										<div
											key={s.id}
											style={{
												display: "flex",
												alignItems: "center",
												justifyContent: "space-between",
												padding: "7px 12px",
												background: "var(--bg-subtle)",
												border: "1px solid var(--border-color)",
												borderRadius: "8px",
											}}
										>
											<div
												style={{
													display: "flex",
													alignItems: "center",
													gap: "9px",
												}}
											>
												<span
													style={{
														width: "10px",
														height: "10px",
														borderRadius: "50%",
														background: s.color || "#8b5cf6",
														flexShrink: 0,
													}}
												/>
												<span
													style={{
														fontSize: "13px",
														fontWeight: 600,
														color: "var(--text-primary)",
													}}
												>
													{s.label}
												</span>
												<span
													style={{
														fontSize: "11px",
														color: "var(--text-muted)",
													}}
												>
													({tasksInCol} {tasksInCol === 1 ? "task" : "tasks"})
												</span>
											</div>

											<div>
												{s.isDefault ? (
													<span
														style={{
															fontSize: "10.5px",
															fontWeight: 600,
															color: "var(--text-muted)",
															background: "var(--border-color)",
															padding: "2px 8px",
															borderRadius: "4px",
															display: "inline-flex",
															alignItems: "center",
															gap: "4px",
														}}
													>
														<Lock size={10} /> Default
													</span>
												) : (
													<button
														type="button"
														onClick={() => {
															setDeleteError(null);
															setStatusToDelete(s);
														}}
														title={`Delete "${s.label}" status`}
														style={{
															background: "var(--tint-red-bg)",
															border: "1px solid var(--tint-red-border)",
															color: "#dc2626",
															fontSize: "11px",
															fontWeight: 600,
															borderRadius: "6px",
															padding: "3px 8px",
															cursor: "pointer",
															display: "inline-flex",
															alignItems: "center",
															gap: "4px",
															transition: "all 0.15s ease",
														}}
													>
														<Trash2 size={12} />
														<span>Delete</span>
													</button>
												)}
											</div>
										</div>
									);
								})}
							</div>
						</div>

						{/* Add New Status Section */}
						{isLimitReached ? (
							<div
								style={{
									padding: "12px",
									background: "var(--bg-subtle)",
									border: "1px dashed #cbd5e1",
									borderRadius: "8px",
									fontSize: "12px",
									color: "var(--text-muted)",
									textAlign: "center",
									lineHeight: 1.4,
								}}
							>
								<strong>Maximum capacity reached (5/5).</strong> Delete a custom
								status column above to create a new one.
							</div>
						) : (
							<form
								onSubmit={handleSubmit}
								style={{
									borderTop: "1px solid var(--border-subtle)",
									paddingTop: "12px",
									display: "flex",
									flexDirection: "column",
									gap: "10px",
								}}
							>
								<span
									style={{
										display: "block",
										fontSize: "11.5px",
										fontWeight: 700,
										color: "var(--text-muted)",
										textTransform: "uppercase",
										letterSpacing: "0.04em",
									}}
								>
									Add New Custom Status
								</span>

								<div>
									<label
										htmlFor="status-dropdown-select"
										style={{
											display: "block",
											fontSize: "12px",
											fontWeight: 600,
											color: "var(--text-secondary)",
											marginBottom: "4px",
										}}
									>
										Status Type
									</label>
									<select
										id="status-dropdown-select"
										value={selectedSlug}
										onChange={(e) => {
											const value = e.target.value;
											setSelectedSlug(value);
											const option = PREDEFINED_STATUS_OPTIONS.find(
												(item) => item.slug === value,
											);
											if (option) setSelectedColor(option.color);
											if (error) setError(null);
										}}
										disabled={createStatusMutation.isPending}
										className="tf-input"
										style={{
											height: "38px",
											fontSize: "13px",
											width: "100%",
											background: "var(--bg-surface)",
											cursor: "pointer",
										}}
									>
										{availableOptions.map((option) => (
											<option key={option.slug} value={option.slug}>
												{option.label} — {option.description}
											</option>
										))}
										<option value={CUSTOM_STATUS}>Custom status…</option>
									</select>
									{selectedSlug === CUSTOM_STATUS && (
										<div style={{ marginTop: "8px" }}>
											<label
												htmlFor="custom-status-label"
												style={{
													display: "block",
													fontSize: "12px",
													fontWeight: 600,
													color: "var(--text-secondary)",
													marginBottom: "4px",
												}}
											>
												Custom status name
											</label>
											<input
												id="custom-status-label"
												value={customLabel}
												onChange={(event) => {
													setCustomLabel(event.target.value);
													if (error) setError(null);
												}}
												maxLength={80}
												disabled={createStatusMutation.isPending}
												placeholder="e.g. Ready for Review"
												className="tf-input"
												style={{ width: "100%", height: "38px" }}
											/>
										</div>
									)}
									{/* Reserved slot to prevent form growth */}
									<div style={{ minHeight: "18px", marginTop: "2px" }}>
										{error ? (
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
												<AlertCircle size={12} /> {error}
											</span>
										) : null}
									</div>
								</div>

								<div>
									<span
										style={{
											display: "block",
											fontSize: "12px",
											fontWeight: 600,
											color: "var(--text-secondary)",
											marginBottom: "6px",
										}}
									>
										Color Theme
									</span>
									<div
										style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}
									>
										{PRESET_COLORS.map((c) => {
											const isSelected = selectedColor === c.hex;
											return (
												<button
													key={c.hex}
													type="button"
													onClick={() => setSelectedColor(c.hex)}
													title={c.name}
													style={{
														width: "28px",
														height: "28px",
														borderRadius: "50%",
														background: c.hex,
														border: isSelected
															? "2px solid var(--text-primary)"
															: "2px solid transparent",
														boxShadow: isSelected
															? `0 0 0 2px ${c.hex}`
															: "none",
														cursor: "pointer",
														display: "flex",
														alignItems: "center",
														justifyContent: "center",
														color: "#ffffff",
														transition: "transform 0.1s ease",
														transform: isSelected ? "scale(1.1)" : "scale(1)",
													}}
												>
													{isSelected && <Check size={14} strokeWidth={3} />}
												</button>
											);
										})}
									</div>
								</div>

								<div
									style={{
										display: "flex",
										justifyContent: "flex-end",
										marginTop: "4px",
									}}
								>
									<button
										type="submit"
										disabled={!canSubmit || createStatusMutation.isPending}
										className="btn-primary"
										style={{
											padding: "7px 16px",
											fontSize: "13px",
											fontWeight: 600,
											borderRadius: "7px",
											cursor: !canSubmit ? "not-allowed" : "pointer",
											opacity: !canSubmit ? 0.6 : 1,
											display: "inline-flex",
											alignItems: "center",
											gap: "6px",
										}}
									>
										<Plus size={14} />
										<span>
											{createStatusMutation.isPending
												? "Adding…"
												: "Add Column"}
										</span>
									</button>
								</div>
							</form>
						)}
					</div>
				</div>
			</div>

			{/* Status Deletion Confirmation Modal */}
			{statusToDelete &&
				(() => {
					const tasksInCol = tasks.filter(
						(t) => t.status === statusToDelete.id,
					);
					const hasTasks = tasksInCol.length > 0;

					return (
						<ConfirmModal
							isOpen={Boolean(statusToDelete)}
							title="Delete Workflow Status"
							subtitle="Remove status column from project workflows"
							variant="danger"
							confirmText={
								hasTasks ? "Delete & Move Tasks to To Do" : "Delete Status"
							}
							cancelText="Cancel"
							isLoading={deleteStatusMutation.isPending}
							onConfirm={handleDeleteStatusConfirm}
							onClose={() => {
								setStatusToDelete(null);
								setDeleteError(null);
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
												background: statusToDelete.color,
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
											{statusToDelete.label}
										</span>
									</div>

									{hasTasks ? (
										<div
											style={{
												display: "flex",
												alignItems: "flex-start",
												gap: "10px",
												padding: "12px 14px",
												background: "var(--tint-amber-bg)",
												border: "1px solid var(--tint-amber-border)",
												borderRadius: "10px",
												color: "#92400e",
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
												{tasksInCol.length === 1 ? "is" : "are"}{" "}
												<strong>
													{tasksInCol.length}{" "}
													{tasksInCol.length === 1 ? "task" : "tasks"}
												</strong>{" "}
												currently in this column. Deleting this status will
												automatically move{" "}
												{tasksInCol.length === 1 ? "it" : "them"} to the{" "}
												<strong>To Do</strong> section.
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
												color: "#92400e",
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
												Are you sure you want to permanently delete this custom
												status column? This action cannot be undone.
											</div>
										</div>
									)}

									{deleteError && (
										<div
											style={{
												display: "flex",
												alignItems: "flex-start",
												gap: "8px",
												padding: "10px 12px",
												background: "var(--tint-red-bg)",
												border: "1px solid var(--tint-red-border)",
												borderRadius: "8px",
												color: "var(--tint-red-text)",
												fontSize: "12.5px",
											}}
										>
											<AlertCircle
												size={15}
												style={{ flexShrink: 0, marginTop: "2px" }}
											/>
											<span>{deleteError}</span>
										</div>
									)}
								</div>
							}
						/>
					);
				})()}
		</>
	);
}
