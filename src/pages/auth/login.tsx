import { AlertCircle, ArrowLeft, Eye, EyeOff } from "lucide-react";
import Head from "next/head";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/router";
import { getSession, signIn } from "next-auth/react";
import { useEffect, useRef, useState } from "react";
import api from "@/lib/axios";
import { toast } from "@/lib/toast";
import BrandLogo from "@/components/common/BrandLogo";
import ThemeToggle from "@/components/common/ThemeToggle";

export default function Login() {
	const router = useRouter();
	const [email, setEmail] = useState("");
	const [password, setPassword] = useState("");
	const [showPass, setShowPass] = useState(false);
	const [loading, setLoading] = useState(false);
	const [error, setError] = useState<string | null>(null);
	const logoutToastShownRef = useRef(false);
	const activationToastShownRef = useRef(false);

	// Handle prefilled email and activation notifications from query parameters
	useEffect(() => {
		if (typeof window !== "undefined") {
			try {
				const params = new URLSearchParams(window.location.search);
				const paramEmail = params.get("email");
				if (paramEmail && !email) {
					setEmail(paramEmail);
				}
			} catch {}
		}

		if (
			typeof router.query.email === "string" &&
			router.query.email.trim() &&
			!email
		) {
			setEmail(router.query.email.trim());
		}
	}, [router.query.email, email]);

	// Show activation feedback once when redirected from the HTMX invite page.
	useEffect(() => {
		if (activationToastShownRef.current) return;
		const activated =
			router.query.activated === "true" ||
			(typeof window !== "undefined" &&
				new URLSearchParams(window.location.search).get("activated") ===
					"true");
		if (!activated) return;

		activationToastShownRef.current = true;
		toast.success(
			"Account activated successfully. Sign in with your new password.",
		);
		const activatedEmail =
			(typeof router.query.email === "string" && router.query.email) ||
			(typeof window !== "undefined"
				? new URLSearchParams(window.location.search).get("email")
				: "");
		router.replace(
			{
				pathname: "/auth/login",
				query: activatedEmail ? { email: activatedEmail } : undefined,
			},
			undefined,
			{ shallow: true },
		);
	}, [router.query.activated, router.query.email, router.replace]);

	// Display logout toast if redirected from sign out
	useEffect(() => {
		if (logoutToastShownRef.current) return;

		const hasSessionFlag =
			typeof window !== "undefined" &&
			sessionStorage.getItem("workstream_logout_toast") === "1";
		const hasLogoutWarning =
			typeof window !== "undefined" &&
			sessionStorage.getItem("workstream_logout_warning") === "1";
		const hasLoggedOutQuery =
			router.query.logged_out === "true" || router.query.logout === "true";

		if (hasLogoutWarning) {
			try {
				sessionStorage.removeItem("workstream_logout_warning");
			} catch (error) {
				console.error("Could not clear backend logout warning:", error);
			}
			toast.warning(
				"Your browser session ended, but the server could not revoke the refresh token. Please try again or contact an administrator.",
				"Server logout incomplete",
			);
		}

		if (hasLoggedOutQuery || hasSessionFlag) {
			logoutToastShownRef.current = true;
			try {
				sessionStorage.removeItem("workstream_logout_toast");
			} catch (error) {
				console.error("Could not clear logout confirmation:", error);
			}
			if (hasLoggedOutQuery) {
				router.replace("/auth/login", undefined, { shallow: true });
			}
			toast.success("Signed out successfully. See you soon!");
		}
	}, [router.query.logged_out, router.query.logout, router.replace]);

	const handleLogin = async (e: React.FormEvent) => {
		e.preventDefault();
		setError(null);
		setLoading(true);

		try {
			const cleanEmail = email.trim().toLowerCase();
			let profile: any = null;
			let accessToken = "";
			let refreshToken = "";

			// 1. Directly call POST /auth/login on backend (or mock route)
			try {
				const loginRes = await api.post("/auth/login", {
					email: cleanEmail,
					password,
				});

				if (loginRes.data) {
					accessToken = loginRes.data.access_token || "";
					refreshToken = loginRes.data.refresh_token || "";

					if (accessToken) {
						localStorage.setItem("workstream_access_token", accessToken);
					}
					if (refreshToken) {
						localStorage.setItem("workstream_refresh_token", refreshToken);
					}

					if (loginRes.data.user) {
						profile = loginRes.data.user;
					} else if (accessToken) {
						const meRes = await api.get("/auth/me", {
							headers: {
								Authorization: `Bearer ${accessToken}`,
							},
						});
						profile = meRes.data;
					}
				}
			} catch (apiErr: any) {
				const errMsg =
					apiErr.response?.data?.detail ||
					apiErr.response?.data?.message ||
					apiErr.response?.data?.error ||
					apiErr.message;

				// If 404, allow NextAuth fallback for legacy mock server; otherwise show backend error directly
				if (apiErr.response?.status !== 404) {
					setError(
						errMsg || "Invalid credentials. Please verify and try again.",
					);
					toast.error(
						errMsg || "Invalid credentials. Please verify and try again.",
					);
					setLoading(false);
					return;
				}
			}

			if (typeof window !== "undefined") {
				try {
					const raw = localStorage.getItem("workstream_dynamic_users");
					if (raw) {
						document.cookie = `workstream_dynamic_users=${encodeURIComponent(
							raw,
						)}; path=/; max-age=2592000; SameSite=Lax`;
					}
				} catch {}
			}

			// 2. Establish NextAuth session so useSession() and AuthShell work seamlessly
			const signInPayload: Record<string, any> = {
				redirect: false,
				email: cleanEmail,
				password,
			};

			if (profile) {
				signInPayload.preAuthUser = JSON.stringify(profile);
				signInPayload.accessToken = accessToken;
				signInPayload.refreshToken = refreshToken;
			}

			const res = await signIn("credentials", signInPayload);

			if (!res || res.error) {
				const errMsg =
					res?.error || "Invalid credentials. Please verify and try again.";
				setError(errMsg);
				toast.error(errMsg);
				setLoading(false);
				return;
			}

			const session = await getSession();
			const role = profile?.role || session?.user?.role || "member";
			const userName = profile?.name || session?.user?.name || "User";
			toast.success(`Welcome back, ${userName}! Signed in successfully.`);

			const callbackUrl = router.query.callbackUrl as string;

			if (callbackUrl && !callbackUrl.includes("/auth")) {
				if (role === "admin" && callbackUrl.startsWith("/member")) {
					await router.push("/admin/dashboard");
				} else if (role !== "admin" && callbackUrl.startsWith("/admin")) {
					await router.push("/member/dashboard");
				} else {
					await router.push(callbackUrl);
				}
			} else if (role === "admin") {
				await router.push("/admin/dashboard");
			} else {
				await router.push("/member/dashboard");
			}
		} catch (err: unknown) {
			const msg =
				err instanceof Error
					? err.message
					: "An unexpected authentication error occurred.";
			setError(msg);
			toast.error(msg);
			setLoading(false);
		}
	};

	return (
		<>
			<Head>
				<title>Sign In — Workstream</title>
				<meta
					name="description"
					content="Sign in to your Workstream project and task management workspace."
				/>
				<meta
					name="viewport"
					content="width=device-width, initial-scale=1.0, maximum-scale=1.0"
				/>
				<link rel="preload" as="image" href="/login-illustration.jpg" />
				<link rel="preload" as="image" href="/register-illustration.jpg" />
				<link rel="prefetch" href="/auth/register" />
				<style>{`
					@import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&display=swap');
					*, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }
					html, body { height: 100%; min-height: 100%; font-family: 'Inter', system-ui, sans-serif; background: var(--bg-subtle); color: var(--text-primary); }
					@keyframes spin { to { transform: rotate(360deg); } }
					@keyframes fadeUp { from { opacity: 0; transform: translateY(8px); } to { opacity: 1; transform: none; } }

					.lg-root { display: flex; height: 100vh; width: 100vw; min-height: 100vh; overflow: hidden; }
					.lg-side { width: 50%; flex-shrink: 0; background: var(--bg-surface); display: flex; flex-direction: column; overflow-y: auto; overflow-x: hidden; border-right: 1px solid var(--border-color); box-sizing: border-box; }
					.lg-img  { width: 50%; flex-shrink: 0; position: relative; overflow: hidden; background: #0b0f19; }
					.lg-bar  { padding: 24px 40px 0; flex-shrink: 0; box-sizing: border-box; }
					.lg-body { flex: 1; display: flex; flex-direction: column; align-items: center; justify-content: center; padding: 24px 36px 40px; width: 100%; box-sizing: border-box; }
					.lg-form { width: 100%; max-width: 420px; margin: 0 auto; display: flex; flex-direction: column; gap: 16px; box-sizing: border-box; }

					.back-link { display: inline-flex; align-items: center; gap: 6px; font-size: 12px; font-weight: 600; color: var(--text-muted); text-decoration: none; transition: color .15s; }
					.back-link:hover { color: #7c3aed; }

					.fg { display: flex; flex-direction: column; width: 100%; }
					.fg label { font-size: 11.5px; font-weight: 700; text-transform: uppercase; letter-spacing: .05em; color: var(--text-label); margin-bottom: 6px; }

					.input-wrap { position: relative; width: 100%; display: flex; align-items: center; }

					.input-field {
						width: 100%;
						height: 44px;
						padding: 0 40px 0 38px;
						border: 1px solid var(--border-strong);
						border-radius: 8px;
						background: var(--bg-surface);
						color: var(--text-primary);
						font-size: 14px;
						font-family: inherit;
						outline: none;
						transition: border-color .15s, box-shadow .15s;
					}
					.input-field:focus {
						border-color: #7c3aed;
						box-shadow: 0 0 0 3px rgba(124, 58, 237, 0.15);
					}
					.input-field::placeholder { color: var(--text-faint); }

					.left-icon {
						position: absolute;
						left: 12px;
						top: 50%;
						transform: translateY(-50%);
						color: var(--text-faint);
						pointer-events: none;
						display: flex;
						align-items: center;
						justifyContent: center;
					}

					.right-btn {
						position: absolute;
						right: 10px;
						top: 50%;
						transform: translateY(-50%);
						background: none;
						border: none;
						color: var(--text-faint);
						cursor: pointer;
						display: flex;
						align-items: center;
						justifyContent: center;
						padding: 4px;
						transition: color .15s;
					}
					.right-btn:hover { color: var(--text-label); }

					.cb-row { display: flex; align-items: center; justify-content: space-between; margin-top: 2px; }
					.cb { display: flex; align-items: center; gap: 8px; cursor: pointer; user-select: none; }
					.cb-box { width: 16px; height: 16px; border-radius: 4px; border: 1.5px solid #cbd5e1; background: var(--bg-surface); display: flex; align-items: center; justify-content: center; flex-shrink: 0; transition: all .15s; }
					.cb-box.on { background: #7c3aed; border-color: #7c3aed; }

					.btn-main {
						width: 100%; height: 44px; border-radius: 8px; border: none;
						background: #7c3aed;
						color: #fff; font-size: 14px; font-weight: 700; font-family: inherit;
						cursor: pointer;
						box-shadow: 0 2px 8px rgba(124, 58, 237, 0.35);
						display: flex; align-items: center; justify-content: center; gap: 8px;
						transition: background .15s, transform .15s;
					}
					.btn-main:hover:not(:disabled) { background: #6d28d9; transform: translateY(-1px); }
					.btn-main:disabled { opacity: .65; cursor: not-allowed; }

					.btn-goog {
						width: 100%; height: 44px; border-radius: 8px;
						border: 1px solid var(--border-strong);
						background: var(--bg-surface);
						color: var(--text-secondary); font-size: 13.5px; font-weight: 600; font-family: inherit;
						cursor: pointer; display: flex; align-items: center; justify-content: center; gap: 9px;
						box-shadow: 0 1px 2px rgba(0,0,0,0.03);
						transition: background .15s, border-color .15s;
					}
					.btn-goog:hover { background: var(--bg-subtle); border-color: var(--text-faint); }

					.div-line { display: flex; align-items: center; gap: 10px; width: 100%; }
					.div-line span { flex: 1; height: 1px; background: #e2e8f0; }
					.div-line p { font-size: 11px; font-weight: 700; color: var(--text-faint); letter-spacing: .06em; text-transform: uppercase; }

					.demo-badge-btn {
						font-size: 12px;
						padding: 5px 10px;
						border-radius: 6px;
						border: 1px solid var(--border-color);
						background: var(--bg-subtle);
						color: var(--text-label);
						font-weight: 600;
						cursor: pointer;
						transition: all 0.15s;
					}
					.demo-badge-btn:hover {
						background: #f5f3ff;
						border-color: #ddd6fe;
						color: #7c3aed;
					}

					@media (max-width: 840px) {
						.lg-root { flex-direction: column; height: auto; min-height: 100vh; }
						.lg-img  { display: none; }
						.lg-side { width: 100%; min-height: 100vh; border-right: none; }
						.lg-bar  { padding: 20px 24px 0; }
						.lg-body { padding: 24px 24px 40px; }
					}
				`}</style>
			</Head>

			<div
				className="auth-root lg-root"
				style={{
					display: "flex",
					height: "100vh",
					width: "100vw",
					minHeight: "100vh",
					overflow: "hidden",
				}}
			>
				{/* ── Left: Form (Light Surface) ────────────────────── */}
				<div
					className="auth-side lg-side"
					style={{
						width: "50%",
						flexShrink: 0,
						background: "var(--bg-surface)",
						display: "flex",
						flexDirection: "column",
						overflowY: "auto",
						overflowX: "hidden",
						borderRight: "1px solid var(--border-color)",
					}}
				>
					<div
						className="auth-bar lg-bar"
						style={{
							padding: "24px 40px 0",
							flexShrink: 0,
							boxSizing: "border-box",
							display: "flex",
							alignItems: "center",
							justifyContent: "space-between",
						}}
					>
						<Link href="/" className="back-link">
							<ArrowLeft size={14} /> Back to Home
						</Link>
						<ThemeToggle size={34} />
					</div>

					<div
						className="auth-body lg-body"
						style={{
							flex: 1,
							display: "flex",
							flexDirection: "column",
							alignItems: "center",
							justifyContent: "center",
							padding: "24px 36px 40px",
							width: "100%",
							boxSizing: "border-box",
						}}
					>
						<div
							className="auth-form-card lg-form anim-bottom-to-right"
							style={{
								width: "100%",
								maxWidth: "420px",
								margin: "0 auto",
								display: "flex",
								flexDirection: "column",
								gap: "16px",
								boxSizing: "border-box",
							}}
						>
							{/* Workstream Brand Logo */}
							<div
								style={{
									display: "flex",
									alignItems: "center",
									marginBottom: "10px",
								}}
							>
								<Link
									href="/"
									style={{
										textDecoration: "none",
										display: "inline-flex",
									}}
								>
									<BrandLogo height={38} />
								</Link>
							</div>

							<div style={{ marginBottom: 4 }}>
								<h1
									style={{
										fontSize: 24,
										fontWeight: 800,
										color: "var(--text-primary)",
										letterSpacing: "-.03em",
										marginBottom: 4,
									}}
								>
									Sign in to your account
								</h1>
								<p style={{ fontSize: 13.5, color: "var(--text-muted)" }}>
									Access your projects, deliverables, and team activities.
								</p>
							</div>

							{error && (
								<div
									style={{
										padding: "10px 14px",
										borderRadius: "8px",
										background: "var(--tint-red-bg)",
										border: "1px solid var(--tint-red-border)",
										color: "#dc2626",
										fontSize: "13px",
										fontWeight: 500,
										display: "flex",
										alignItems: "center",
										gap: "8px",
										animation: "fadeUp 0.2s ease",
									}}
								>
									<AlertCircle size={16} style={{ flexShrink: 0 }} />
									<span>{error}</span>
								</div>
							)}

							<form
								onSubmit={handleLogin}
								style={{
									display: "flex",
									flexDirection: "column",
									gap: 14,
									width: "100%",
								}}
							>
								{/* Email */}
								<div className="fg">
									<label htmlFor="login-email">Work Email</label>
									<div className="input-wrap">
										<span className="left-icon">
											<svg
												width="15"
												height="12"
												viewBox="0 0 20 16"
												fill="none"
												aria-hidden="true"
											>
												<rect
													x=".5"
													y=".5"
													width="19"
													height="15"
													rx="2.5"
													stroke="currentColor"
													strokeWidth="1.4"
												/>
												<path
													d="M1 1l9 7 9-7"
													stroke="currentColor"
													strokeWidth="1.4"
													strokeLinecap="round"
												/>
											</svg>
										</span>
										<input
											id="login-email"
											className="input-field has-left-icon"
											type="email"
											value={email}
											onChange={(e) => setEmail(e.target.value)}
											placeholder="alice@workstream.io"
											required
											style={{ paddingLeft: "42px", paddingRight: "14px" }}
										/>
									</div>
								</div>

								{/* Password */}
								<div className="fg">
									<label htmlFor="login-pw">Password</label>
									<div className="input-wrap">
										<span className="left-icon">
											<svg
												width="13"
												height="15"
												viewBox="0 0 12 14"
												fill="none"
												aria-hidden="true"
											>
												<rect
													x=".5"
													y="5.5"
													width="11"
													height="8"
													rx="1.5"
													stroke="currentColor"
													strokeWidth="1.4"
												/>
												<path
													d="M3 5.5V4a3 3 0 1 1 6 0v1.5"
													stroke="currentColor"
													strokeWidth="1.4"
													strokeLinecap="round"
												/>
											</svg>
										</span>
										<input
											id="login-pw"
											className="input-field has-left-icon"
											type={showPass ? "text" : "password"}
											value={password}
											onChange={(e) => setPassword(e.target.value)}
											placeholder="Enter password"
											required
											style={{ paddingLeft: "42px", paddingRight: "40px" }}
										/>
										<button
											type="button"
											className="right-btn"
											aria-label="Toggle password"
											onClick={() => setShowPass((v) => !v)}
											style={{
												display: "flex",
												alignItems: "center",
												justifyContent: "center",
											}}
										>
											{showPass ? <EyeOff size={16} /> : <Eye size={16} />}
										</button>
									</div>
								</div>

								<button
									className="btn-main"
									type="submit"
									id="login-submit"
									disabled={loading}
									style={{ marginTop: 8 }}
								>
									{loading ? "Signing in…" : "Sign In to Workspace"}
								</button>

								<p
									style={{
										textAlign: "center",
										fontSize: 13,
										color: "var(--text-muted)",
										marginTop: 4,
									}}
								>
									Don't have an account?{" "}
									<Link
										href="/auth/register"
										prefetch={true}
										style={{
											color: "#7c3aed",
											textDecoration: "none",
											fontWeight: 700,
										}}
									>
										Create one free
									</Link>
								</p>
							</form>
						</div>
					</div>
				</div>

				{/* ── Right: Clean Light Showcase ───────────────────── */}
				<div
					className="auth-img lg-img"
					style={{
						width: "50%",
						flexShrink: 0,
						position: "relative",
						overflow: "hidden",
						background: "#0b0f19",
					}}
				>
					<Image
						src="/login-illustration.jpg"
						alt="Workstream workspace"
						fill
						style={{ objectFit: "cover", objectPosition: "center" }}
						priority
					/>
					<div
						className="auth-showcase-card"
						style={{
							position: "absolute",
							bottom: 32,
							left: "50%",
							transform: "translateX(-50%)",
							width: "86%",
							maxWidth: 400,
							background: "var(--bg-surface)",
							border: "1px solid rgba(255, 255, 255, 0.7)",
							backdropFilter: "blur(12px)",
							borderRadius: "16px",
							padding: "24px 26px",
							boxShadow: "0 20px 45px rgba(0, 0, 0, 0.25)",
						}}
					>
						<div
							style={{
								width: 36,
								height: 4,
								background: "#7c3aed",
								borderRadius: 2,
								marginBottom: 18,
							}}
						/>
						<h2
							style={{
								fontSize: 22,
								fontWeight: 800,
								color: "var(--text-primary)",
								lineHeight: 1.3,
								letterSpacing: "-.03em",
								marginBottom: 10,
							}}
						>
							Your team's modern
							<br />
							<span style={{ color: "#7c3aed" }}>workspace hub.</span>
						</h2>
						<p
							style={{
								fontSize: 13.5,
								color: "var(--text-muted)",
								lineHeight: 1.6,
								marginBottom: 22,
							}}
						>
							Manage projects, assign deliverables to team collaborators, and
							track progress — with crisp role boundaries.
						</p>
						<div style={{ display: "flex", gap: 14 }}>
							{["Role-Scoped", "Real-Time", "Kanban Driven"].map((t) => (
								<span
									key={t}
									style={{
										fontSize: 11,
										fontWeight: 700,
										letterSpacing: ".04em",
										textTransform: "uppercase",
										color: "#7c3aed",
										background: "var(--tint-purple-bg)",
										border: "1px solid var(--tint-purple-border)",
										padding: "3px 8px",
										borderRadius: "6px",
									}}
								>
									{t}
								</span>
							))}
						</div>
					</div>
				</div>
			</div>
		</>
	);
}
