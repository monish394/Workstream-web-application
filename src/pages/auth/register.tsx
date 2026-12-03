import {
	AlertCircle,
	ArrowLeft,
	CheckCircle2,
	Eye,
	EyeOff,
	Lock,
	Mail,
	User,
	UserPlus,
} from "lucide-react";
import Head from "next/head";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/router";
import { useState } from "react";
import api from "@/lib/axios";
import BrandLogo from "@/components/common/BrandLogo";
import ThemeToggle from "@/components/common/ThemeToggle";

export default function Register() {
	const router = useRouter();
	const [name, setName] = useState("");
	const [email, setEmail] = useState("");
	const [password, setPassword] = useState("");
	const [confirm, setConfirm] = useState("");
	const [showPass, setShowPass] = useState(false);
	const [showConfirm, setShowConfirm] = useState(false);
	const [loading, setLoading] = useState(false);
	const [error, setError] = useState<string | null>(null);
	const [successMsg, setSuccessMsg] = useState<string | null>(null);

	const handleSubmit = async (e: React.FormEvent) => {
		e.preventDefault();
		setError(null);
		setSuccessMsg(null);

		if (password !== confirm) {
			setError("Passwords do not match. Please verify and try again.");
			return;
		}

		if (password.length < 8) {
			setError("Password must be at least 8 characters long.");
			return;
		}

		setLoading(true);
		try {
			const cleanEmail = email.trim().toLowerCase();
			const cleanName = name.trim();
			const res = await api.post("/auth/register", {
				name: cleanName,
				email: cleanEmail,
				password,
			});

			try {
				const raw = localStorage.getItem("workstream_dynamic_users");
				const list = raw ? JSON.parse(raw) : [];
				const entry = {
					name: cleanName,
					email: cleanEmail,
					role: "member",
					password,
					id: res.data?.user?.id || res.data?.id || `user_${Date.now()}`,
				};
				const updated = [
					...list.filter(
						(u: { email?: string }) =>
							(u?.email || "").trim().toLowerCase() !== cleanEmail,
					),
					entry,
				];
				localStorage.setItem(
					"workstream_dynamic_users",
					JSON.stringify(updated),
				);
				document.cookie = `workstream_dynamic_users=${encodeURIComponent(
					JSON.stringify(updated),
				)}; path=/; max-age=2592000; SameSite=Lax`;
			} catch (e) {
				console.error("Failed to sync registered user to cookie:", e);
			}

			setSuccessMsg("Account created successfully! Redirecting to login…");
			setTimeout(() => {
				router.push("/auth/login");
			}, 1200);
		} catch (err: unknown) {
			const msg =
				err instanceof Error ? err.message : "An unexpected error occurred.";
			setError(msg);
		} finally {
			setLoading(false);
		}
	};

	return (
		<>
			<Head>
				<title>Create Account — Workstream</title>
				<meta
					name="description"
					content="Create your free Workstream account."
				/>
				<meta
					name="viewport"
					content="width=device-width, initial-scale=1.0, maximum-scale=1.0"
				/>
				<link rel="preload" as="image" href="/register-illustration.jpg" />
				<link rel="preload" as="image" href="/login-illustration.jpg" />
				<link rel="prefetch" href="/auth/login" />
				<style>{`
					@import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&display=swap');
					*, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }
					html, body { height: 100%; min-height: 100%; font-family: 'Inter', system-ui, sans-serif; background: var(--bg-subtle); color: var(--text-primary); }
					@keyframes spin { to { transform: rotate(360deg); } }
					@keyframes fadeUp { from { opacity: 0; transform: translateY(8px); } to { opacity: 1; transform: none; } }

					.rg-root { display: flex; height: 100vh; width: 100vw; min-height: 100vh; overflow: hidden; }
					.rg-side { width: 50%; flex-shrink: 0; background: var(--bg-surface); display: flex; flex-direction: column; overflow-y: auto; overflow-x: hidden; border-left: 1px solid var(--border-color); box-sizing: border-box; }
					.rg-img  { width: 50%; flex-shrink: 0; position: relative; overflow: hidden; background: #0b0f19; }
					.rg-bar  { padding: 24px 40px 0; flex-shrink: 0; box-sizing: border-box; }
					.rg-body { flex: 1; display: flex; flex-direction: column; align-items: center; justify-content: center; padding: 24px 36px 40px; width: 100%; box-sizing: border-box; }
					.rg-form { width: 100%; max-width: 420px; margin: 0 auto; display: flex; flex-direction: column; gap: 16px; box-sizing: border-box; }

					.back-link { display: inline-flex; align-items: center; gap: 6px; font-size: 12px; font-weight: 600; color: var(--text-muted); text-decoration: none; transition: color .15s; }
					.back-link:hover { color: #7c3aed; }

					.fg { display: flex; flex-direction: column; width: 100%; }
					.fg label { font-size: 11.5px; font-weight: 700; text-transform: uppercase; letter-spacing: .05em; color: var(--text-label); margin-bottom: 6px; }

					.fg-row {
						display: grid;
						grid-template-columns: 1fr 1fr;
						gap: 14px;
						width: 100%;
					}

					.input-wrap { position: relative; width: 100%; display: flex; align-items: center; }

					.left-icon {
						position: absolute;
						left: 14px;
						top: 50%;
						transform: translateY(-50%);
						color: var(--text-faint);
						display: flex;
						align-items: center;
						justify-content: center;
						pointer-events: none;
						z-index: 1;
					}

					.input-field {
						width: 100%;
						height: 44px;
						padding: 0 40px 0 14px;
						border: 1px solid var(--border-strong);
						border-radius: 8px;
						background: var(--bg-surface);
						color: var(--text-primary);
						font-size: 14px;
						font-family: inherit;
						outline: none;
						transition: border-color .15s, box-shadow .15s;
					}
					.input-field.has-left-icon {
						padding-left: 38px;
					}
					.input-field:focus {
						border-color: #7c3aed;
						box-shadow: 0 0 0 3px rgba(124, 58, 237, 0.15);
					}
					.input-field::placeholder { color: var(--text-faint); }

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

					@media (max-width: 840px) {
						.rg-root { flex-direction: column; height: auto; min-height: 100vh; }
						.rg-img  { display: none; }
						.rg-side { width: 100%; min-height: 100vh; border-left: none; }
						.rg-bar  { padding: 20px 24px 0; }
						.rg-body { padding: 24px 24px 40px; }
						.fg-row  { grid-template-columns: 1fr; }
					}
				`}</style>
			</Head>

			<div
				className="auth-root rg-root"
				style={{
					display: "flex",
					height: "100vh",
					width: "100vw",
					minHeight: "100vh",
					overflow: "hidden",
				}}
			>
				{/* ── Left: Showcase Illustration ──────────────────── */}
				<div
					className="auth-img rg-img"
					style={{
						width: "50%",
						flexShrink: 0,
						position: "relative",
						overflow: "hidden",
						background: "#0b0f19",
					}}
				>
					<Image
						src="/register-illustration.jpg"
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
							Start collaborating
							<br />
							<span style={{ color: "#7c3aed" }}>at full velocity.</span>
						</h2>
						<p
							style={{
								fontSize: 13.5,
								color: "var(--text-muted)",
								lineHeight: 1.6,
								marginBottom: 22,
							}}
						>
							Join thousands of agile product teams tracking deliverables with
							clear project boundaries and dedicated roles.
						</p>
						<div style={{ display: "flex", gap: 14 }}>
							{["Fast Setup", "Zero Friction", "Secure"].map((t) => (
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

				{/* ── Right: Form (Light Surface) ───────────────────── */}
				<div
					className="auth-side rg-side"
					style={{
						width: "50%",
						flexShrink: 0,
						background: "var(--bg-surface)",
						display: "flex",
						flexDirection: "column",
						overflowY: "auto",
						overflowX: "hidden",
						borderLeft: "1px solid var(--border-color)",
					}}
				>
					<div
						className="auth-bar rg-bar"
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
						className="auth-body rg-body"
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
							className="auth-form-card rg-form anim-bottom-to-right"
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
									Create your account
								</h1>
								<p style={{ fontSize: 13.5, color: "var(--text-muted)" }}>
									Get started with Workstream to manage projects and tasks
									seamlessly.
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
									}}
								>
									<AlertCircle size={16} style={{ flexShrink: 0 }} />
									<span>{error}</span>
								</div>
							)}

							{successMsg && (
								<div
									style={{
										padding: "10px 14px",
										borderRadius: "8px",
										background: "var(--tint-green-bg)",
										border: "1px solid var(--tint-green-border)",
										color: "#059669",
										fontSize: "13px",
										fontWeight: 600,
										display: "flex",
										alignItems: "center",
										gap: "8px",
									}}
								>
									<CheckCircle2 size={16} style={{ flexShrink: 0 }} />
									<span>{successMsg}</span>
								</div>
							)}

							<form
								onSubmit={handleSubmit}
								style={{
									display: "flex",
									flexDirection: "column",
									gap: 14,
									width: "100%",
								}}
							>
								<div className="fg">
									<label htmlFor="reg-name">Full Name</label>
									<div className="input-wrap">
										<span className="left-icon">
											<User size={15} />
										</span>
										<input
											id="reg-name"
											className="input-field has-left-icon"
											type="text"
											value={name}
											onChange={(e) => setName(e.target.value)}
											placeholder="e.g. Alex Morgan"
											required
										/>
									</div>
								</div>

								<div className="fg">
									<label htmlFor="reg-email">Work Email</label>
									<div className="input-wrap">
										<span className="left-icon">
											<Mail size={15} />
										</span>
										<input
											id="reg-email"
											className="input-field has-left-icon"
											type="email"
											value={email}
											onChange={(e) => setEmail(e.target.value)}
											placeholder="alex@workstream.io"
											required
										/>
									</div>
								</div>

								<div className="fg-row">
									<div className="fg">
										<label htmlFor="reg-pw">Password</label>
										<div className="input-wrap">
											<span className="left-icon">
												<Lock size={15} />
											</span>
											<input
												id="reg-pw"
												className="input-field has-left-icon"
												type={showPass ? "text" : "password"}
												value={password}
												onChange={(e) => setPassword(e.target.value)}
												placeholder="At least 8 chars"
												required
												minLength={8}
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

									<div className="fg">
										<label htmlFor="reg-confirm">Confirm Password</label>
										<div className="input-wrap">
											<span className="left-icon">
												<Lock size={15} />
											</span>
											<input
												id="reg-confirm"
												className="input-field has-left-icon"
												type={showConfirm ? "text" : "password"}
												value={confirm}
												onChange={(e) => setConfirm(e.target.value)}
												placeholder="Repeat password"
												required
											/>
											<button
												type="button"
												className="right-btn"
												aria-label="Toggle confirm password"
												onClick={() => setShowConfirm((v) => !v)}
												style={{
													display: "flex",
													alignItems: "center",
													justifyContent: "center",
												}}
											>
												{showConfirm ? <EyeOff size={16} /> : <Eye size={16} />}
											</button>
										</div>
									</div>
								</div>

								<button
									className="btn-main"
									type="submit"
									disabled={loading}
									style={{
										marginTop: 8,
										display: "flex",
										alignItems: "center",
										justifyContent: "center",
										gap: "8px",
									}}
								>
									<UserPlus size={16} />
									<span>
										{loading ? "Creating Account…" : "Create Account"}
									</span>
								</button>

								<p
									style={{
										textAlign: "center",
										fontSize: 13,
										color: "var(--text-muted)",
										marginTop: 4,
									}}
								>
									Already have an account?{" "}
									<Link
										href="/auth/login"
										prefetch={true}
										style={{
											color: "#7c3aed",
											textDecoration: "none",
											fontWeight: 700,
										}}
									>
										Sign in here
									</Link>
								</p>
							</form>
						</div>
					</div>
				</div>
			</div>
		</>
	);
}
