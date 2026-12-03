import { zodResolver } from "@hookform/resolvers/zod";
import {
	AlertCircle,
	Calendar,
	CheckCircle2,
	Clock,
	Edit3,
	Lock,
	Mail,
	RotateCcw,
	Search,
	Send,
	Trash2,
	UserPlus,
	X,
} from "lucide-react";
import type { GetServerSideProps } from "next";
import { getServerSession } from "next-auth/next";
import { useSession } from "next-auth/react";
import { type FocusEvent, type MouseEvent, useEffect, useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { z } from "zod";
import ConfirmModal from "@/components/common/ConfirmModal";
import { Avatar, PageLoader } from "@/components/layouts/AppLayout";
import { useTasks } from "@/hooks/tasks";
import { useDebouncedValue } from "@/hooks/useDebouncedValue";
import {
	useDeleteUser,
	useInviteMember,
	useResendInvite,
	useUpdateUser,
	useUser,
	useUsersPage,
} from "@/hooks/users";
import { authOptions } from "@/lib/auth";
import { toast } from "@/lib/toast";
import type { User, UserRole } from "@/types/user";

const inviteMemberSchema = z.object({
	name: z
		.string()
		.trim()
		.min(2, "Full name must be at least 2 characters")
		.max(60, "Full name is too long"),
	email: z
		.string()
		.trim()
		.min(1, "Email address is required")
		.email("Please enter a valid email address"),
	role: z.literal("member"),
});

type InviteMemberFormData = z.infer<typeof inviteMemberSchema>;
const MEMBERS_PER_PAGE = 5;

export default function AdminMembers() {
	const [searchQuery, setSearchQuery] = useState("");
	const [currentPage, setCurrentPage] = useState(0);
	const debouncedSearchQuery = useDebouncedValue(searchQuery, 500);
	const [showInviteModal, setShowInviteModal] = useState(false);
	const [showRemovedMembers, setShowRemovedMembers] = useState(false);
	const [resendingEmail, setResendingEmail] = useState<string | null>(null);

	const {
		register: registerInvite,
		handleSubmit: handleInviteSubmit,
		reset: resetInviteForm,
		control: inviteControl,
		formState: { errors: inviteErrors, isValid: isInviteValid },
	} = useForm<InviteMemberFormData>({
		resolver: zodResolver(inviteMemberSchema),
		mode: "onChange",
		defaultValues: {
			name: "",
			email: "",
			role: "member",
		},
	});

	const watchedInviteEmail = (
		useWatch({
			control: inviteControl,
			name: "email",
		}) || ""
	)
		.trim()
		.toLowerCase();
	const debouncedInviteEmail = useDebouncedValue(watchedInviteEmail, 300);
	const {
		users: memberUsers = [],
		pagination: membersPagination,
		isLoading: uLoading,
	} = useUsersPage({
		isDeleted: showRemovedMembers,
		limit: MEMBERS_PER_PAGE,
		offset: currentPage * MEMBERS_PER_PAGE,
		role: "member",
		search: debouncedSearchQuery.trim() || undefined,
	});
	const duplicateCheck = useUsersPage({
		limit: 100,
		offset: 0,
		role: "member",
		search: debouncedInviteEmail || undefined,
		enabled: showInviteModal && debouncedInviteEmail.length > 0,
	});

	// Custom hooks powered by Axios
	const { tasks = [], isLoading: tLoading } = useTasks();
	const { data: session } = useSession();
	const inviteMutation = useInviteMember();
	const resendInviteMutation = useResendInvite();
	const updateUserMutation = useUpdateUser();
	const deleteUserMutation = useDeleteUser();

	const [editingUser, setEditingUser] = useState<User | null>(null);
	const [deletingUser, setDeletingUser] = useState<User | null>(null);
	const [restoringUser, setRestoringUser] = useState<User | null>(null);
	const [permanentlyDeletingUser, setPermanentlyDeletingUser] =
		useState<User | null>(null);
	const [editName, setEditName] = useState("");
	const [editEmail, setEditEmail] = useState("");

	const openEditUser = (user: User) => {
		setEditingUser(user);
		setEditName(user.name);
		setEditEmail(user.email);
	};

	const handleUpdateUser = (e: React.FormEvent) => {
		e.preventDefault();
		if (!editingUser) return;
		if (!editName.trim() || !editEmail.trim()) {
			toast.error("Name and email are required");
			return;
		}
		updateUserMutation.mutate(
			{
				id: editingUser.id,
				name: editName.trim(),
				email: editEmail.trim(),
				role: "member",
			},
			{
				onSuccess: () => {
					toast.success(`Member "${editName.trim()}" updated successfully`);
					handleCloseEditUser();
				},
				onError: () => {
					toast.error("Failed to update member");
				},
			},
		);
	};

	const handleConfirmDelete = () => {
		if (!deletingUser) return;
		if (deletingUser.role === "admin") {
			toast.error(
				"Administrator accounts cannot be removed from member directory",
			);
			setDeletingUser(null);
			return;
		}
		deleteUserMutation.mutate(deletingUser.id, {
			onSuccess: () => {
				toast.success(`Member "${deletingUser.name}" removed from workspace`);
				setDeletingUser(null);
			},
			onError: (err: unknown) => {
				const e = err as {
					response?: { data?: { message?: string; detail?: string } };
					message?: string;
				};
				toast.error(
					e?.response?.data?.message ||
						e?.response?.data?.detail ||
						e?.message ||
						"Failed to delete user",
				);
			},
		});
	};

	const handleConfirmRestoreMember = () => {
		if (!restoringUser) return;
		updateUserMutation.mutate(
			{ id: restoringUser.id, isDeleted: false, status: "active" },
			{
				onSuccess: () => {
					toast.success(`Member "${restoringUser.name}" restored`);
					setRestoringUser(null);
				},
				onError: () => {
					toast.error("Failed to restore member");
					setRestoringUser(null);
				},
			},
		);
	};

	const handleConfirmPermanentDeleteMember = () => {
		if (!permanentlyDeletingUser) return;
		deleteUserMutation.mutate(
			{ id: permanentlyDeletingUser.id, permanent: true },
			{
				onSuccess: () => {
					toast.success(
						`Member "${permanentlyDeletingUser.name}" permanently deleted`,
					);
					setPermanentlyDeletingUser(null);
				},
				onError: (error) => {
					toast.error(
						error instanceof Error
							? error.message
							: "Failed to permanently delete member",
						"Deletion Failed",
					);
				},
			},
		);
	};

	const safeTasks = Array.isArray(tasks) ? tasks : [];

	const isDuplicateEmail = Boolean(
		watchedInviteEmail &&
			duplicateCheck.users.some(
				(u) => (u?.email || "").trim().toLowerCase() === watchedInviteEmail,
			),
	);
	const isCheckingDuplicate =
		debouncedInviteEmail !== watchedInviteEmail || duplicateCheck.isFetching;

	const totalMembers = membersPagination?.total ?? 0;
	const pageCount = Math.ceil(totalMembers / MEMBERS_PER_PAGE);
	const visibleUsers = memberUsers;

	useEffect(() => {
		if (!membersPagination) return;

		// Keep the selected page valid when filtering or mutations reduce the result count.
		// eslint-disable-next-line react-hooks/set-state-in-effect
		setCurrentPage((page) => Math.min(page, Math.max(0, pageCount - 1)));
	}, [membersPagination, pageCount]);

	if ((uLoading && !debouncedSearchQuery) || tLoading) {
		return <PageLoader />;
	}

	const handleCloseInviteModal = () => {
		setShowInviteModal(false);
		resetInviteForm({
			name: "",
			email: "",
			role: "member",
		});
		inviteMutation.reset();
	};

	const handleCloseEditUser = () => {
		setEditingUser(null);
		setEditName("");
		setEditEmail("");
	};

	const handleResendInvite = (user: User) => {
		setResendingEmail(user.email);
		resendInviteMutation.mutate(
			{ id: user.id, email: user.email },
			{
				onSuccess: () => {
					toast.success(`Invitation email resent to ${user.email}`);
					setResendingEmail(null);
				},
				onError: () => {
					toast.error(`Failed to resend invite to ${user.email}`);
					setResendingEmail(null);
				},
			},
		);
	};

	const onInviteSubmit = (data: InviteMemberFormData) => {
		const cleanEmail = data.email.trim().toLowerCase();
		if (isDuplicateEmail) {
			toast.error("A member with this email already exists");
			return;
		}
		if (isCheckingDuplicate) {
			toast.error("Please wait while we check this email address");
			return;
		}

		inviteMutation.mutate(
			{
				name: data.name.trim(),
				email: cleanEmail,
				role: data.role as UserRole,
			},
			{
				onSuccess: () => {
					toast.success(`Invitation email sent to ${cleanEmail}`);
					handleCloseInviteModal();
				},
				onError: (err: unknown) => {
					const errorObj = err as { message?: string };
					toast.error(errorObj?.message || "Failed to invite member");
				},
			},
		);
	};

	const formatJoinedDate = (createdAt?: string) => {
		if (!createdAt) return "Active member";
		const d = new Date(createdAt);
		if (Number.isNaN(d.getTime())) return "Active member";
		return d.toLocaleDateString();
	};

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
						Team Members Directory
					</h1>
					<p
						style={{
							color: "var(--text-muted)",
							fontSize: "13.5px",
							marginTop: "4px",
						}}
					>
						Manage team access, permissions, role hierarchy, and individual
						workloads.
					</p>
				</div>
				<button
					type="button"
					onClick={() => {
						resetInviteForm({
							name: "",
							email: "",
							role: "member",
						});
						inviteMutation.reset();
						setShowInviteModal(true);
					}}
					className="btn-primary"
					style={{ display: "inline-flex", alignItems: "center", gap: "8px" }}
				>
					<UserPlus size={16} />
					<span>Invite Member</span>
				</button>
			</div>

			{/* Search and Role Filter */}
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
						placeholder="Search by member name or email…"
						value={searchQuery}
						onChange={(e) => {
							setSearchQuery(e.target.value);
							setCurrentPage(0);
						}}
						className="tf-input"
						style={{ paddingLeft: "36px" }}
					/>
				</div>

				<div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
					<button
						type="button"
						className={!showRemovedMembers ? "btn-primary" : "btn-secondary"}
						onClick={() => {
							setSearchQuery("");
							setCurrentPage(0);
							setShowRemovedMembers(false);
						}}
						style={{ fontSize: "12px", padding: "6px 12px" }}
					>
						All Members
					</button>
					<button
						type="button"
						className={showRemovedMembers ? "btn-primary" : "btn-secondary"}
						onClick={() => {
							setSearchQuery("");
							setCurrentPage(0);
							setShowRemovedMembers(true);
						}}
						style={{ fontSize: "12px", padding: "6px 12px" }}
					>
						Removed Members
					</button>
					<span
						style={{
							fontSize: "12.5px",
							fontWeight: 600,
							color: "var(--text-muted)",
							background: "var(--bg-subtle)",
							border: "1px solid var(--border-color)",
							padding: "6px 14px",
							borderRadius: "7px",
						}}
					>
						{totalMembers}{" "}
						{totalMembers === 1
							? showRemovedMembers
								? "removed member"
								: "member"
							: showRemovedMembers
								? "removed members"
								: "members"}
					</span>
				</div>
			</div>

			{/* Members Table */}
			<div
				className="glass-card"
				style={{
					borderRadius: 12,
					border: "1px solid var(--border-color)",
					background: "var(--bg-surface)",
					overflowX: "auto",
					boxShadow: "0 1px 3px rgba(0, 0, 0, 0.04)",
				}}
			>
				<table
					style={{
						width: "100%",
						minWidth: "1040px",
						borderCollapse: "collapse",
						fontSize: 13,
						tableLayout: "fixed",
					}}
				>
					<colgroup>
						<col style={{ width: "24%" }} />
						<col style={{ width: "9%" }} />
						<col style={{ width: "17%" }} />
						<col style={{ width: "10%" }} />
						<col style={{ width: "10%" }} />
						<col style={{ width: "15%" }} />
						<col style={{ width: "15%" }} />
					</colgroup>
					<thead>
						<tr
							style={{
								background: "var(--bg-subtle)",
								borderBottom: "1px solid var(--border-color)",
								color: "var(--text-muted)",
							}}
						>
							<th
								style={{
									padding: "13px 16px 13px 20px",
									fontWeight: 700,
									fontSize: "11px",
									letterSpacing: "0.05em",
									textTransform: "uppercase",
									textAlign: "left",
								}}
							>
								Member
							</th>
							<th
								style={{
									padding: "13px 16px",
									fontWeight: 700,
									fontSize: "11px",
									letterSpacing: "0.05em",
									textTransform: "uppercase",
									textAlign: "center",
								}}
							>
								Role
							</th>
							<th
								style={{
									padding: "13px 16px",
									fontWeight: 700,
									fontSize: "11px",
									letterSpacing: "0.05em",
									textTransform: "uppercase",
									textAlign: "center",
								}}
							>
								Status
							</th>
							<th
								style={{
									padding: "13px 16px",
									fontWeight: 700,
									fontSize: "11px",
									letterSpacing: "0.05em",
									textTransform: "uppercase",
									textAlign: "center",
								}}
							>
								Active Tasks
							</th>
							<th
								style={{
									padding: "13px 16px",
									fontWeight: 700,
									fontSize: "11px",
									letterSpacing: "0.05em",
									textTransform: "uppercase",
									textAlign: "center",
								}}
							>
								Completed
							</th>
							<th
								style={{
									padding: "13px 16px",
									fontWeight: 700,
									fontSize: "11px",
									letterSpacing: "0.05em",
									textTransform: "uppercase",
									textAlign: "left",
								}}
							>
								Joined Date
							</th>
							<th
								style={{
									padding: "13px 16px",
									fontWeight: 700,
									fontSize: "11px",
									letterSpacing: "0.05em",
									textTransform: "uppercase",
									textAlign: "center",
									width: "132px",
									minWidth: "132px",
									whiteSpace: "nowrap",
								}}
							>
								Actions
							</th>
						</tr>
					</thead>
					<tbody>
						{visibleUsers.length === 0 ? (
							<tr>
								<td
									colSpan={7}
									style={{
										padding: "48px 24px",
										textAlign: "center",
										color: "var(--text-faint)",
										fontSize: "13.5px",
									}}
								>
									{showRemovedMembers
										? searchQuery.trim()
											? "No removed members found matching your search criteria."
											: "There are no removed members."
										: searchQuery.trim()
											? "No members found matching your search criteria."
											: "There are no members."}
								</td>
							</tr>
						) : (
							visibleUsers.map((user) => {
								const userTasks = safeTasks.filter(
									(t) => t.assigneeId === user.id,
								);
								const activeTasks = userTasks.filter(
									(t) => t.status !== "completed",
								).length;
								const completedTasks = userTasks.filter(
									(t) => t.status === "completed",
								).length;
								const isCurrentUser =
									session?.user?.id === user.id ||
									session?.user?.email?.toLowerCase() ===
										user.email.toLowerCase();

								return (
									<tr
										key={user.id}
										style={{
											borderBottom: "1px solid var(--border-subtle)",
											transition: "background 0.15s ease",
										}}
										onMouseEnter={(e) => {
											e.currentTarget.style.background = "var(--bg-subtle)";
										}}
										onMouseLeave={(e) => {
											e.currentTarget.style.background = "transparent";
										}}
									>
										{/* Member details */}
										<td
											style={{
												padding: "13px 16px 13px 20px",
												textAlign: "left",
												verticalAlign: "middle",
											}}
										>
											<div
												style={{
													display: "flex",
													alignItems: "center",
													gap: "12px",
												}}
											>
												<Avatar name={user.name} size={36} />
												<div style={{ minWidth: 0 }}>
													<div
														style={{
															display: "flex",
															alignItems: "center",
															gap: "6px",
														}}
													>
														<span
															style={{
																fontSize: "13.5px",
																fontWeight: 700,
																color: "var(--text-primary)",
																overflow: "hidden",
																textOverflow: "ellipsis",
																whiteSpace: "nowrap",
															}}
														>
															{user.name}
														</span>
														{isCurrentUser && (
															<span
																style={{
																	fontSize: "10.5px",
																	fontWeight: 700,
																	color: "#7c3aed",
																	background: "var(--tint-purple-bg)",
																	border: "1px solid var(--tint-purple-border)",
																	padding: "1px 6px",
																	borderRadius: "4px",
																	letterSpacing: "0.02em",
																}}
															>
																You
															</span>
														)}
													</div>
													<div
														style={{
															fontSize: "12px",
															color: "var(--text-muted)",
															overflow: "hidden",
															textOverflow: "ellipsis",
															whiteSpace: "nowrap",
															marginTop: "2px",
														}}
													>
														{user.email}
													</div>
												</div>
											</div>
										</td>

										{/* Role */}
										<td
											style={{
												padding: "13px 16px",
												textAlign: "center",
												verticalAlign: "middle",
											}}
										>
											<span
												style={{
													display: "inline-block",
													padding: "3px 9px",
													borderRadius: "999px",
													fontSize: "11px",
													fontWeight: 700,
													letterSpacing: "0.04em",
													textTransform: "uppercase",
													background:
														user.role === "admin"
															? "var(--tint-red-bg)"
															: "var(--tint-green-bg)",
													color:
														user.role === "admin"
															? "var(--tint-red-text)"
															: "var(--tint-green-text)",
													border: `1px solid ${
														user.role === "admin"
															? "var(--tint-red-border)"
															: "var(--tint-green-border)"
													}`,
												}}
											>
												{user.role}
											</span>
										</td>

										{/* Status */}
										<td
											style={{
												padding: "13px 16px",
												textAlign: "center",
												verticalAlign: "middle",
											}}
										>
											{user.status === "pending" ? (
												<span
													style={{
														display: "inline-flex",
														alignItems: "center",
														gap: "4px",
														padding: "2px 8px",
														borderRadius: "999px",
														fontSize: "11px",
														fontWeight: 600,
														background: "var(--tint-amber-bg)",
														color: "var(--tint-amber-text)",
														border: "1px solid var(--tint-amber-border)",
														whiteSpace: "nowrap",
													}}
													title="Invitation sent. Waiting for member to accept and set password."
												>
													<Clock
														size={11}
														style={{ color: "var(--tint-amber-text)" }}
													/>
													<span>Pending</span>
												</span>
											) : (
												<span
													style={{
														display: "inline-flex",
														alignItems: "center",
														gap: "4px",
														padding: "2px 8px",
														borderRadius: "999px",
														fontSize: "11px",
														fontWeight: 600,
														background: "var(--tint-green-bg)",
														color: "var(--tint-green-text)",
														border: "1px solid var(--tint-green-border)",
														whiteSpace: "nowrap",
													}}
												>
													<CheckCircle2
														size={11}
														style={{ color: "var(--tint-green-text)" }}
													/>
													<span>Active</span>
												</span>
											)}
										</td>

										{/* Active Tasks */}
										<td
											style={{
												padding: "13px 16px",
												textAlign: "center",
												verticalAlign: "middle",
											}}
										>
											<span
												style={{
													display: "inline-flex",
													alignItems: "center",
													justifyContent: "center",
													minWidth: "26px",
													height: "24px",
													padding: "0 8px",
													borderRadius: "12px",
													fontSize: "12px",
													fontWeight: 700,
													background:
														activeTasks > 0
															? "var(--tint-purple-bg)"
															: "var(--bg-subtle)",
													color:
														activeTasks > 0
															? "var(--tint-purple-text)"
															: "var(--text-faint)",
													border: `1px solid ${activeTasks > 0 ? "var(--tint-purple-border)" : "var(--border-color)"}`,
												}}
											>
												{activeTasks}
											</span>
										</td>

										{/* Completed Tasks */}
										<td
											style={{
												padding: "13px 16px",
												textAlign: "center",
												verticalAlign: "middle",
											}}
										>
											<span
												style={{
													display: "inline-flex",
													alignItems: "center",
													justifyContent: "center",
													minWidth: "26px",
													height: "24px",
													padding: "0 8px",
													borderRadius: "12px",
													fontSize: "12px",
													fontWeight: 700,
													background:
														completedTasks > 0
															? "var(--tint-green-bg)"
															: "var(--bg-subtle)",
													color:
														completedTasks > 0
															? "var(--tint-green-text)"
															: "var(--text-faint)",
													border: `1px solid ${completedTasks > 0 ? "var(--tint-green-border)" : "var(--border-color)"}`,
												}}
											>
												{completedTasks}
											</span>
										</td>

										{/* Joined Date */}
										<td
											style={{
												padding: "13px 16px",
												textAlign: "left",
												verticalAlign: "middle",
											}}
										>
											<div
												style={{
													display: "inline-flex",
													alignItems: "center",
													gap: "6px",
													fontSize: "12px",
													color: "var(--text-muted)",
													whiteSpace: "nowrap",
												}}
											>
												<Calendar
													size={13}
													style={{ color: "var(--text-faint)" }}
												/>
												<span>{formatJoinedDate(user.createdAt)}</span>
											</div>
										</td>

										{/* Actions */}
										<td
											style={{
												padding: "13px 8px",
												textAlign: "center",
												verticalAlign: "middle",
												width: "156px",
												minWidth: "156px",
												whiteSpace: "nowrap",
											}}
										>
											{user.isDeleted ? (
												<div
													style={{
														display: "flex",
														alignItems: "center",
														justifyContent: "center",
														gap: 8,
													}}
												>
													<button
														type="button"
														onClick={() => setRestoringUser(user)}
														disabled={
															updateUserMutation.isPending ||
															deleteUserMutation.isPending
														}
														className="btn-secondary"
														style={{
															display: "inline-flex",
															alignItems: "center",
															justifyContent: "center",
															width: 34,
															height: 34,
															padding: 0,
														}}
														title="Restore member"
														aria-label={`Restore ${user.name}`}
													>
														<RotateCcw size={14} />
													</button>
													<button
														type="button"
														onClick={() => setPermanentlyDeletingUser(user)}
														disabled={
															updateUserMutation.isPending ||
															deleteUserMutation.isPending
														}
														className="btn-secondary"
														style={{
															display: "inline-flex",
															alignItems: "center",
															justifyContent: "center",
															width: 34,
															height: 34,
															padding: 0,
															color: "var(--tint-red-text)",
															borderColor: "var(--tint-red-border)",
														}}
														title="Permanently delete member"
														aria-label="Permanently delete member"
													>
														<Trash2 size={14} />
													</button>
												</div>
											) : user.role === "admin" ? (
												<div
													style={{
														display: "inline-flex",
														alignItems: "center",
														justifyContent: "center",
														gap: "5px",
														padding: "4px 8px",
														borderRadius: "6px",
														background: "var(--bg-subtle)",
														border: "1px solid var(--border-color)",
														color: "var(--text-faint)",
														fontSize: "12px",
														fontWeight: 600,
														userSelect: "none",
													}}
													title="Administrator accounts cannot be modified or removed"
												>
													<Lock
														size={12}
														style={{ color: "var(--text-faint)" }}
													/>
													<span>Locked</span>
												</div>
											) : (
												<div
													style={{
														display: "inline-flex",
														alignItems: "center",
														justifyContent: "center",
														gap: "6px",
														whiteSpace: "nowrap",
													}}
												>
													{user.status === "pending" && (
														<button
															type="button"
															onClick={() => handleResendInvite(user)}
															disabled={resendingEmail === user.email}
															style={{
																background: "var(--tint-blue-bg)",
																border: "1px solid var(--tint-blue-border)",
																color: "var(--tint-blue-text)",
																cursor:
																	resendingEmail === user.email
																		? "wait"
																		: "pointer",
																padding: "6px 8px",
																borderRadius: 6,
																display: "inline-flex",
																alignItems: "center",
																justifyContent: "center",
																flexShrink: 0,
																transition: "all 0.15s ease",
															}}
															aria-label="Resend invitation email"
															title={
																resendingEmail === user.email
																	? "Sending invitation..."
																	: "Resend invitation email"
															}
														>
															<Mail
																size={14}
																style={{ color: "var(--tint-blue-text)" }}
															/>
														</button>
													)}
													<button
														type="button"
														onClick={() => openEditUser(user)}
														style={{
															background: "var(--bg-subtle)",
															border: "1px solid var(--border-strong)",
															color: "var(--text-secondary)",
															cursor: "pointer",
															padding: "6px 8px",
															borderRadius: 6,
															display: "inline-flex",
															alignItems: "center",
															justifyContent: "center",
															flexShrink: 0,
															transition: "all 0.15s ease",
														}}
														aria-label="Edit member details"
														title="Edit member details"
													>
														<Edit3
															size={14}
															style={{ color: "var(--text-muted)" }}
														/>
													</button>
													<button
														type="button"
														onClick={() => setDeletingUser(user)}
														style={{
															background: "var(--tint-red-bg)",
															border: "1px solid var(--tint-red-border)",
															color: "var(--tint-red-text)",
															cursor: "pointer",
															padding: "6px 8px",
															borderRadius: 6,
															display: "inline-flex",
															alignItems: "center",
															justifyContent: "center",
															flexShrink: 0,
															transition: "all 0.15s ease",
														}}
														aria-label="Remove member"
														title="Remove member"
													>
														<Trash2
															size={14}
															style={{ color: "var(--tint-red-text)" }}
														/>
													</button>
												</div>
											)}
										</td>
									</tr>
								);
							})
						)}
					</tbody>
				</table>
			</div>

			{pageCount > 1 && (
				<nav
					aria-label="Member table pagination"
					style={{
						display: "flex",
						alignItems: "center",
						justifyContent: "space-between",
						flexWrap: "wrap",
						gap: 12,
						color: "var(--text-muted)",
						fontSize: 12.5,
					}}
				>
					<span>
						Showing {currentPage * MEMBERS_PER_PAGE + 1}–
						{Math.min((currentPage + 1) * MEMBERS_PER_PAGE, totalMembers)} of{" "}
						{totalMembers} members
					</span>
					<div style={{ display: "flex", alignItems: "center", gap: 8 }}>
						<button
							type="button"
							className="btn-secondary"
							onClick={() => setCurrentPage((page) => Math.max(0, page - 1))}
							disabled={currentPage === 0}
							aria-label="Previous member page"
							style={{ fontSize: 12, padding: "6px 12px" }}
						>
							Previous
						</button>
						<span aria-live="polite">
							Page {currentPage + 1} of {pageCount}
						</span>
						<button
							type="button"
							className="btn-secondary"
							onClick={() =>
								setCurrentPage((page) => Math.min(pageCount - 1, page + 1))
							}
							disabled={currentPage >= pageCount - 1}
							aria-label="Next member page"
							style={{ fontSize: 12, padding: "6px 12px" }}
						>
							Next
						</button>
					</div>
				</nav>
			)}

			{/* Invite Member Modal */}
			{showInviteModal && (
				<div
					role="dialog"
					aria-modal="true"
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
						if (e.key === "Escape") handleCloseInviteModal();
					}}
				>
					<div
						style={{
							background: "var(--bg-surface)",
							border: "1px solid var(--border-color)",
							borderRadius: "16px",
							padding: "22px 24px",
							maxWidth: "460px",
							width: "100%",
							display: "flex",
							flexDirection: "column",
							gap: "12px",
							boxShadow: "0 20px 45px rgba(15, 23, 42, 0.18)",
						}}
					>
						<div
							style={{
								display: "flex",
								justifyContent: "space-between",
								alignItems: "center",
								marginBottom: "2px",
							}}
						>
							<h3
								style={{
									fontSize: "17px",
									fontWeight: 700,
									color: "var(--text-primary)",
								}}
							>
								Invite Team Member
							</h3>
							<button
								type="button"
								onClick={handleCloseInviteModal}
								aria-label="Close invite modal"
								style={{
									background: "none",
									border: "none",
									color: "var(--text-muted)",
									cursor: "pointer",
									display: "flex",
									padding: "4px",
								}}
							>
								<X size={18} />
							</button>
						</div>

						<form
							onSubmit={handleInviteSubmit(onInviteSubmit)}
							style={{ display: "flex", flexDirection: "column", gap: "8px" }}
						>
							<div>
								<label
									htmlFor="member-full-name"
									style={{
										display: "block",
										fontSize: "11px",
										fontWeight: 700,
										textTransform: "uppercase",
										color: "var(--text-label)",
										marginBottom: "4px",
									}}
								>
									Full Name *
								</label>
								<input
									id="member-full-name"
									type="text"
									placeholder="e.g. Jordan Lee"
									{...registerInvite("name")}
									className="tf-input"
									style={{ height: "38px", fontSize: "13px" }}
								/>
								<div
									style={{
										height: "16px",
										minHeight: "16px",
										maxHeight: "16px",
										overflow: "hidden",
										marginTop: "2px",
									}}
								>
									{inviteErrors.name && (
										<span
											style={{
												fontSize: "11px",
												color: "#dc2626",
												display: "flex",
												alignItems: "center",
												gap: "4px",
												lineHeight: "16px",
											}}
										>
											<AlertCircle size={12} /> {inviteErrors.name.message}
										</span>
									)}
								</div>
							</div>

							<div>
								<label
									htmlFor="member-email-address"
									style={{
										display: "block",
										fontSize: "11px",
										fontWeight: 700,
										textTransform: "uppercase",
										color: "var(--text-label)",
										marginBottom: "4px",
									}}
								>
									Email Address *
								</label>
								<input
									id="member-email-address"
									type="email"
									placeholder="jordan@workstream.io"
									{...registerInvite("email")}
									className="tf-input"
									style={{ height: "38px", fontSize: "13px" }}
								/>
								<div
									style={{
										minHeight: "16px",
										marginTop: "2px",
									}}
								>
									{(inviteErrors.email || isDuplicateEmail) && (
										<span
											style={{
												fontSize: "11px",
												color: "#dc2626",
												display: "flex",
												alignItems: "center",
												gap: "4px",
												lineHeight: "14px",
											}}
										>
											<AlertCircle size={12} style={{ flexShrink: 0 }} />{" "}
											{inviteErrors.email?.message ||
												"A member with this email already exists"}
										</span>
									)}
								</div>
							</div>

							<div>
								<span
									style={{
										display: "block",
										fontSize: "11px",
										fontWeight: 700,
										textTransform: "uppercase",
										color: "var(--text-label)",
										marginBottom: "4px",
									}}
								>
									Workspace Role
								</span>
								<div
									style={{
										display: "flex",
										alignItems: "center",
										gap: "8px",
										padding: "8px 12px",
										background: "var(--bg-subtle)",
										border: "1px solid var(--border-color)",
										borderRadius: "8px",
										color: "#0f766e",
										fontSize: "12.5px",
										fontWeight: 600,
									}}
								>
									<span
										style={{
											width: "8px",
											height: "8px",
											borderRadius: "50%",
											background: "#0d9488",
										}}
									/>
									<span>Member (Standard Team Contributor)</span>
								</div>
								<input
									type="hidden"
									{...registerInvite("role")}
									value="member"
								/>
								<p
									style={{
										fontSize: "11px",
										color: "var(--text-muted)",
										margin: "3px 0 0 0",
									}}
								>
									New invitees join as team members and can collaborate on
									assigned tasks.
								</p>
							</div>

							<div
								style={{
									background: "#f0f9ff",
									border: "1px solid #bae6fd",
									borderRadius: "8px",
									padding: "10px 12px",
									display: "flex",
									gap: "10px",
									alignItems: "flex-start",
									marginTop: "4px",
								}}
							>
								<Mail
									size={16}
									style={{ color: "#0284c7", marginTop: "2px", flexShrink: 0 }}
								/>
								<p
									style={{
										fontSize: "12px",
										color: "#0369a1",
										lineHeight: "1.45",
										margin: 0,
									}}
								>
									An invitation email will be delivered automatically with a
									secure link to allow the member to set up their own password.
								</p>
							</div>

							{inviteMutation.isError && (
								<div
									style={{
										background: "var(--tint-red-bg)",
										border: "1px solid var(--tint-red-border)",
										borderRadius: "8px",
										padding: "8px 12px",
										fontSize: "11.5px",
										color: "#dc2626",
										display: "flex",
										alignItems: "center",
										gap: "6px",
										lineHeight: "1.3",
										wordBreak: "break-word",
									}}
								>
									<AlertCircle size={13} style={{ flexShrink: 0 }} />
									<span>
										{inviteMutation.error?.message || "Failed to invite member"}
									</span>
								</div>
							)}

							<div
								style={{
									display: "flex",
									justifyContent: "flex-end",
									alignItems: "center",
									gap: "10px",
									paddingTop: "12px",
									borderTop: "1px solid var(--border-subtle)",
									marginTop: "2px",
								}}
							>
								<button
									type="button"
									onClick={handleCloseInviteModal}
									className="btn-secondary"
									style={{ padding: "8px 18px" }}
								>
									Cancel
								</button>
								<button
									type="submit"
									disabled={
										inviteMutation.isPending ||
										!isInviteValid ||
										isDuplicateEmail ||
										isCheckingDuplicate
									}
									className="btn-primary"
									style={{
										padding: "8px 20px",
										opacity: !isInviteValid || isDuplicateEmail ? 0.5 : 1,
										cursor:
											!isInviteValid || isDuplicateEmail
												? "not-allowed"
												: "pointer",
										display: "inline-flex",
										alignItems: "center",
										gap: "6px",
										transition: "all 0.15s ease",
									}}
								>
									<Send size={14} />
									<span>
										{inviteMutation.isPending
											? "Sending Invite…"
											: "Send Invitation"}
									</span>
								</button>
							</div>
						</form>
					</div>
				</div>
			)}
			{/* Edit Member Modal */}
			{editingUser && (
				<div
					role="dialog"
					aria-modal="true"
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
						if (e.key === "Escape") handleCloseEditUser();
					}}
				>
					<div
						style={{
							background: "var(--bg-surface)",
							border: "1px solid var(--border-color)",
							borderRadius: "16px",
							padding: "22px 24px",
							maxWidth: "460px",
							width: "100%",
							display: "flex",
							flexDirection: "column",
							gap: "12px",
							boxShadow: "0 20px 45px rgba(15, 23, 42, 0.18)",
						}}
					>
						<div
							style={{
								display: "flex",
								justifyContent: "space-between",
								alignItems: "center",
							}}
						>
							<div
								style={{ display: "flex", alignItems: "center", gap: "10px" }}
							>
								<div
									style={{
										width: "36px",
										height: "36px",
										borderRadius: "8px",
										background: "var(--tint-purple-bg)",
										color: "#7c3aed",
										display: "flex",
										alignItems: "center",
										justifyContent: "center",
									}}
								>
									<Edit3 size={18} />
								</div>
								<div>
									<h2
										style={{
											fontSize: "17px",
											fontWeight: 800,
											color: "var(--text-primary)",
										}}
									>
										Edit Member
									</h2>
									<p
										style={{
											fontSize: "12.5px",
											color: "var(--text-muted)",
											margin: 0,
										}}
									>
										Update account settings for {editingUser.name}
									</p>
								</div>
							</div>
							<button
								type="button"
								onClick={handleCloseEditUser}
								style={{
									background: "none",
									border: "none",
									color: "var(--text-faint)",
									cursor: "pointer",
									padding: "4px",
								}}
							>
								<X size={18} />
							</button>
						</div>

						<form
							onSubmit={handleUpdateUser}
							style={{ display: "flex", flexDirection: "column", gap: "14px" }}
						>
							<div
								style={{ display: "flex", flexDirection: "column", gap: "4px" }}
							>
								<label
									htmlFor="edit-user-name"
									style={{
										fontSize: "12px",
										fontWeight: 600,
										color: "var(--text-label)",
									}}
								>
									Full Name
								</label>
								<input
									id="edit-user-name"
									type="text"
									value={editName}
									onChange={(e) => setEditName(e.target.value)}
									required
									className="tf-input"
									style={{
										padding: "8px 12px",
										fontSize: "13.5px",
										borderRadius: "8px",
										border: "1px solid var(--border-strong)",
									}}
								/>
							</div>

							<div
								style={{ display: "flex", flexDirection: "column", gap: "4px" }}
							>
								<label
									htmlFor="edit-user-email"
									style={{
										fontSize: "12px",
										fontWeight: 600,
										color: "var(--text-label)",
									}}
								>
									Email Address
								</label>
								<input
									id="edit-user-email"
									type="email"
									value={editEmail}
									onChange={(e) => setEditEmail(e.target.value)}
									required
									className="tf-input"
									style={{
										padding: "8px 12px",
										fontSize: "13.5px",
										borderRadius: "8px",
										border: "1px solid var(--border-strong)",
									}}
								/>
							</div>

							<div>
								<span
									style={{
										display: "block",
										fontSize: "11px",
										fontWeight: 700,
										textTransform: "uppercase",
										color: "var(--text-label)",
										marginBottom: "6px",
									}}
								>
									Role
								</span>
								<div
									style={{
										display: "flex",
										alignItems: "center",
										gap: "8px",
										padding: "9px 12px",
										background: "var(--bg-subtle)",
										border: "1px solid var(--border-color)",
										borderRadius: "8px",
										color: "#0f766e",
										fontSize: "13px",
										fontWeight: 600,
									}}
								>
									<span
										style={{
											width: "8px",
											height: "8px",
											borderRadius: "50%",
											background: "#0d9488",
										}}
									/>
									<span>Member (Assigned deliverables only)</span>
								</div>
							</div>

							<div
								style={{
									display: "flex",
									justifyContent: "flex-end",
									gap: "10px",
									marginTop: "10px",
								}}
							>
								<button
									type="button"
									onClick={handleCloseEditUser}
									className="btn-secondary"
									style={{ padding: "8px 16px" }}
								>
									Cancel
								</button>
								<button
									type="submit"
									disabled={
										updateUserMutation.isPending ||
										!editName.trim() ||
										!editEmail.trim() ||
										(Boolean(editingUser) &&
											editName.trim() === editingUser?.name &&
											editEmail.trim() === editingUser?.email)
									}
									className="btn-primary"
									style={{
										padding: "8px 20px",
										opacity:
											updateUserMutation.isPending ||
											!editName.trim() ||
											!editEmail.trim() ||
											(Boolean(editingUser) &&
												editName.trim() === editingUser?.name &&
												editEmail.trim() === editingUser?.email)
												? 0.5
												: 1,
										cursor:
											updateUserMutation.isPending ||
											!editName.trim() ||
											!editEmail.trim() ||
											(Boolean(editingUser) &&
												editName.trim() === editingUser?.name &&
												editEmail.trim() === editingUser?.email)
												? "not-allowed"
												: "pointer",
									}}
								>
									{updateUserMutation.isPending ? "Saving..." : "Save Changes"}
								</button>
							</div>
						</form>
					</div>
				</div>
			)}

			<ConfirmModal
				isOpen={Boolean(restoringUser)}
				title="Restore Member"
				subtitle="Confirm member access restoration"
				message={
					<>
						Restore <strong>{restoringUser?.name}</strong> (
						{restoringUser?.email})? Their account will become active again.
					</>
				}
				confirmText="Restore Member"
				cancelText="Cancel"
				variant="success"
				isLoading={updateUserMutation.isPending}
				onConfirm={handleConfirmRestoreMember}
				onClose={() => setRestoringUser(null)}
			/>

			<ConfirmModal
				isOpen={Boolean(permanentlyDeletingUser)}
				title="Permanently Delete Member?"
				subtitle="This action cannot be undone"
				message={
					<>
						Permanently delete <strong>{permanentlyDeletingUser?.name}</strong>{" "}
						({permanentlyDeletingUser?.email})? Their account and related
						memberships, comments, and activity will be removed. Members who
						created projects or tasks must have that content permanently deleted
						first.
					</>
				}
				confirmText="Delete Permanently"
				cancelText="Cancel"
				variant="danger"
				isLoading={deleteUserMutation.isPending}
				onConfirm={handleConfirmPermanentDeleteMember}
				onClose={() => setPermanentlyDeletingUser(null)}
			/>

			{/* Delete Member Confirmation Modal */}
			{deletingUser && (
				<div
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
				>
					<div
						style={{
							background: "var(--bg-surface)",
							border: "1px solid var(--border-color)",
							borderRadius: "16px",
							padding: "24px",
							maxWidth: "420px",
							width: "100%",
							display: "flex",
							flexDirection: "column",
							gap: "16px",
							boxShadow: "0 20px 45px rgba(15, 23, 42, 0.18)",
						}}
					>
						<div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
							<div
								style={{
									width: "42px",
									height: "42px",
									borderRadius: "10px",
									background: "var(--tint-red-bg)",
									border: "1px solid var(--tint-red-border)",
									color: "#dc2626",
									display: "flex",
									alignItems: "center",
									justifyContent: "center",
									flexShrink: 0,
								}}
							>
								<Trash2 size={20} />
							</div>
							<div>
								<h3
									style={{
										fontSize: "16px",
										fontWeight: 700,
										color: "var(--text-primary)",
									}}
								>
									Remove Member
								</h3>
								<p
									style={{
										fontSize: "12.5px",
										color: "var(--text-muted)",
										margin: 0,
									}}
								>
									Confirm user deletion
								</p>
							</div>
						</div>

						<p
							style={{
								fontSize: "13.5px",
								color: "var(--text-label)",
								lineHeight: 1.5,
								overflowWrap: "anywhere",
								wordBreak: "break-word",
							}}
						>
							Are you sure you want to remove{" "}
							<strong style={{ color: "var(--text-primary)" }}>
								{deletingUser.name}
							</strong>{" "}
							({deletingUser.email}) from the workspace? They will lose access
							to all tasks and projects.
						</p>

						<div
							style={{
								display: "flex",
								justifyContent: "flex-end",
								gap: "10px",
								marginTop: "6px",
							}}
						>
							<button
								type="button"
								onClick={() => setDeletingUser(null)}
								className="btn-secondary"
								style={{ padding: "8px 16px" }}
							>
								Cancel
							</button>
							<button
								type="button"
								disabled={deleteUserMutation.isPending}
								onClick={handleConfirmDelete}
								style={{
									padding: "8px 18px",
									borderRadius: "8px",
									border: "none",
									background: "#dc2626",
									color: "#ffffff",
									fontSize: "13.5px",
									fontWeight: 600,
									cursor: "pointer",
									boxShadow: "0 1px 3px rgba(220, 38, 38, 0.3)",
								}}
							>
								{deleteUserMutation.isPending ? "Removing..." : "Delete Member"}
							</button>
						</div>
					</div>
				</div>
			)}
		</div>
	);
}

