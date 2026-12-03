import {
	AlertCircle,
	Archive,
	Bell,
	CheckSquare,
	ChevronDown,
	Eye,
	EyeOff,
	FolderKanban,
	Key,
	LayoutDashboard,
	Loader2,
	Lock,
	LogOut,
	Mail,
	Menu,
	Moon,
	Sun,
	User as UserIcon,
	Users,
	X,
} from "lucide-react";
import Head from "next/head";
import Link from "next/link";
import { useRouter } from "next/router";
import { signOut, useSession } from "next-auth/react";
import {
	type KeyboardEvent,
	type ReactNode,
	useEffect,
	useRef,
	useState,
} from "react";
import BrandLogo from "@/components/common/BrandLogo";
import ScrollToTop from "@/components/common/ScrollToTop";
import { useActivities } from "@/hooks/activity";
import { useUpdateUser } from "@/hooks/users";
import api from "@/lib/axios";
import { toast } from "@/lib/toast";
import { useUIStore } from "@/store";

interface AppLayoutProps {
	children: ReactNode;
	userRole?: "admin" | "member";
	role?: "admin" | "member";
	title?: string;
}

export function Avatar({
	name,
	size = 32,
}: {
	name?: string;
	size?: number;
	src?: string;
}) {
	const safeName = (name || "").trim() || "User";
	const words = safeName.split(/\s+/).filter(Boolean);
	const initials =
		words.length >= 2
			? `${words[0][0]}${words[words.length - 1][0]}`.toUpperCase()
			: safeName.substring(0, Math.min(2, safeName.length)).toUpperCase();

	const colors = [
		"linear-gradient(135deg, #6366f1, #4f46e5)",
		"linear-gradient(135deg, #0ea5e9, #0284c7)",
		"linear-gradient(135deg, #8b5cf6, #7c3aed)",
		"linear-gradient(135deg, #10b981, #059669)",
		"linear-gradient(135deg, #f59e0b, #d97706)",
		"linear-gradient(135deg, #ec4899, #db2777)",
		"linear-gradient(135deg, #14b8a6, #0d9488)",
		"linear-gradient(135deg, #f97316, #ea580c)",
	];
	const charCode =
		(safeName.charCodeAt(0) || 0) * 3 + (safeName.charCodeAt(1) || 0) * 7;
	const bg = colors[Math.abs(charCode) % colors.length];

	return (
		<div
			style={{
				width: size,
				height: size,
				minWidth: size,
				minHeight: size,
				borderRadius: "50%",
				background: bg,
				color: "#ffffff",
				display: "inline-flex",
				alignItems: "center",
				justifyContent: "center",
				fontSize: Math.max(10, Math.floor(size * 0.38)),
				fontWeight: 700,
				flexShrink: 0,
				letterSpacing: "0.03em",
				border: "1.5px solid rgba(255,255,255,0.3)",
				boxShadow: "0 2px 5px rgba(0,0,0,0.12)",
				userSelect: "none",
				lineHeight: 1,
			}}
			title={safeName}
		>
			{initials}
		</div>
	);
}

export function Badge({ label, color }: { label: string; color?: string }) {
	const getColors = (c?: string) => {
		switch (c?.toLowerCase()) {
			case "high":
			case "danger":
			case "red":
				return {
					bg: "var(--tint-red-bg)",
					text: "var(--tint-red-text)",
					border: "var(--tint-red-border)",
				};
			case "medium":
			case "warning":
			case "orange":
			case "yellow":
				return {
					bg: "var(--tint-amber-bg)",
					text: "var(--tint-amber-text)",
					border: "var(--tint-amber-border)",
				};
			case "low":
			case "info":
			case "blue":
				return {
					bg: "var(--tint-blue-bg)",
					text: "var(--tint-blue-text)",
					border: "var(--tint-blue-border)",
				};
			case "completed":
			case "done":
			case "success":
			case "green":
				return {
					bg: "var(--tint-green-bg)",
					text: "var(--tint-green-text)",
					border: "var(--tint-green-border)",
				};
			case "in-progress":
				return {
					bg: "var(--tint-purple-bg)",
					text: "var(--tint-purple-text)",
					border: "var(--tint-purple-border)",
				};
			case "todo":
				return {
					bg: "var(--bg-muted)",
					text: "var(--text-label)",
					border: "var(--border-strong)",
				};
			default:
				return {
					bg: "var(--bg-subtle)",
					text: "var(--text-secondary)",
					border: "var(--border-color)",
				};
		}
	};

	const styleColors = getColors(color || label);

	return (
		<span
			style={{
				display: "inline-flex",
				alignItems: "center",
				padding: "3px 8px",
				borderRadius: "6px",
				fontSize: "11px",
				fontWeight: 600,
				textTransform: "capitalize",
				letterSpacing: "0.02em",
				background: styleColors.bg,
				color: styleColors.text,
				border: `1px solid ${styleColors.border}`,
			}}
		>
			{label}
		</span>
	);
}

export function PageLoader() {
	return (
		<div
			style={{
				display: "flex",
				flexDirection: "column",
				alignItems: "center",
				justifyContent: "center",
				minHeight: "360px",
				gap: "16px",
			}}
		>
			<div
				style={{
					width: "36px",
					height: "36px",
					borderRadius: "50%",
					border: "3px solid rgba(99, 102, 241, 0.2)",
					borderTopColor: "#6366f1",
					animation: "spin 0.8s linear infinite",
				}}
			/>
			<span style={{ fontSize: "13px", color: "#64748b", fontWeight: 500 }}>
				Loading workspace…
			</span>
		</div>
	);
}