function MemberAvatarWithDetails({ user }: { user: User }) {
	const [isOpen, setIsOpen] = useState(false);
	const [position, setPosition] = useState({ top: 0, left: 0 });
	const {
		data: fetchedDetails,
		isLoading,
		isError,
	} = useUser(user.id, isOpen && !user.isDeleted);
	const details = fetchedDetails ?? (user.isDeleted ? user : null);

	const openDetails = (
		event: MouseEvent<HTMLFieldSetElement> | FocusEvent<HTMLButtonElement>,
	) => {
		const rect = event.currentTarget.getBoundingClientRect();
		const cardWidth = Math.min(300, window.innerWidth - 16);
		const cardMaxHeight = Math.min(220, window.innerHeight - 16);
		const top = Math.max(
			8,
			Math.min(rect.top, window.innerHeight - cardMaxHeight - 8),
		);
		const left =
			rect.right + cardWidth + 12 <= window.innerWidth
				? rect.right + 12
				: Math.max(8, rect.left - cardWidth - 12);
		setPosition({
			top,
			left,
		});
		setIsOpen(true);
	};

	return (
		<fieldset
			aria-label={`Member details for ${user.name}`}
			onMouseEnter={openDetails}
			onMouseLeave={() => setIsOpen(false)}
			style={{
				display: "inline-flex",
				border: 0,
				padding: 0,
				margin: 0,
			}}
		>
			<button
				type="button"
				aria-label={`View details for ${user.name}`}
				aria-expanded={isOpen}
				onFocus={openDetails}
				onBlur={() => setIsOpen(false)}
				onClick={() => setIsOpen(true)}
				style={{
					display: "inline-flex",
					padding: 0,
					border: 0,
					background: "transparent",
					cursor: "pointer",
					borderRadius: "999px",
					outlineOffset: 3,
				}}
			>
				<Avatar name={user.name} size={36} />
			</button>
			{isOpen && (
				<div
					role="tooltip"
					style={{
						position: "fixed",
						top: position.top,
						left: position.left,
						zIndex: 1200,
						width: "min(300px, calc(100vw - 16px))",
						maxHeight: "calc(100vh - 16px)",
						overflowY: "auto",
						padding: 16,
						border: "1px solid var(--border-color)",
						borderRadius: 14,
						background: "var(--bg-surface)",
						boxShadow: "var(--shadow-dropdown)",
						color: "var(--text-secondary)",
						fontSize: 12,
						lineHeight: 1.5,
					}}
				>
					<div style={{ display: "flex", alignItems: "center", gap: 11 }}>
						<Avatar name={details?.name || user.name} size={42} />
						<div style={{ minWidth: 0 }}>
							<strong
								style={{
									display: "block",
									color: "var(--text-primary)",
									fontSize: 14,
									lineHeight: 1.35,
								}}
							>
								{details?.name || user.name}
							</strong>
							<div
								style={{
									color: "var(--text-muted)",
									overflowWrap: "anywhere",
									marginTop: 2,
								}}
							>
								{details?.email || user.email}
							</div>
						</div>
					</div>
					{isLoading ? (
						<div
							style={{
								marginTop: 14,
								paddingTop: 12,
								borderTop: "1px solid var(--border-color)",
								color: "var(--text-muted)",
							}}
						>
							Loading member details...
						</div>
					) : isError || !details ? (
						<div
							style={{
								marginTop: 14,
								paddingTop: 12,
								borderTop: "1px solid var(--border-color)",
								color: "var(--tint-red-text)",
							}}
						>
							Unable to load member details.
						</div>
					) : (
						<div
							style={{
								display: "grid",
								gap: 9,
								marginTop: 14,
								paddingTop: 12,
								borderTop: "1px solid var(--border-color)",
							}}
						>
							<div style={{ display: "flex", alignItems: "center", gap: 7 }}>
								<span
									style={{
										padding: "3px 8px",
										borderRadius: 999,
										background: "var(--tint-blue-bg)",
										color: "var(--tint-blue-text)",
										fontSize: 10,
										fontWeight: 700,
										textTransform: "uppercase",
										letterSpacing: "0.04em",
									}}
								>
									{details.role}
								</span>
								<span
									style={{
										padding: "3px 8px",
										borderRadius: 999,
										background: details.isDeleted
											? "var(--bg-muted)"
											: "var(--tint-green-bg)",
										color: details.isDeleted
											? "var(--text-muted)"
											: "var(--tint-green-text)",
										fontSize: 10,
										fontWeight: 700,
									}}
								>
									{details.isDeleted ? "Removed" : details.status}
								</span>
							</div>
							<div
								style={{
									display: "flex",
									alignItems: "center",
									gap: 7,
									color: "var(--text-muted)",
								}}
							>
								<Calendar size={13} />
								<span>
									Joined{" "}
									{details.createdAt
										? new Date(details.createdAt).toLocaleDateString()
										: "date unavailable"}
								</span>
							</div>
						</div>
					)}
				</div>
			)}
		</fieldset>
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
		console.error("Admin members getServerSideProps error:", err);
		return {
			redirect: {
				destination: "/auth/login",
				permanent: false,
			},
		};
	}
};