export default function AppLayout({
	children,
	userRole,
	role,
	title = "Workstream",
}: AppLayoutProps) {
	const router = useRouter();
	const { data: session, update: updateSession } = useSession();
	const {
		theme,
		toggleTheme,
		isNavOpen,
		toggleNav,
		closeNav,
		isProfileOpen,
		toggleProfile,
		closeProfile,
		closeAll,
	} = useUIStore();
	const [showSignOutConfirm, setShowSignOutConfirm] = useState(false);
	const [isLoggingOut, setIsLoggingOut] = useState(false);
	const [showEditProfileModal, setShowEditProfileModal] = useState(false);
	const [showChangePasswordModal, setShowChangePasswordModal] = useState(false);
	const [localUserName, setLocalUserName] = useState<string>("");
	const currentDisplayName = localUserName || session?.user?.name || "User";

	const [editProfileName, setEditProfileName] = useState(
		session?.user?.name || "",
	);
	const [editProfileEmail] = useState(session?.user?.email || "");
	const [profileNameError, setProfileNameError] = useState<string | null>(null);
	const [currPassword, setCurrPassword] = useState("");
	const [newPassword, setNewPassword] = useState("");
	const [confirmPassword, setConfirmPassword] = useState("");
	const [showCurrPass, setShowCurrPass] = useState(false);
	const [showNewPass, setShowNewPass] = useState(false);
	const [showConfirmPass, setShowConfirmPass] = useState(false);
	const [pwError, setPwError] = useState<string | null>(null);
	const updateUserMutation = useUpdateUser();

	useEffect(() => {
		if (session?.user?.name) {
			setLocalUserName(session.user.name);
			setEditProfileName(session.user.name);
		}
	}, [session?.user?.name]);

	const handleCloseEditProfile = () => {
		setShowEditProfileModal(false);
		setEditProfileName(currentDisplayName);
		setProfileNameError(null);
	};

	const handleCloseChangePassword = () => {
		setShowChangePasswordModal(false);
		setCurrPassword("");
		setNewPassword("");
		setConfirmPassword("");
		setPwError(null);
		setShowCurrPass(false);
		setShowNewPass(false);
		setShowConfirmPass(false);
	};

	const handleSaveProfile = (e: React.FormEvent) => {
		e.preventDefault();
		const userId = session?.user?.id || (session?.user as any)?.email;
		if (!userId) {
			setProfileNameError("User session not found. Please log in again.");
			return;
		}
		const trimmedName = editProfileName.trim();
		if (!trimmedName) {
			setProfileNameError("Name cannot be empty");
			return;
		}
		if (trimmedName.length < 2) {
			setProfileNameError("Name must be at least 2 characters");
			return;
		}
		setProfileNameError(null);
		updateUserMutation.mutate(
			{
				id: userId,
				name: trimmedName,
				email: session?.user?.email || undefined,
			},
			{
				onSuccess: async () => {
					setLocalUserName(trimmedName);
					try {
						const raw = localStorage.getItem("workstream_dynamic_users");
						if (raw) {
							const list = JSON.parse(raw);
							if (Array.isArray(list)) {
								const updated = list.map((u: any) =>
									u.id === userId ||
									(u.email &&
										session?.user?.email &&
										u.email.toLowerCase() === session.user.email.toLowerCase())
										? { ...u, name: trimmedName }
										: u,
								);
								localStorage.setItem(
									"workstream_dynamic_users",
									JSON.stringify(updated),
								);
								document.cookie = `workstream_dynamic_users=${encodeURIComponent(
									JSON.stringify(updated),
								)}; path=/; max-age=2592000; SameSite=Lax`;
							}
						}
					} catch (_e) {}
					toast.success("Profile updated successfully");
					if (typeof updateSession === "function") {
						try {
							await updateSession({ name: trimmedName });
						} catch (_e) {
							// Ignored
						}
					}
					handleCloseEditProfile();
				},
				onError: (err: any) => {
					const errorMsg =
						err?.response?.data?.error ||
						err?.message ||
						"Failed to update profile";
					toast.error(errorMsg);
				},
			},
		);
	};

	const handleChangePassword = (e: React.FormEvent) => {
		e.preventDefault();
		setPwError(null);
		const userId = session?.user?.id || (session?.user as any)?.email;
		if (!userId) {
			setPwError("User session not found. Please log in again.");
			return;
		}
		if (!currPassword.trim()) {
			setPwError("Please enter your current password");
			return;
		}
		if (!newPassword.trim()) {
			setPwError("Please enter a new password");
			return;
		}
		if (newPassword.length < 6) {
			setPwError("New password must be at least 6 characters");
			return;
		}
		if (newPassword === currPassword) {
			setPwError("New password must be different from current password");
			return;
		}
		if (newPassword !== confirmPassword) {
			setPwError("Passwords do not match");
			return;
		}
		updateUserMutation.mutate(
			{
				id: userId,
				email: session?.user?.email || undefined,
				currentPassword: currPassword,
				newPassword,
			},
			{
				onSuccess: () => {
					try {
						const raw = localStorage.getItem("workstream_dynamic_users");
						if (raw) {
							const list = JSON.parse(raw);
							if (Array.isArray(list)) {
								const updated = list.map((u: any) =>
									u.id === userId ||
									(u.email &&
										session?.user?.email &&
										u.email.toLowerCase() === session.user.email.toLowerCase())
										? { ...u, password: newPassword }
										: u,
								);
								localStorage.setItem(
									"workstream_dynamic_users",
									JSON.stringify(updated),
								);
								document.cookie = `workstream_dynamic_users=${encodeURIComponent(
									JSON.stringify(updated),
								)}; path=/; max-age=2592000; SameSite=Lax`;
							}
						}
					} catch (_e) {}
					toast.success("Password changed successfully");
					handleCloseChangePassword();
				},
				onError: (err: any) => {
					const errorMsg =
						err?.response?.data?.error ||
						err?.message ||
						"Current password is incorrect. Please try again.";
					setPwError(errorMsg);
					toast.error(errorMsg);
				},
			},
		);
	};

	const profileDropdownRef = useRef<HTMLDivElement>(null);
	const mobileMenuRef = useRef<HTMLDivElement>(null);
	const activeRole = userRole || role || session?.user?.role || "member";

	const { activities = [] } = useActivities();
	const unreadCount = activities.filter((a) => !a.isRead).length;

	useEffect(() => {
		const handleClickOutside = (e: MouseEvent) => {
			if (
				profileDropdownRef.current &&
				!profileDropdownRef.current.contains(e.target as Node)
			) {
				closeProfile();
			}
			if (
				mobileMenuRef.current &&
				!mobileMenuRef.current.contains(e.target as Node)
			) {
				closeNav();
			}
		};
		const handleKeyDown = (e: globalThis.KeyboardEvent) => {
			if (e.key === "Escape") {
				closeAll();
			}
		};
		document.addEventListener("mousedown", handleClickOutside);
		document.addEventListener("keydown", handleKeyDown);
		return () => {
			document.removeEventListener("mousedown", handleClickOutside);
			document.removeEventListener("keydown", handleKeyDown);
		};
	}, [closeProfile, closeNav, closeAll]);

	useEffect(() => {
		if (router.asPath) {
			closeAll();
		}
	}, [router.asPath, closeAll]);

	const memberNav = [
		{ href: "/member/dashboard", label: "Dashboard", icon: LayoutDashboard },
		{ href: "/member/projects", label: "Projects", icon: FolderKanban },
		{ href: "/member/tasks", label: "My Tasks", icon: CheckSquare },
		{ href: "/member/activities", label: "Activities", icon: Bell },
	];

	const adminNav = [
		{ href: "/admin/dashboard", label: "Dashboard", icon: LayoutDashboard },
		{ href: "/admin/projects", label: "Projects", icon: FolderKanban },
		{ href: "/admin/tasks", label: "Tasks", icon: CheckSquare },
		{ href: "/admin/members", label: "Members", icon: Users },
		{ href: "/admin/archives", label: "Archives", icon: Archive },
		{ href: "/admin/activities", label: "Activities", icon: Bell },
	];

	const navItems = activeRole === "admin" ? adminNav : memberNav;

	const handleBackdropKeyDown = (e: KeyboardEvent<HTMLButtonElement>) => {
		if (e.key === "Escape" || e.key === "Enter" || e.key === " ") {
			closeNav();
		}
	};

	return (
		<>
			<Head>
				<title>{title} — Workstream</title>
				<meta name="viewport" content="width=device-width, initial-scale=1.0" />
				<style>{`
          @import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&display=swap');
          *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }
          body { background: var(--bg-app); color: var(--text-primary); font-family: 'Inter', system-ui, sans-serif; }
          @keyframes spin { to { transform: rotate(360deg); } }
          @keyframes scaleUp { from { opacity: 0; transform: scale(0.96) translateY(-6px); } to { opacity: 1; transform: scale(1) translateY(0); } }
          .nav-item {
            display: flex;
            align-items: center;
            gap: 14px;
            padding: 12px 16px;
            border-radius: 10px;
            color: var(--text-label);
            font-size: 16.5px;
            font-weight: 600;
            text-decoration: none;
            transition: all 0.15s ease;
          }
          .nav-item:hover {
            color: var(--text-primary);
            background: var(--bg-hover);
          }
          .nav-item.active-admin {
            color: var(--tint-purple-text);
            background: var(--tint-purple-bg);
            border: 1px solid var(--tint-purple-border);
            font-weight: 700;
          }
          .nav-item.active-member {
            color: var(--tint-teal-text);
            background: var(--tint-teal-bg);
            border: 1px solid var(--tint-teal-border);
            font-weight: 700;
          }
          .top-profile-trigger {
            padding: 4px 8px;
            border-radius: 10px;
            border: 1px solid transparent;
            transition: all 0.15s ease;
          }
          .top-profile-trigger:hover {
            background: var(--bg-hover);
            border-color: var(--border-color);
          }
          .profile-menu-item {
            transition: all 0.15s ease;
          }
          .profile-menu-item:hover {
            background: var(--bg-subtle);
            color: var(--text-primary);
          }
          .profile-menu-item.logout-item:hover {
            background: var(--tint-red-bg) !important;
            color: var(--tint-red-text) !important;
          }
          .mobile-sidebar-close {
            display: none;
            align-items: center;
            justify-content: center;
            width: 32px;
            height: 32px;
            border-radius: 8px;
            background: var(--bg-muted);
            border: 1px solid var(--border-color);
            color: var(--text-label);
            cursor: pointer;
            transition: all 0.15s ease;
            flex-shrink: 0;
          }
          .mobile-sidebar-close:hover {
            background: var(--bg-hover);
            color: var(--text-primary);
          }
          .mobile-header-logo {
            display: none;
          }
          .mobile-nav-dropdown {
            display: none;
          }
          @media (max-width: 768px) {
            .app-sidebar {
              display: none !important;
            }
            .sidebar-backdrop {
              display: none !important;
            }
            .mobile-menu-btn {
              display: inline-flex !important;
            }
            .mobile-header-logo {
              display: inline-flex !important;
              align-items: center;
            }
            .mobile-nav-dropdown {
              display: flex !important;
              position: absolute;
              top: 100%;
              left: 0;
              right: 0;
              background: var(--bg-surface);
              border-bottom: 1px solid var(--border-color);
              box-shadow: var(--shadow-dropdown);
              padding: 10px 14px 14px 14px;
              flex-direction: column;
              gap: 4px;
              z-index: 100;
            }
            .app-header {
              padding: 0 16px !important;
              position: relative !important;
            }
            .top-profile-name {
              display: none !important;
            }
            .workspace-pill {
              display: none !important;
            }
            #main-scroll-container {
              padding: 16px 12px !important;
            }
          }
        `}</style>
			</Head>

			{/* Mobile Backdrop Button */}
			{isNavOpen && (
				<button
					type="button"
					className="sidebar-backdrop"
					aria-label="Close mobile sidebar menu"
					onClick={closeNav}
					onKeyDown={handleBackdropKeyDown}
					style={{
						position: "fixed",
						inset: 0,
						width: "100vw",
						height: "100vh",
						background: "rgba(0,0,0,0.6)",
						border: "none",
						zIndex: 998,
						backdropFilter: "blur(4px)",
						cursor: "pointer",
					}}
				/>
			)}

			<div
				style={{
					display: "flex",
					height: "100vh",
					maxHeight: "100vh",
					overflow: "hidden",
					background: "var(--bg-app)",
				}}
			>
				{/* Sidebar - Strictly Locked at Viewport */}
				<aside
					className="app-sidebar"
					style={{
						width: "250px",
						height: "100vh",
						maxHeight: "100vh",
						flexShrink: 0,
						borderRight: "1px solid var(--border-color)",
						background: "var(--bg-surface)",
						display: "flex",
						flexDirection: "column",
						padding: "20px 16px",
						overflowY: "auto",
					}}
				>
					{/* Brand Logo & Mobile Close Button */}
					<div
						style={{
							display: "flex",
							alignItems: "center",
							justifyContent: "space-between",
							gap: "8px",
							padding: "0 4px 20px 4px",
						}}
					>
						<div style={{ display: "flex", alignItems: "center" }}>
							<Link
								href={
									activeRole === "admin"
										? "/admin/dashboard"
										: "/member/dashboard"
								}
								style={{
									display: "inline-flex",
									alignItems: "center",
									textDecoration: "none",
								}}
							>
								<BrandLogo height={36} />
							</Link>
						</div>

						{/* Mobile Close X Button */}
						<button
							type="button"
							className="mobile-sidebar-close"
							onClick={closeNav}
							aria-label="Close navigation sidebar"
						>
							<X size={18} />
						</button>
					</div>

					{/* Navigation */}
					<nav
						style={{
							display: "flex",
							flexDirection: "column",
							gap: "8px",
							flex: 1,
						}}
					>
						<div
							style={{
								fontSize: "12.5px",
								fontWeight: 700,
								color: "#64748b",
								textTransform: "uppercase",
								letterSpacing: "0.08em",
								padding: "8px 14px 6px",
							}}
						>
							Workspace
						</div>
						{navItems.map((item) => {
							const isActive =
								router.pathname === item.href ||
								router.pathname.startsWith(`${item.href}/`);
							const activeClass = isActive
								? activeRole === "admin"
									? "active-admin"
									: "active-member"
								: "";
							return (
								<Link
									key={item.href}
									href={item.href}
									className={`nav-item ${activeClass}`}
									onClick={closeNav}
								>
									<span
										style={{
											display: "flex",
											alignItems: "center",
											justifyContent: "center",
											width: "24px",
										}}
									>
										<item.icon size={20} />
									</span>
									<span style={{ fontSize: "16px", flex: 1 }}>
										{item.label}
									</span>
									{item.label === "Activities" && unreadCount > 0 && (
										<span
											style={{
												background:
													activeRole === "admin" ? "#7c3aed" : "#0d9488",
												color: "#ffffff",
												fontSize: "11px",
												fontWeight: 700,
												padding: "2px 7px",
												borderRadius: "999px",
												lineHeight: 1.2,
												boxShadow: "0 1px 3px rgba(0,0,0,0.1)",
											}}
										>
											{unreadCount}
										</span>
									)}
								</Link>
							);
						})}
					</nav>
				</aside>

				{/* Main Content Area - Fixed Shell */}
				<div
					style={{
						flex: 1,
						display: "flex",
						flexDirection: "column",
						height: "100vh",
						maxHeight: "100vh",
						minWidth: 0,
						overflow: "hidden",
					}}
				>
					{/* Top Bar - Strictly Locked at Top */}
					<header
						className="app-header"
						style={{
							height: "64px",
							flexShrink: 0,
							borderBottom: "1px solid var(--border-color)",
							background: "var(--bg-header)",
							backdropFilter: "blur(8px)",
							display: "flex",
							alignItems: "center",
							justifyContent: "space-between",
							padding: "0 28px",
							zIndex: 30,
						}}
					>
						<div
							style={{ display: "flex", alignItems: "center", gap: "10px" }}
							ref={mobileMenuRef}
						>
							{/* Mobile nav dropdown toggle button */}
							<button
								type="button"
								onClick={toggleNav}
								style={{
									display: "none",
									background: "var(--bg-surface)",
									border: "1px solid var(--border-strong)",
									borderRadius: "8px",
									padding: "6px 9px",
									color: "var(--text-primary)",
									cursor: "pointer",
									boxShadow: "0 1px 2px rgba(0,0,0,0.05)",
									alignItems: "center",
									gap: "5px",
								}}
								className="mobile-menu-btn"
								aria-label="Toggle navigation menu"
								aria-expanded={isNavOpen}
							>
								{isNavOpen ? <X size={18} /> : <Menu size={18} />}
								<ChevronDown
									size={13}
									style={{
										transform: isNavOpen ? "rotate(180deg)" : "none",
										transition: "transform 0.18s ease",
									}}
								/>
							</button>

							{/* Mobile Header WorkStream Logo */}
							<Link
								href={
									activeRole === "admin"
										? "/admin/dashboard"
										: "/member/dashboard"
								}
								className="mobile-header-logo"
								style={{
									display: "none",
									alignItems: "center",
									textDecoration: "none",
								}}
							>
								<BrandLogo height={30} />
							</Link>

							{/* Mobile Navigation Dropdown Menu (for Admin and Member) */}
							{isNavOpen && (
								<div className="mobile-nav-dropdown anim-top-to-bottom">
									<div
										style={{
											display: "flex",
											flexDirection: "column",
											gap: "3px",
										}}
									>
										{navItems.map((item) => {
											const isActive =
												router.pathname === item.href ||
												(item.href !== "/admin/dashboard" &&
													item.href !== "/member/dashboard" &&
													router.pathname.startsWith(item.href));
											return (
												<Link
													key={item.href}
													href={item.href}
													onClick={closeNav}
													style={{
														display: "flex",
														alignItems: "center",
														gap: "12px",
														padding: "11px 14px",
														borderRadius: "9px",
														fontSize: "15px",
														fontWeight: 600,
														color: isActive
															? activeRole === "admin"
																? "var(--tint-purple-text)"
																: "var(--tint-teal-text)"
															: "var(--text-secondary)",
														background: isActive
															? activeRole === "admin"
																? "var(--tint-purple-bg)"
																: "var(--tint-teal-bg)"
															: "transparent",
														textDecoration: "none",
														transition: "all 0.15s ease",
													}}
												>
													<span
														style={{
															display: "inline-flex",
															alignItems: "center",
															justifyContent: "center",
															width: "22px",
															color: isActive
																? activeRole === "admin"
																	? "var(--tint-purple-text)"
																	: "var(--tint-teal-text)"
																: "var(--text-muted)",
														}}
													>
														<item.icon size={19} />
													</span>
													<span style={{ flex: 1 }}>{item.label}</span>
													{item.label === "Activities" && unreadCount > 0 && (
														<span
															style={{
																background:
																	activeRole === "admin"
																		? "#7c3aed"
																		: "#0d9488",
																color: "#ffffff",
																fontSize: "11px",
																fontWeight: 700,
																padding: "2px 7px",
																borderRadius: "999px",
																lineHeight: 1.2,
																boxShadow: "0 1px 3px rgba(0,0,0,0.1)",
															}}
														>
															{unreadCount}
														</span>
													)}
												</Link>
											);
										})}
									</div>
								</div>
							)}
						</div>

						{/* Top Right Theme Toggle & Profile Section */}
						<div
							style={{
								display: "flex",
								alignItems: "center",
								gap: "10px",
							}}
						>
							<button
								type="button"
								onClick={toggleTheme}
								aria-label={
									theme === "dark"
										? "Switch to light mode"
										: "Switch to dark mode"
								}
								title={
									theme === "dark"
										? "Switch to light mode"
										: "Switch to dark mode"
								}
								style={{
									width: "38px",
									height: "38px",
									borderRadius: "10px",
									background: "var(--bg-surface)",
									border: "1px solid var(--border-color)",
									color: "var(--text-secondary)",
									display: "inline-flex",
									alignItems: "center",
									justifyContent: "center",
									cursor: "pointer",
									boxShadow: "0 1px 2px rgba(0,0,0,0.03)",
									transition: "all 0.15s ease",
								}}
							>
								{theme === "dark" ? <Sun size={17} /> : <Moon size={17} />}
							</button>

							<div style={{ position: "relative" }} ref={profileDropdownRef}>
								<button
									type="button"
									onClick={toggleProfile}
									className="top-profile-trigger"
									style={{
										background: isProfileOpen
											? "var(--bg-muted)"
											: "var(--bg-surface)",
										border: "1px solid var(--border-color)",
										borderRadius: "10px",
										padding: "4px 10px 4px 6px",
										cursor: "pointer",
										display: "flex",
										alignItems: "center",
										gap: "9px",
										boxShadow: "0 1px 2px rgba(0,0,0,0.03)",
										transition: "all 0.15s ease",
									}}
									aria-expanded={isProfileOpen}
									aria-label="Toggle profile menu"
								>
									<div style={{ position: "relative" }}>
										<Avatar
											name={currentDisplayName}
											size={32}
											src={session?.user?.avatar}
										/>
										<span
											style={{
												position: "absolute",
												bottom: -1,
												right: -1,
												width: "9px",
												height: "9px",
												borderRadius: "50%",
												background: "#10b981",
												border: "2px solid #ffffff",
											}}
										/>
									</div>
									<span
										style={{
											fontSize: "10px",
											fontWeight: 800,
											textTransform: "uppercase",
											letterSpacing: "0.06em",
											padding: "2.5px 8px",
											borderRadius: "5px",
											background:
												activeRole === "admin"
													? "var(--tint-purple-bg)"
													: "var(--tint-teal-bg)",
											color:
												activeRole === "admin"
													? "var(--tint-purple-text)"
													: "var(--tint-teal-text)",
											border: `1px solid ${activeRole === "admin" ? "var(--tint-purple-border)" : "var(--tint-teal-border)"}`,
										}}
									>
										{activeRole}
									</span>
									<ChevronDown
										size={13}
										style={{
											color: "#64748b",
											transform: isProfileOpen ? "rotate(180deg)" : "none",
											transition: "transform 0.15s ease",
										}}
									/>
								</button>

								{/* Refined Industrial Profile Dropdown Card */}
								{isProfileOpen && (
									<div
										className="profile-dropdown-card"
										style={{
											position: "absolute",
											top: "calc(100% + 8px)",
											right: 0,
											width: "285px",
											background: "var(--bg-surface)",
											borderRadius: "14px",
											border: "1px solid var(--border-color)",
											boxShadow: "var(--shadow-dropdown)",
											overflow: "hidden",
											zIndex: 1000,
											animation: "scaleUp 0.15s ease-out",
										}}
									>
										{/* Clean Professional Profile Header */}
										<div
											style={{
												background: "var(--bg-subtle)",
												padding: "16px 18px",
												borderBottom: "1px solid var(--border-color)",
												display: "flex",
												alignItems: "center",
												gap: "12px",
											}}
										>
											<div style={{ position: "relative" }}>
												<Avatar
													name={currentDisplayName}
													size={44}
													src={session?.user?.avatar}
												/>
												<span
													style={{
														position: "absolute",
														bottom: 0,
														right: 0,
														width: "10px",
														height: "10px",
														borderRadius: "50%",
														background: "#10b981",
														border: "2px solid #ffffff",
													}}
												/>
											</div>
											<div style={{ minWidth: 0, flex: 1 }}>
												<h4
													style={{
														color: "var(--text-primary)",
														fontSize: "14px",
														fontWeight: 700,
														margin: 0,
														overflow: "hidden",
														textOverflow: "ellipsis",
														whiteSpace: "nowrap",
													}}
												>
													{currentDisplayName}
												</h4>
												<p
													style={{
														color: "var(--text-muted)",
														fontSize: "12px",
														margin: "2px 0 0 0",
														overflow: "hidden",
														textOverflow: "ellipsis",
														whiteSpace: "nowrap",
													}}
												>
													{session?.user?.email || ""}
												</p>
												<div style={{ marginTop: "6px" }}>
													<span
														style={{
															fontSize: "9.5px",
															fontWeight: 800,
															letterSpacing: "0.06em",
															textTransform: "uppercase",
															padding: "2.5px 8px",
															borderRadius: "5px",
															background:
																activeRole === "admin"
																	? "var(--tint-purple-bg)"
																	: "var(--tint-green-bg)",
															color:
																activeRole === "admin"
																	? "var(--tint-purple-text)"
																	: "var(--tint-green-text)",
															border: `1px solid ${
																activeRole === "admin"
																	? "var(--tint-purple-border)"
																	: "var(--tint-green-border)"
															}`,
														}}
													>
														{activeRole}
													</span>
												</div>
											</div>
										</div>

										{/* Action Menu Items */}
										<div
											style={{
												padding: "8px",
												display: "flex",
												flexDirection: "column",
												gap: "2px",
											}}
										>
											<button
												type="button"
												onClick={() => {
													closeProfile();
													setEditProfileName(currentDisplayName);
													setProfileNameError(null);
													setShowEditProfileModal(true);
												}}
												style={{
													display: "flex",
													alignItems: "center",
													gap: "10px",
													padding: "9px 12px",
													borderRadius: "8px",
													border: "none",
													background: "transparent",
													color: "var(--text-secondary)",
													fontSize: "13px",
													fontWeight: 600,
													cursor: "pointer",
													textAlign: "left",
													width: "100%",
													transition: "background 0.15s ease",
												}}
												onMouseEnter={(e) =>
													(e.currentTarget.style.background =
														"var(--bg-subtle)")
												}
												onMouseLeave={(e) =>
													(e.currentTarget.style.background = "transparent")
												}
											>
												<UserIcon
													size={15}
													style={{ color: "var(--text-muted)" }}
												/>
												<span>Edit Profile</span>
											</button>

											<button
												type="button"
												onClick={() => {
													closeProfile();
													handleCloseChangePassword();
													setShowChangePasswordModal(true);
												}}
												style={{
													display: "flex",
													alignItems: "center",
													gap: "10px",
													padding: "9px 12px",
													borderRadius: "8px",
													border: "none",
													background: "transparent",
													color: "var(--text-secondary)",
													fontSize: "13px",
													fontWeight: 600,
													cursor: "pointer",
													textAlign: "left",
													width: "100%",
													transition: "background 0.15s ease",
												}}
												onMouseEnter={(e) =>
													(e.currentTarget.style.background =
														"var(--bg-subtle)")
												}
												onMouseLeave={(e) =>
													(e.currentTarget.style.background = "transparent")
												}
											>
												<Key size={15} style={{ color: "var(--text-muted)" }} />
												<span>Change Password</span>
											</button>

											<div
												style={{
													height: "1px",
													background: "var(--border-subtle)",
													margin: "4px 0",
												}}
											/>

											<button
												type="button"
												onClick={() => {
													closeProfile();
													setIsLoggingOut(false);
													setShowSignOutConfirm(true);
												}}
												style={{
													display: "flex",
													alignItems: "center",
													gap: "10px",
													padding: "9px 12px",
													borderRadius: "8px",
													border: "none",
													background: "transparent",
													color: "var(--tint-red-text)",
													fontSize: "13px",
													fontWeight: 600,
													cursor: "pointer",
													textAlign: "left",
													width: "100%",
													transition: "background 0.15s ease",
												}}
												onMouseEnter={(e) =>
													(e.currentTarget.style.background =
														"var(--tint-red-bg)")
												}
												onMouseLeave={(e) =>
													(e.currentTarget.style.background = "transparent")
												}
											>
												<LogOut
													size={15}
													style={{ color: "var(--tint-red-text)" }}
												/>
												<span>Sign Out</span>
											</button>
										</div>
									</div>
								)}
							</div>
						</div>
					</header>

					{/* Page Body - Only this container scrolls, completely preventing window bouncing */}
					<main
						id="main-scroll-container"
						style={{
							flex: 1,
							overflowY: "auto",
							overscrollBehavior: "contain",
							padding: "28px",
						}}
					>
						<div
							style={{
								maxWidth: "1400px",
								width: "100%",
								margin: "0 auto",
							}}
						>
							{children}
						</div>
					</main>
					<ScrollToTop />
				</div>
			</div>

			{/* Sign Out Confirmation Modal */}
			{showSignOutConfirm && (
				<div
					style={{
						position: "fixed",
						inset: 0,
						background: "rgba(15, 23, 42, 0.6)",
						backdropFilter: "blur(4px)",
						display: "flex",
						alignItems: "center",
						justifyContent: "center",
						zIndex: 2000,
						padding: "16px",
					}}
				>
					<div
						style={{
							background: "var(--bg-surface)",
							border: "1px solid var(--border-color)",
							borderRadius: "16px",
							padding: "24px",
							maxWidth: "400px",
							width: "100%",
							display: "flex",
							flexDirection: "column",
							gap: "16px",
							boxShadow: "var(--shadow-modal)",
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
									color: "var(--tint-red-text)",
									display: "flex",
									alignItems: "center",
									justifyContent: "center",
									fontSize: "20px",
								}}
							>
								<LogOut size={20} />
							</div>
							<div>
								<h3
									style={{
										fontSize: "16px",
										fontWeight: 700,
										color: "var(--text-primary)",
									}}
								>
									Confirm Sign Out
								</h3>
								<p
									style={{
										fontSize: "12.5px",
										color: "var(--text-muted)",
										marginTop: "2px",
									}}
								>
									Are you sure you want to log out?
								</p>
							</div>
						</div>

						<p
							style={{
								fontSize: "13.5px",
								color: "var(--text-label)",
								lineHeight: 1.5,
							}}
						>
							You are about to sign out of your Workstream session. You will be
							redirected to the login screen.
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
								disabled={isLoggingOut}
								onClick={() => {
									if (!isLoggingOut) setShowSignOutConfirm(false);
								}}
								className="btn-secondary"
								style={{
									padding: "8px 16px",
									opacity: isLoggingOut ? 0.6 : 1,
									cursor: isLoggingOut ? "not-allowed" : "pointer",
								}}
							>
								Cancel
							</button>
							<button
								type="button"
								disabled={isLoggingOut}
								onClick={async () => {
									setIsLoggingOut(true);
									try {
										const accessToken =
											session?.accessToken ||
											localStorage.getItem("workstream_access_token");
										if (accessToken?.startsWith("mock_at_")) {
											sessionStorage.removeItem("workstream_logout_warning");
										} else if (!accessToken) {
											throw new Error("No backend access token is available.");
										} else {
											await api.post(
												"/auth/logout",
												{},
												{
													headers: {
														Authorization: `Bearer ${accessToken}`,
													},
												},
											);
											sessionStorage.removeItem("workstream_logout_warning");
										}
									} catch (error) {
										console.error("Backend logout failed:", error);
										try {
											sessionStorage.setItem("workstream_logout_warning", "1");
										} catch (storageError) {
											console.error(
												"Could not persist backend logout warning:",
												storageError,
											);
										}
									}
									try {
										sessionStorage.setItem("workstream_logout_toast", "1");
										localStorage.removeItem("workstream_access_token");
										localStorage.removeItem("workstream_refresh_token");
									} catch (storageError) {
										console.error(
											"Could not clear local authentication state:",
											storageError,
										);
									}
									await signOut({ callbackUrl: "/auth/login?logged_out=true" });
								}}
								style={{
									padding: "8px 16px",
									borderRadius: "8px",
									border: "none",
									background: "#dc2626",
									color: "#ffffff",
									fontSize: "13.5px",
									fontWeight: 600,
									cursor: isLoggingOut ? "not-allowed" : "pointer",
									boxShadow: "0 1px 3px rgba(220, 38, 38, 0.3)",
									opacity: isLoggingOut ? 0.85 : 1,
									display: "inline-flex",
									alignItems: "center",
									gap: "8px",
								}}
							>
								{isLoggingOut ? (
									<>
										<Loader2
											size={15}
											style={{ animation: "spin 0.8s linear infinite" }}
										/>
										<span>Signing out...</span>
									</>
								) : (
									<span>Yes, Sign Out</span>
								)}
							</button>
						</div>
					</div>
				</div>
			)}
			{/* Edit Profile Modal */}
			{showEditProfileModal && (
				<div
					aria-modal="true"
					role="dialog"
					tabIndex={-1}
					style={{
						position: "fixed",
						inset: 0,
						background: "rgba(15, 23, 42, 0.55)",
						backdropFilter: "blur(4px)",
						display: "flex",
						alignItems: "center",
						justifyContent: "center",
						zIndex: 2000,
						padding: "16px",
					}}
					onKeyDown={(e) => {
						if (e.key === "Escape") handleCloseEditProfile();
					}}
				>
					<div
						style={{
							background: "var(--bg-surface)",
							border: "1px solid var(--border-color)",
							borderRadius: "16px",
							padding: "22px 24px",
							maxWidth: "440px",
							width: "100%",
							display: "flex",
							flexDirection: "column",
							gap: "16px",
							boxShadow: "var(--shadow-modal)",
							animation: "slideInToast 0.2s cubic-bezier(0.16, 1, 0.3, 1)",
						}}
					>
						{/* Header */}
						<div
							style={{
								display: "flex",
								justifyContent: "space-between",
								alignItems: "center",
							}}
						>
							<div
								style={{ display: "flex", alignItems: "center", gap: "12px" }}
							>
								<Avatar
									name={editProfileName || currentDisplayName}
									size={38}
								/>
								<div>
									<h3
										style={{
											fontSize: "16px",
											fontWeight: 700,
											color: "var(--text-primary)",
											margin: 0,
										}}
									>
										Edit Profile
									</h3>
									<p
										style={{
											fontSize: "12px",
											color: "var(--text-muted)",
											margin: "2px 0 0",
										}}
									>
										Update your display name
									</p>
								</div>
							</div>
							<button
								type="button"
								onClick={handleCloseEditProfile}
								style={{
									background: "none",
									border: "none",
									color: "#94a3b8",
									cursor: "pointer",
									padding: "4px",
									display: "flex",
									alignItems: "center",
									borderRadius: "6px",
								}}
							>
								<X size={18} />
							</button>
						</div>

						<form
							onSubmit={handleSaveProfile}
							style={{ display: "flex", flexDirection: "column", gap: "12px" }}
						>
							{/* Display Name */}
							<div
								style={{ display: "flex", flexDirection: "column", gap: "4px" }}
							>
								<label
									htmlFor="profile-name-input"
									style={{
										fontSize: "11px",
										fontWeight: 700,
										textTransform: "uppercase",
										letterSpacing: "0.05em",
										color: "var(--text-label)",
									}}
								>
									Display Name
								</label>
								<div style={{ position: "relative" }}>
									<UserIcon
										size={15}
										style={{
											position: "absolute",
											left: "12px",
											top: "50%",
											transform: "translateY(-50%)",
											color: profileNameError ? "#ef4444" : "#94a3b8",
											pointerEvents: "none",
										}}
									/>
									<input
										id="profile-name-input"
										type="text"
										value={editProfileName}
										onChange={(e) => {
											const val = e.target.value;
											setEditProfileName(val);
											const trimmed = val.trim();
											if (trimmed.length === 0) {
												setProfileNameError("Name cannot be empty");
											} else if (trimmed.length === 1) {
												setProfileNameError(
													"Name must be at least 2 characters",
												);
											} else {
												setProfileNameError(null);
											}
										}}
										placeholder="Your display name"
										className="tf-input"
										style={{
											width: "100%",
											boxSizing: "border-box",
											paddingLeft: "36px",
											paddingRight: "12px",
											height: "40px",
											fontSize: "13.5px",
											borderRadius: "8px",
											border: profileNameError
												? "1.5px solid #ef4444"
												: "1px solid var(--border-strong)",
										}}
									/>
								</div>
								{/* Fixed height slot so error never expands/shrinks or jumps the modal form */}
								<div style={{ minHeight: "18px", marginTop: "2px" }}>
									{profileNameError ? (
										<span
											style={{
												fontSize: "11.5px",
												color: "#ef4444",
												display: "flex",
												alignItems: "center",
												gap: "4px",
												lineHeight: "16px",
											}}
										>
											<AlertCircle size={12} /> {profileNameError}
										</span>
									) : null}
								</div>
							</div>

							{/* Email — read-only */}
							<div
								style={{ display: "flex", flexDirection: "column", gap: "4px" }}
							>
								<label
									htmlFor="profile-email-input"
									style={{
										fontSize: "11px",
										fontWeight: 700,
										textTransform: "uppercase",
										letterSpacing: "0.05em",
										color: "var(--text-label)",
										display: "flex",
										alignItems: "center",
										gap: "6px",
									}}
								>
									Email Address
									<span
										style={{
											fontSize: "9px",
											background: "var(--bg-muted)",
											color: "var(--text-faint)",
											border: "1px solid var(--border-color)",
											padding: "1px 5px",
											borderRadius: "4px",
											fontWeight: 600,
											letterSpacing: "0.06em",
										}}
									>
										LOCKED
									</span>
								</label>
								<div style={{ position: "relative" }}>
									<Mail
										size={15}
										style={{
											position: "absolute",
											left: "12px",
											top: "50%",
											transform: "translateY(-50%)",
											color: "#cbd5e1",
											pointerEvents: "none",
										}}
									/>
									<Lock
										size={13}
										style={{
											position: "absolute",
											right: "12px",
											top: "50%",
											transform: "translateY(-50%)",
											color: "#cbd5e1",
											pointerEvents: "none",
										}}
									/>
									<input
										id="profile-email-input"
										type="email"
										value={editProfileEmail}
										disabled
										style={{
											width: "100%",
											boxSizing: "border-box",
											paddingLeft: "36px",
											paddingRight: "32px",
											height: "40px",
											fontSize: "13.5px",
											borderRadius: "8px",
											border: "1px solid var(--border-color)",
											background: "var(--bg-subtle)",
											color: "var(--text-faint)",
											cursor: "not-allowed",
										}}
									/>
								</div>
								<span
									style={{
										fontSize: "11.5px",
										color: "#94a3b8",
										marginTop: "2px",
									}}
								>
									Email cannot be changed. Contact your admin to update.
								</span>
							</div>

							{/* Actions */}
							<div
								style={{
									display: "flex",
									justifyContent: "flex-end",
									gap: "10px",
									paddingTop: "14px",
									borderTop: "1px solid var(--border-subtle)",
									marginTop: "4px",
								}}
							>
								<button
									type="button"
									onClick={handleCloseEditProfile}
									className="btn-secondary"
									style={{ padding: "8px 18px" }}
								>
									Cancel
								</button>
								<button
									type="submit"
									disabled={
										updateUserMutation.isPending ||
										editProfileName.trim().length < 2 ||
										editProfileName.trim() === currentDisplayName.trim()
									}
									className="btn-primary"
									style={{
										padding: "8px 20px",
										opacity:
											updateUserMutation.isPending ||
											editProfileName.trim().length < 2 ||
											editProfileName.trim() === currentDisplayName.trim()
												? 0.5
												: 1,
										cursor:
											updateUserMutation.isPending ||
											editProfileName.trim().length < 2 ||
											editProfileName.trim() === currentDisplayName.trim()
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

			{/* Change Password Modal */}
			{showChangePasswordModal && (
				<div
					aria-modal="true"
					role="dialog"
					tabIndex={-1}
					style={{
						position: "fixed",
						inset: 0,
						background: "rgba(15, 23, 42, 0.55)",
						backdropFilter: "blur(4px)",
						display: "flex",
						alignItems: "center",
						justifyContent: "center",
						zIndex: 2000,
						padding: "16px",
					}}
					onKeyDown={(e) => {
						if (e.key === "Escape") handleCloseChangePassword();
					}}
				>
					<div
						style={{
							background: "var(--bg-surface)",
							border: "1px solid var(--border-color)",
							borderRadius: "16px",
							padding: "22px 24px",
							maxWidth: "440px",
							width: "100%",
							display: "flex",
							flexDirection: "column",
							gap: "16px",
							boxShadow:
								"0 20px 50px rgba(15, 23, 42, 0.18), 0 4px 12px rgba(15, 23, 42, 0.08)",
							animation: "slideInToast 0.2s cubic-bezier(0.16, 1, 0.3, 1)",
						}}
					>
						{/* Header */}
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
										background: "var(--tint-amber-bg)",
										color: "var(--tint-amber-text)",
										display: "flex",
										alignItems: "center",
										justifyContent: "center",
									}}
								>
									<Key size={18} />
								</div>
								<div>
									<h3
										style={{
											fontSize: "16px",
											fontWeight: 700,
											color: "var(--text-primary)",
											margin: 0,
										}}
									>
										Change Password
									</h3>
									<p
										style={{
											fontSize: "12px",
											color: "var(--text-muted)",
											margin: "2px 0 0",
										}}
									>
										Choose a strong, unique password
									</p>
								</div>
							</div>
							<button
								type="button"
								onClick={handleCloseChangePassword}
								style={{
									background: "none",
									border: "none",
									color: "#94a3b8",
									cursor: "pointer",
									padding: "4px",
									display: "flex",
									alignItems: "center",
									borderRadius: "6px",
								}}
							>
								<X size={18} />
							</button>
						</div>

						{/* Fixed height general error slot so modal never expands or jumps */}
						<div
							style={{
								height: "18px",
								minHeight: "18px",
								maxHeight: "18px",
								overflow: "hidden",
								display: "flex",
								alignItems: "center",
							}}
						>
							{pwError && (
								<div
									style={{
										display: "flex",
										alignItems: "center",
										gap: "6px",
										color: "#dc2626",
										fontSize: "12px",
										fontWeight: 600,
										lineHeight: "18px",
									}}
								>
									<AlertCircle size={13} style={{ flexShrink: 0 }} />
									<span
										style={{
											overflow: "hidden",
											textOverflow: "ellipsis",
											whiteSpace: "nowrap",
										}}
									>
										{pwError}
									</span>
								</div>
							)}
						</div>

						<form
							onSubmit={handleChangePassword}
							style={{ display: "flex", flexDirection: "column", gap: "10px" }}
						>
							{[
								{
									id: "curr-password-input",
									label: "Current Password",
									value: currPassword,
									setter: (val: string) => {
										setCurrPassword(val);
										setPwError(null);
									},
									show: showCurrPass,
									toggle: () => setShowCurrPass((v) => !v),
									placeholder: "Enter your current password",
									hint: null,
								},
								{
									id: "new-password-input",
									label: "New Password",
									value: newPassword,
									setter: (val: string) => {
										setNewPassword(val);
										setPwError(null);
									},
									show: showNewPass,
									toggle: () => setShowNewPass((v) => !v),
									placeholder: "Min. 6 characters",
									hint:
										newPassword.length > 0 && newPassword.length < 6 ? (
											<span
												style={{
													fontSize: "11px",
													fontWeight: 600,
													color: "#ef4444",
													lineHeight: "16px",
													display: "flex",
													alignItems: "center",
													gap: "4px",
												}}
											>
												<AlertCircle size={12} /> Min. 6 characters required
											</span>
										) : newPassword.length >= 6 &&
											newPassword === currPassword ? (
											<span
												style={{
													fontSize: "11px",
													fontWeight: 600,
													color: "#ef4444",
													lineHeight: "16px",
													display: "flex",
													alignItems: "center",
													gap: "4px",
												}}
											>
												<AlertCircle size={12} /> Must be different from current
											</span>
										) : null,
								},
								{
									id: "confirm-password-input",
									label: "Confirm New Password",
									value: confirmPassword,
									setter: (val: string) => {
										setConfirmPassword(val);
										setPwError(null);
									},
									show: showConfirmPass,
									toggle: () => setShowConfirmPass((v) => !v),
									placeholder: "Re-type new password",
									hint:
										confirmPassword.length > 0 ? (
											<span
												style={{
													fontSize: "11px",
													fontWeight: 600,
													color:
														confirmPassword === newPassword
															? "#10b981"
															: "#ef4444",
													lineHeight: "16px",
													display: "flex",
													alignItems: "center",
													gap: "4px",
												}}
											>
												{confirmPassword === newPassword ? (
													"✓ Passwords match"
												) : (
													<>
														<AlertCircle size={12} /> Passwords do not match
													</>
												)}
											</span>
										) : null,
								},
							].map((field) => (
								<div
									key={field.id}
									style={{
										display: "flex",
										flexDirection: "column",
										gap: "3px",
									}}
								>
									<label
										htmlFor={field.id}
										style={{
											fontSize: "11px",
											fontWeight: 700,
											textTransform: "uppercase",
											letterSpacing: "0.05em",
											color: "var(--text-label)",
										}}
									>
										{field.label}
									</label>
									<div style={{ position: "relative" }}>
										<Lock
											size={14}
											style={{
												position: "absolute",
												left: "12px",
												top: "50%",
												transform: "translateY(-50%)",
												color: "#94a3b8",
												pointerEvents: "none",
											}}
										/>
										<input
											id={field.id}
											type={field.show ? "text" : "password"}
											value={field.value}
											onChange={(e) => field.setter(e.target.value)}
											placeholder={field.placeholder}
											required
											className="tf-input"
											style={{
												width: "100%",
												boxSizing: "border-box",
												paddingLeft: "36px",
												paddingRight: "40px",
												height: "38px",
												fontSize: "13px",
												borderRadius: "8px",
												border: "1px solid var(--border-strong)",
											}}
										/>
										<button
											type="button"
											onClick={field.toggle}
											aria-label="Toggle visibility"
											style={{
												position: "absolute",
												right: "10px",
												top: "50%",
												transform: "translateY(-50%)",
												background: "none",
												border: "none",
												color: "#94a3b8",
												cursor: "pointer",
												display: "flex",
												alignItems: "center",
												padding: "2px",
											}}
										>
											{field.show ? <EyeOff size={15} /> : <Eye size={15} />}
										</button>
									</div>
									{/* Fixed height slot so error or hint NEVER expands/shrinks or jumps the modal */}
									<div
										style={{
											height: "16px",
											minHeight: "16px",
											maxHeight: "16px",
											overflow: "hidden",
											marginTop: "2px",
										}}
									>
										{field.hint}
									</div>
								</div>
							))}

							{/* Actions */}
							<div
								style={{
									display: "flex",
									justifyContent: "flex-end",
									gap: "10px",
									paddingTop: "12px",
									borderTop: "1px solid var(--border-subtle)",
									marginTop: "2px",
								}}
							>
								<button
									type="button"
									onClick={handleCloseChangePassword}
									className="btn-secondary"
									style={{ padding: "8px 18px" }}
								>
									Cancel
								</button>
								<button
									type="submit"
									disabled={
										updateUserMutation.isPending ||
										!currPassword.trim() ||
										!newPassword.trim() ||
										newPassword.length < 6 ||
										newPassword !== confirmPassword ||
										newPassword === currPassword
									}
									className="btn-primary"
									style={{
										padding: "8px 20px",
										opacity:
											updateUserMutation.isPending ||
											!currPassword.trim() ||
											!newPassword.trim() ||
											newPassword.length < 6 ||
											newPassword !== confirmPassword ||
											newPassword === currPassword
												? 0.5
												: 1,
										cursor:
											updateUserMutation.isPending ||
											!currPassword.trim() ||
											!newPassword.trim() ||
											newPassword.length < 6 ||
											newPassword !== confirmPassword ||
											newPassword === currPassword
												? "not-allowed"
												: "pointer",
										transition: "all 0.15s ease",
									}}
								>
									{updateUserMutation.isPending
										? "Updating..."
										: "Update Password"}
								</button>
							</div>
						</form>
					</div>
				</div>
			)}
		</>
	);
}
