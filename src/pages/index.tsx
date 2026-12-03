import {
	Check,
	CheckCircle2,
	ClipboardList,
	Kanban,
	Layers,
	Lock,
	ShieldCheck,
	Sparkles,
	Target,
	Users,
	Zap,
} from "lucide-react";
import Head from "next/head";
import Link from "next/link";
import { useSession } from "next-auth/react";
import { useEffect } from "react";
import BrandLogo from "@/components/common/BrandLogo";
import ThemeToggle from "@/components/common/ThemeToggle";

//made changes

export default function Home() {
	const { data: session } = useSession();

	useEffect(() => {
		const elements = document.querySelectorAll(".reveal-init");
		const observer = new IntersectionObserver(
			(entries) => {
				entries.forEach((entry) => {
					if (entry.isIntersecting) {
						entry.target.classList.add("revealed");
					}
				});
			},
			{ threshold: 0.1, rootMargin: "0px 0px -40px 0px" },
		);

		elements.forEach((el) => {
			observer.observe(el);
		});
		return () => observer.disconnect();
	}, []);

	const features = [
		{
			icon: Target,
			title: "Role-Based Governance",
			desc: "Strictly separates Workspace Administration from Contributor Execution. Admins control scope while members work without distractions.",
			tag: "Architecture",
		},
		{
			icon: ClipboardList,
			title: "3-Step Task Creation",
			desc: "A guided 3-stage wizard ensuring every deliverable has clear scope, milestone priority, and validated project-member assignees.",
			tag: "Workflow",
		},
		{
			icon: Kanban,
			title: "Dynamic Kanban Boards",
			desc: "3-column interactive boards (TODO, IN PROGRESS, COMPLETED) with role-enforced edit permissions for each task card.",
			tag: "Productivity",
		},
		{
			icon: Users,
			title: "Project-Scoped Collaborators",
			desc: "Assignees are strictly validated against project membership. No accidental assignments outside team boundaries.",
			tag: "Integrity",
		},
		{
			icon: Zap,
			title: "Personal 'My Tasks' View",
			desc: "A cross-project deliverable hub for team members, sorted by earliest due date first with quick status updating.",
			tag: "Focus",
		},
		{
			icon: ShieldCheck,
			title: "Workspace Audit Trail",
			desc: "Full event logging of every task creation, status transition, project update, and member onboarding in real time.",
			tag: "Security",
		},
	];

	const stats = [
		{ value: "10,000+", label: "Tasks Orchestrated" },
		{ value: "99.98%", label: "Platform Availability" },
		{ value: "4.9 ★", label: "Enterprise Rating" },
		{ value: "100%", label: "Role Boundary Isolation" },
	];

	return (
		<>
			<Head>
				<title>Workstream — Modern Project & Task Management</title>
				<meta
					name="description"
					content="Workstream is the next-generation project and task management workspace built for high-velocity teams with strict role governance."
				/>
				<meta name="viewport" content="width=device-width, initial-scale=1.0" />
				<style>{`
					@import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800;900&display=swap');
					*, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }
					html, body {
						overflow-x: hidden;
						max-width: 100vw;
						width: 100%;
					}
					html { scroll-behavior: smooth; }
					body {
						font-family: 'Inter', system-ui, -apple-system, sans-serif;
						background: var(--bg-subtle);
						color: var(--text-primary);
						line-height: 1.6;
					}

					.nav-link {
						font-size: 14px;
						font-weight: 600;
						color: var(--text-label);
						text-decoration: none;
						padding: 6px 12px;
						border-radius: 6px;
						transition: color .15s;
					}
					.nav-link:hover { color: var(--text-primary); }

					.btn-cta-primary {
						display: inline-flex;
						align-items: center;
						justify-content: center;
						gap: 8px;
						background: #7c3aed;
						color: #ffffff !important;
						padding: 12px 24px;
						border-radius: 9px;
						font-weight: 700;
						font-size: 14.5px;
						text-decoration: none;
						box-shadow: 0 4px 14px rgba(124, 58, 237, 0.35);
						transition: all .15s ease;
					}
					.btn-cta-primary:hover {
						background: #6d28d9;
						transform: translateY(-1px);
						box-shadow: 0 6px 20px rgba(124, 58, 237, 0.4);
					}

					.btn-cta-secondary {
						display: inline-flex;
						align-items: center;
						justify-content: center;
						gap: 8px;
						background: var(--bg-surface);
						color: var(--text-primary) !important;
						padding: 12px 24px;
						border-radius: 9px;
						font-weight: 600;
						font-size: 14.5px;
						text-decoration: none;
						border: 1px solid var(--border-strong);
						box-shadow: 0 1px 2px rgba(0,0,0,0.04);
						transition: all .15s ease;
					}
					.btn-cta-secondary:hover {
						background: var(--bg-subtle);
						border-color: var(--text-faint);
					}

					.feature-card {
						background: var(--bg-surface);
						border: 1px solid var(--border-color);
						border-radius: 14px;
						padding: 26px;
						transition: all .2s ease;
						box-shadow: 0 1px 3px rgba(0,0,0,0.04);
					}
					.feature-card:hover {
						border-color: var(--border-strong);
						box-shadow: 0 8px 24px rgba(15, 23, 42, 0.08);
						transform: translateY(-2px);
					}

					.arch-card {
						background: var(--bg-surface);
						border: 1px solid var(--border-color);
						border-radius: 16px;
						padding: 28px;
						transition: all .25s ease;
						box-shadow: 0 2px 8px rgba(15, 23, 42, 0.04);
					}
					.arch-card:hover {
						border-color: var(--border-strong);
						box-shadow: 0 12px 32px rgba(124, 58, 237, 0.09);
						transform: translateY(-3px);
					}

					.header-nav {
						max-width: 1280px;
						margin: 0 auto;
						padding: 16px 24px;
						display: flex;
						align-items: center;
						justify-content: space-between;
					}

					.hero-cta-wrapper {
						display: flex;
						align-items: center;
						gap: 14px;
						flex-wrap: wrap;
						justify-content: center;
						margin-top: 8px;
					}

					@media (max-width: 960px) {
						.arch-grid-3 { grid-template-columns: 1fr !important; }
					}

					@media (max-width: 820px) {
						.nav-center-links { display: none !important; }
						.hero-stats-grid { grid-template-columns: repeat(2, 1fr) !important; }
						.role-cards-grid { grid-template-columns: 1fr !important; }
					}

					@media (max-width: 768px) {
						.hero-badge-pill {
							display: none !important;
						}
						.hero-badge-subtitle {
							display: none !important;
						}
						.hero-section {
							padding: 112px 16px 36px !important;
						}
					}

					@media (max-width: 640px) {
						.nav-center-links { display: none !important; }
						.header-nav {
							padding: 12px 16px !important;
						}
						.header-signin-link {
							display: none !important;
						}
						.header-cta-btn {
							padding: 8px 14px !important;
							font-size: 13px !important;
						}
						.hero-cta-wrapper {
							flex-direction: column !important;
							width: 100% !important;
							gap: 10px !important;
						}
						.hero-cta-wrapper .btn-cta-primary,
						.hero-cta-wrapper .btn-cta-secondary {
							width: 100% !important;
							max-width: 340px !important;
						}
						.hero-badge-pill {
							display: none !important;
						}
						.hero-badge-subtitle {
							display: none !important;
						}
						.hero-section {
							padding: 112px 16px 36px !important;
						}
					}
				`}</style>
			</Head>

			{/* ── Top Header Navigation ─────────────────────────── */}
			<header
				style={{
					position: "fixed",
					top: 0,
					left: 0,
					right: 0,
					width: "100%",
					zIndex: 1000,
					background: "var(--bg-surface)",
					backdropFilter: "blur(12px)",
					borderBottom: "1px solid var(--border-color)",
				}}
			>
				<nav className="header-nav">
					{/* Brand Logo */}
					<Link
						href="/"
						style={{
							display: "inline-flex",
							alignItems: "center",
							textDecoration: "none",
						}}
					>
						<BrandLogo height={36} />
					</Link>

					{/* Navigation Links (Hidden on Mobile) */}
					<div
						className="nav-center-links"
						style={{ display: "flex", alignItems: "center", gap: "20px" }}
					>
						<a href="#features" className="nav-link">
							Features
						</a>
						<a href="#roles" className="nav-link">
							Roles & Workflows
						</a>
						<a href="#architecture" className="nav-link">
							Architecture
						</a>
						<a href="#security" className="nav-link">
							Enterprise Security
						</a>
					</div>

					{/* Action Buttons */}
					<div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
						<ThemeToggle size={36} />
						{session ? (
							<Link
								href="/dashboard"
								className="btn-cta-primary header-cta-btn"
								style={{ padding: "8px 18px", fontSize: "13.5px" }}
							>
								Go to Workspace →
							</Link>
						) : (
							<Link
								href="/auth/login"
								className="btn-cta-primary header-cta-btn"
								style={{ padding: "8px 20px", fontSize: "13.5px" }}
							>
								Sign In
							</Link>
						)}
					</div>
				</nav>
			</header>

			<main
				style={{
					overflowX: "hidden",
					width: "100%",
					maxWidth: "100vw",
					position: "relative",
				}}
			>
				{/* ── Hero Section ───────────────────────────────────── */}
				<section
					className="hero-section"
					style={{
						padding: "112px 24px 60px",
						maxWidth: "1280px",
						margin: "0 auto",
						textAlign: "center",
						display: "flex",
						flexDirection: "column",
						alignItems: "center",
						gap: "24px",
					}}
				>
					{/* Top Announcement Pill (Top to Bottom) */}
					<div
						className="anim-top-to-bottom hero-badge-pill"
						style={{
							display: "inline-flex",
							alignItems: "center",
							gap: "8px",
							padding: "6px 16px",
							borderRadius: "999px",
							background: "var(--tint-purple-bg)",
							border: "1px solid var(--tint-purple-border)",
							color: "#7c3aed",
							fontSize: "12.5px",
							fontWeight: 700,
							letterSpacing: "0.02em",
						}}
					>
						<span
							style={{
								display: "inline-flex",
								alignItems: "center",
								gap: "5px",
							}}
						>
							<Sparkles size={13} /> Enterprise Edition
						</span>
						<span className="hero-badge-subtitle" style={{ color: "#cbd5e1" }}>
							•
						</span>
						<span className="hero-badge-subtitle">
							Purpose-Built for High-Velocity Teams
						</span>
					</div>

					{/* Primary Headline (Bottom to Top) */}
					<h1
						className="anim-bottom-to-top delay-1"
						style={{
							fontSize: "clamp(36px, 5.5vw, 56px)",
							fontWeight: 900,
							color: "var(--text-primary)",
							lineHeight: 1.15,
							letterSpacing: "-0.035em",
							maxWidth: "880px",
						}}
					>
						The Next-Generation Workspace for{" "}
						<span style={{ color: "#7c3aed" }}>Agile Teams</span>
					</h1>

					{/* Subheadline (Bottom to Top with delay) */}
					<p
						className="anim-bottom-to-top delay-2"
						style={{
							fontSize: "clamp(16px, 2vw, 19px)",
							color: "var(--text-label)",
							maxWidth: "700px",
							lineHeight: 1.6,
						}}
					>
						Eliminate cross-team confusion with role-scoped clarity. Workstream
						bridges executive project governance with focused contributor
						execution through strict permission boundaries and live Kanban
						milestones.
					</p>

					{/* CTA Button Group (Bottom to Top) */}
					<div className="anim-bottom-to-top delay-3 hero-cta-wrapper">
						<Link
							href={session ? "/dashboard" : "/auth/login"}
							className="btn-cta-primary"
						>
							Launch Your Workspace →
						</Link>
					</div>

					{/* Live App Interactive Preview Card (Bottom to Top) */}
					<div
						className="anim-bottom-to-top delay-4"
						style={{
							width: "100%",
							maxWidth: "1020px",
							marginTop: "40px",
							borderRadius: "18px",
							border: "1px solid var(--border-color)",
							background: "var(--bg-surface)",
							padding: "24px",
							boxShadow: "0 25px 60px rgba(15, 23, 42, 0.08)",
							textAlign: "left",
						}}
					>
						{/* Top Mock Window Bar (Top to Bottom) */}
						<div
							className="anim-top-to-bottom delay-4"
							style={{
								display: "flex",
								justifyContent: "space-between",
								alignItems: "center",
								borderBottom: "1px solid var(--border-subtle)",
								paddingBottom: "16px",
								marginBottom: "20px",
								flexWrap: "wrap",
								gap: "12px",
							}}
						>
							<div
								style={{ display: "flex", alignItems: "center", gap: "10px" }}
							>
								<div style={{ display: "flex", gap: "6px" }}>
									<span
										style={{
											width: 11,
											height: 11,
											borderRadius: "50%",
											background: "#f87171",
										}}
									/>
									<span
										style={{
											width: 11,
											height: 11,
											borderRadius: "50%",
											background: "#fbbf24",
										}}
									/>
									<span
										style={{
											width: 11,
											height: 11,
											borderRadius: "50%",
											background: "#34d399",
										}}
									/>
								</div>
								<span
									style={{
										fontSize: "13px",
										fontWeight: 700,
										color: "var(--text-primary)",
										marginLeft: "6px",
									}}
								>
									Team Hub • Project Board
								</span>
								<span
									style={{
										fontSize: "11px",
										fontWeight: 700,
										background: "var(--tint-green-bg)",
										color: "#059669",
										padding: "2px 8px",
										borderRadius: "999px",
										border: "1px solid var(--tint-green-border)",
									}}
								>
									Active (62% Complete)
								</span>
							</div>

							<div style={{ display: "flex", gap: "8px" }}>
								<span
									style={{
										fontSize: "12px",
										background: "var(--tint-purple-bg)",
										color: "#7c3aed",
										border: "1px solid var(--tint-purple-border)",
										padding: "4px 10px",
										borderRadius: "6px",
										fontWeight: 600,
									}}
								>
									Admin Role: Purple Accent
								</span>
								<span
									style={{
										fontSize: "12px",
										background: "var(--tint-teal-bg)",
										color: "#0d9488",
										border: "1px solid var(--tint-teal-border)",
										padding: "4px 10px",
										borderRadius: "6px",
										fontWeight: 600,
									}}
								>
									Member Role: Teal Accent
								</span>
							</div>
						</div>

						{/* 3 Columns Preview */}
						<div
							style={{
								display: "grid",
								gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))",
								gap: "16px",
							}}
						>
							{/* TODO Column (Left to Right) */}
							<div
								className="anim-left-to-right delay-5"
								style={{
									background: "var(--bg-subtle)",
									padding: "16px",
									borderRadius: "10px",
									border: "1px solid var(--border-color)",
								}}
							>
								<div
									style={{
										display: "flex",
										justifyContent: "space-between",
										marginBottom: "12px",
									}}
								>
									<span
										style={{
											fontSize: "12px",
											fontWeight: 800,
											color: "var(--text-label)",
										}}
									>
										TODO
									</span>
									<span
										style={{
											fontSize: "11px",
											fontWeight: 700,
											background: "#e2e8f0",
											padding: "1px 6px",
											borderRadius: "4px",
										}}
									>
										3
									</span>
								</div>
								<div
									style={{
										background: "var(--bg-surface)",
										padding: "12px",
										borderRadius: "8px",
										border: "1px solid var(--border-color)",
										marginBottom: "8px",
									}}
								>
									<div
										style={{
											fontSize: "13px",
											fontWeight: 700,
											color: "var(--text-primary)",
										}}
									>
										Integrate Stripe Webhooks
									</div>
									<div
										style={{
											fontSize: "11px",
											color: "var(--text-muted)",
											marginTop: "4px",
										}}
									>
										Priority: High • Due Tomorrow
									</div>
								</div>
								<div
									style={{
										background: "var(--bg-surface)",
										padding: "12px",
										borderRadius: "8px",
										border: "1px solid var(--border-color)",
									}}
								>
									<div
										style={{
											fontSize: "13px",
											fontWeight: 700,
											color: "var(--text-primary)",
										}}
									>
										Setup Analytics Dashboard
									</div>
									<div
										style={{
											fontSize: "11px",
											color: "var(--text-muted)",
											marginTop: "4px",
										}}
									>
										Priority: Medium • Due in 4 days
									</div>
								</div>
							</div>

							{/* IN PROGRESS Column (Bottom to Top) */}
							<div
								className="anim-bottom-to-top delay-5"
								style={{
									background: "var(--bg-subtle)",
									padding: "16px",
									borderRadius: "10px",
									border: "1px solid var(--border-color)",
								}}
							>
								<div
									style={{
										display: "flex",
										justifyContent: "space-between",
										marginBottom: "12px",
									}}
								>
									<span
										style={{
											fontSize: "12px",
											fontWeight: 800,
											color: "#7c3aed",
										}}
									>
										IN PROGRESS
									</span>
									<span
										style={{
											fontSize: "11px",
											fontWeight: 700,
											background: "var(--tint-purple-bg)",
											color: "#7c3aed",
											padding: "1px 6px",
											borderRadius: "4px",
										}}
									>
										4
									</span>
								</div>
								<div
									style={{
										background: "var(--bg-surface)",
										padding: "12px",
										borderRadius: "8px",
										border: "1px solid var(--tint-purple-border)",
										marginBottom: "8px",
									}}
								>
									<div
										style={{
											fontSize: "13px",
											fontWeight: 700,
											color: "var(--text-primary)",
										}}
									>
										Build Authentication Service
									</div>
									<div
										style={{
											fontSize: "11px",
											color: "#0d9488",
											fontWeight: 600,
											marginTop: "4px",
										}}
									>
										Assigned To You (Mine)
									</div>
								</div>
								<div
									style={{
										background: "var(--bg-surface)",
										padding: "12px",
										borderRadius: "8px",
										border: "1px solid var(--border-color)",
									}}
								>
									<div
										style={{
											fontSize: "13px",
											fontWeight: 700,
											color: "var(--text-primary)",
										}}
									>
										Refactor Project API Endpoints
									</div>
									<div
										style={{
											fontSize: "11px",
											color: "var(--text-faint)",
											fontStyle: "italic",
											marginTop: "4px",
											display: "inline-flex",
											alignItems: "center",
											gap: "4px",
										}}
									>
										<Lock size={12} /> View-Only (Assigned to Clara)
									</div>
								</div>
							</div>

							{/* COMPLETED Column (Right to Left) */}
							<div
								className="anim-right-to-left delay-5"
								style={{
									background: "var(--bg-subtle)",
									padding: "16px",
									borderRadius: "10px",
									border: "1px solid var(--border-color)",
								}}
							>
								<div
									style={{
										display: "flex",
										justifyContent: "space-between",
										marginBottom: "12px",
									}}
								>
									<span
										style={{
											fontSize: "12px",
											fontWeight: 800,
											color: "#059669",
										}}
									>
										COMPLETED
									</span>
									<span
										style={{
											fontSize: "11px",
											fontWeight: 700,
											background: "var(--tint-green-bg)",
											color: "#059669",
											padding: "1px 6px",
											borderRadius: "4px",
										}}
									>
										7
									</span>
								</div>
								<div
									style={{
										background: "var(--bg-surface)",
										padding: "12px",
										borderRadius: "8px",
										border: "1px solid var(--tint-green-border)",
									}}
								>
									<div
										style={{
											fontSize: "13px",
											fontWeight: 700,
											color: "var(--text-muted)",
											textDecoration: "line-through",
										}}
									>
										Light Theme Design System
									</div>
									<div
										style={{
											fontSize: "11px",
											color: "#059669",
											fontWeight: 600,
											marginTop: "4px",
											display: "inline-flex",
											alignItems: "center",
											gap: "4px",
										}}
									>
										<CheckCircle2 size={12} /> Verified & Deployed
									</div>
								</div>
							</div>
						</div>
					</div>
				</section>

				{/* ── Key Metrics Bar ───────────────────────────────── */}
				<section
					className="reveal-init reveal-up"
					style={{
						borderTop: "1px solid var(--border-color)",
						borderBottom: "1px solid var(--border-color)",
						background: "var(--bg-surface)",
						padding: "40px 24px",
					}}
				>
					<div
						className="hero-stats-grid"
						style={{
							maxWidth: "1200px",
							margin: "0 auto",
							display: "grid",
							gridTemplateColumns: "repeat(4, 1fr)",
							gap: "24px",
							textAlign: "center",
						}}
					>
						{stats.map((s, idx) => {
							const dirClasses = [
								"reveal-left delay-1",
								"reveal-up delay-2",
								"reveal-down delay-3",
								"reveal-right delay-4",
							];
							return (
								<div
									key={s.label}
									className={`reveal-init ${dirClasses[idx % 4]}`}
								>
									<div
										style={{
											fontSize: "32px",
											fontWeight: 900,
											color: "#7c3aed",
										}}
									>
										{s.value}
									</div>
									<div
										style={{
											fontSize: "13px",
											fontWeight: 600,
											color: "var(--text-muted)",
											marginTop: "4px",
										}}
									>
										{s.label}
									</div>
								</div>
							);
						})}
					</div>
				</section>

				{/* ── Roles & Workflows Showcase ─────────────────────── */}
				<section
					id="roles"
					style={{ padding: "80px 24px", maxWidth: "1280px", margin: "0 auto" }}
				>
					<div
						className="reveal-init reveal-down"
						style={{ textAlign: "center", marginBottom: "48px" }}
					>
						<span
							style={{
								fontSize: "12px",
								fontWeight: 800,
								color: "#7c3aed",
								textTransform: "uppercase",
								letterSpacing: "0.08em",
							}}
						>
							Two Complementary Experiences
						</span>
						<h2
							style={{
								fontSize: "32px",
								fontWeight: 900,
								color: "var(--text-primary)",
								marginTop: "8px",
							}}
						>
							Engineered for Role Separation
						</h2>
						<p
							style={{
								color: "var(--text-muted)",
								fontSize: "16px",
								maxWidth: "600px",
								margin: "10px auto 0",
							}}
						>
							No cluttered interfaces. Admins manage the workspace ecosystem
							while members focus purely on what they need to build.
						</p>
					</div>

					<div
						className="role-cards-grid"
						style={{
							display: "grid",
							gridTemplateColumns: "1fr 1fr",
							gap: "28px",
						}}
					>
						{/* Admin Card (Left to Right) */}
						<div
							className="reveal-init reveal-left"
							style={{
								background: "var(--bg-surface)",
								border: "1.5px solid #ddd6fe",
								borderRadius: "16px",
								padding: "36px",
								boxShadow: "0 4px 20px rgba(124, 58, 237, 0.06)",
								display: "flex",
								flexDirection: "column",
								gap: "18px",
							}}
						>
							<div
								style={{ display: "flex", alignItems: "center", gap: "10px" }}
							>
								<span
									style={{
										background: "var(--tint-purple-bg)",
										color: "#7c3aed",
										padding: "6px 12px",
										borderRadius: "8px",
										fontWeight: 800,
										fontSize: "13px",
									}}
								>
									ADMIN CONSOLE
								</span>
								<span style={{ fontSize: "13px", color: "var(--text-muted)" }}>
									Workspace Scope
								</span>
							</div>

							<h3
								style={{
									fontSize: "22px",
									fontWeight: 800,
									color: "var(--text-primary)",
								}}
							>
								Executive Oversight & Governance
							</h3>
							<p
								style={{
									color: "var(--text-muted)",
									fontSize: "14px",
									lineHeight: 1.6,
								}}
							>
								Full administrative authority to manage organization projects,
								invite team members, provision deliverables, and monitor
								milestones.
							</p>

							<ul
								style={{
									listStyle: "none",
									display: "flex",
									flexDirection: "column",
									gap: "10px",
									fontSize: "13.5px",
									color: "var(--text-secondary)",
								}}
							>
								<li
									style={{ display: "flex", alignItems: "center", gap: "8px" }}
								>
									<Check size={15} color="#7c3aed" strokeWidth={2.5} />{" "}
									Single-page Create Project form with date validation
								</li>
								<li
									style={{ display: "flex", alignItems: "center", gap: "8px" }}
								>
									<Check size={15} color="#7c3aed" strokeWidth={2.5} /> 3-step
									Create Task wizard with project-member enforcement
								</li>
								<li
									style={{ display: "flex", alignItems: "center", gap: "8px" }}
								>
									<Check size={15} color="#7c3aed" strokeWidth={2.5} /> Kanban
									milestone controls: move, edit, or delete any task
								</li>
								<li
									style={{ display: "flex", alignItems: "center", gap: "8px" }}
								>
									<Check size={15} color="#7c3aed" strokeWidth={2.5} /> Complete
									organization audit trail & recent activity stream
								</li>
							</ul>
						</div>

						{/* Member Card (Right to Left) */}
						<div
							className="reveal-init reveal-right"
							style={{
								background: "var(--bg-surface)",
								border: "1.5px solid #99f6e4",
								borderRadius: "16px",
								padding: "36px",
								boxShadow: "0 4px 20px rgba(13, 148, 136, 0.06)",
								display: "flex",
								flexDirection: "column",
								gap: "18px",
							}}
						>
							<div
								style={{ display: "flex", alignItems: "center", gap: "10px" }}
							>
								<span
									style={{
										background: "var(--tint-teal-bg)",
										color: "#0d9488",
										padding: "6px 12px",
										borderRadius: "8px",
										fontWeight: 800,
										fontSize: "13px",
									}}
								>
									MEMBER WORKSPACE
								</span>
								<span style={{ fontSize: "13px", color: "var(--text-muted)" }}>
									Personal Scope
								</span>
							</div>

							<h3
								style={{
									fontSize: "22px",
									fontWeight: 800,
									color: "var(--text-primary)",
								}}
							>
								Focused Execution & My Tasks
							</h3>
							<p
								style={{
									color: "var(--text-muted)",
									fontSize: "14px",
									lineHeight: 1.6,
								}}
							>
								A distraction-free view tailored to individual workload. Team
								members see assigned initiatives and update progress without
								administrative friction.
							</p>

							<ul
								style={{
									listStyle: "none",
									display: "flex",
									flexDirection: "column",
									gap: "10px",
									fontSize: "13.5px",
									color: "var(--text-secondary)",
								}}
							>
								<li
									style={{ display: "flex", alignItems: "center", gap: "8px" }}
								>
									<Check size={15} color="#0d9488" strokeWidth={2.5} /> Personal
									dashboard tracking personal deliverables and targets
								</li>
								<li
									style={{ display: "flex", alignItems: "center", gap: "8px" }}
								>
									<Check size={15} color="#0d9488" strokeWidth={2.5} />{" "}
									Cross-project 'My Tasks' table sorted soonest due date first
								</li>
								<li
									style={{ display: "flex", alignItems: "center", gap: "8px" }}
								>
									<Check size={15} color="#0d9488" strokeWidth={2.5} />{" "}
									Permission check: can ONLY update progress on tasks assigned
									to you
								</li>
								<li
									style={{ display: "flex", alignItems: "center", gap: "8px" }}
								>
									<Check size={15} color="#0d9488" strokeWidth={2.5} />{" "}
									View-only safeguards preventing unauthorized card
									modifications
								</li>
							</ul>
						</div>
					</div>
				</section>

				{/* ── Features Grid ─────────────────────────────────── */}
				<section
					id="features"
					style={{
						background: "var(--bg-surface)",
						borderTop: "1px solid var(--border-color)",
						borderBottom: "1px solid var(--border-color)",
						padding: "80px 24px",
					}}
				>
					<div style={{ maxWidth: "1280px", margin: "0 auto" }}>
						<div
							className="reveal-init reveal-down"
							style={{ textAlign: "center", marginBottom: "48px" }}
						>
							<span
								style={{
									fontSize: "12px",
									fontWeight: 800,
									color: "#7c3aed",
									textTransform: "uppercase",
									letterSpacing: "0.08em",
								}}
							>
								Built for Quality & Speed
							</span>
							<h2
								style={{
									fontSize: "32px",
									fontWeight: 900,
									color: "var(--text-primary)",
									marginTop: "8px",
								}}
							>
								Core Platform Capabilities
							</h2>
						</div>

						<div
							style={{
								display: "grid",
								gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))",
								gap: "24px",
							}}
						>
							{features.map((f, i) => {
								const IconComp = f.icon;
								const revealDir =
									i % 4 === 0
										? "reveal-left"
										: i % 4 === 1
											? "reveal-up"
											: i % 4 === 2
												? "reveal-right"
												: "reveal-down";
								return (
									<div
										key={f.title}
										className={`feature-card reveal-init ${revealDir}`}
									>
										<div
											style={{
												display: "flex",
												justifyContent: "space-between",
												alignItems: "center",
												marginBottom: "14px",
											}}
										>
											<div
												style={{
													width: "42px",
													height: "42px",
													borderRadius: "10px",
													background: "var(--tint-purple-bg)",
													color: "#7c3aed",
													display: "flex",
													alignItems: "center",
													justifyContent: "center",
												}}
											>
												<IconComp size={22} />
											</div>
											<span
												style={{
													fontSize: "11px",
													fontWeight: 700,
													background: "var(--bg-subtle)",
													color: "var(--text-muted)",
													border: "1px solid var(--border-color)",
													padding: "3px 8px",
													borderRadius: "6px",
												}}
											>
												{f.tag}
											</span>
										</div>
										<h3
											style={{
												fontSize: "17px",
												fontWeight: 700,
												color: "var(--text-primary)",
												marginBottom: "6px",
											}}
										>
											{f.title}
										</h3>
										<p
											style={{
												fontSize: "13.5px",
												color: "var(--text-muted)",
												lineHeight: 1.5,
											}}
										>
											{f.desc}
										</p>
									</div>
								);
							})}
						</div>
					</div>
				</section>

				{/* ── System Architecture Section ──────────────────── */}
				<section
					id="architecture"
					style={{
						padding: "96px 24px",
						maxWidth: "1280px",
						margin: "0 auto",
					}}
				>
					{/* Section Header */}
					<div
						className="reveal-init reveal-down"
						style={{ textAlign: "center", marginBottom: "56px" }}
					>
						<span
							style={{
								fontSize: "12px",
								fontWeight: 800,
								color: "#7c3aed",
								textTransform: "uppercase",
								letterSpacing: "0.08em",
								background: "var(--tint-purple-bg)",
								border: "1px solid var(--tint-purple-border)",
								padding: "5px 14px",
								borderRadius: "999px",
								display: "inline-flex",
								alignItems: "center",
								gap: "6px",
							}}
						>
							<Layers size={13} /> Product & Workflow Architecture
						</span>
						<h2
							style={{
								fontSize: "clamp(28px, 4vw, 38px)",
								fontWeight: 900,
								color: "var(--text-primary)",
								marginTop: "12px",
								letterSpacing: "-0.02em",
							}}
						>
							How Workstream Structures Your Work
						</h2>
						<p
							style={{
								color: "var(--text-muted)",
								fontSize: "16px",
								maxWidth: "680px",
								margin: "12px auto 0",
								lineHeight: 1.6,
							}}
						>
							A clear, purposeful hierarchy designed to turn ambitious project
							goals into daily team momentum—without ambiguity, lost tasks, or
							conflicting ownership.
						</p>
					</div>

					{/* 3 Core Architecture Layers Grid */}
					<div
						className="arch-grid-3"
						style={{
							display: "grid",
							gridTemplateColumns: "repeat(3, 1fr)",
							gap: "24px",
							marginBottom: "36px",
						}}
					>
						{/* Pillar 1: Project & Workspace Hierarchy */}
						<div
							className="arch-card reveal-init reveal-left"
							style={{
								display: "flex",
								flexDirection: "column",
								gap: "16px",
							}}
						>
							<div
								style={{
									display: "flex",
									alignItems: "center",
									justifyContent: "space-between",
								}}
							>
								<div
									style={{
										width: "44px",
										height: "44px",
										borderRadius: "11px",
										background: "var(--tint-purple-bg)",
										color: "#7c3aed",
										display: "flex",
										alignItems: "center",
										justifyContent: "center",
									}}
								>
									<Target size={22} />
								</div>
								<span
									style={{
										fontSize: "11px",
										fontWeight: 800,
										color: "#7c3aed",
										background: "var(--tint-purple-bg)",
										border: "1px solid var(--tint-purple-border)",
										padding: "2px 8px",
										borderRadius: "6px",
									}}
								>
									FOUNDATION
								</span>
							</div>

							<div>
								<h3
									style={{
										fontSize: "18px",
										fontWeight: 800,
										color: "var(--text-primary)",
										marginBottom: "6px",
									}}
								>
									Project & Workspace Scoping
								</h3>
								<p
									style={{
										fontSize: "13.5px",
										color: "var(--text-muted)",
										lineHeight: 1.5,
									}}
								>
									Tasks never float in isolation. Every deliverable belongs to a
									dedicated project container with defined milestones and member
									rosters.
								</p>
							</div>

							<div
								style={{
									background: "var(--bg-subtle)",
									border: "1px solid var(--border-color)",
									borderRadius: "8px",
									padding: "12px",
									fontSize: "12.5px",
									display: "flex",
									flexDirection: "column",
									gap: "8px",
									color: "var(--text-secondary)",
								}}
							>
								<div
									style={{ display: "flex", alignItems: "center", gap: "6px" }}
								>
									<Check size={14} color="#7c3aed" /> Centralized workspace for
									all organization goals
								</div>
								<div
									style={{ display: "flex", alignItems: "center", gap: "6px" }}
								>
									<Check size={14} color="#7c3aed" /> Defined project start and
									completion deadlines
								</div>
								<div
									style={{ display: "flex", alignItems: "center", gap: "6px" }}
								>
									<Check size={14} color="#7c3aed" /> Real-time progress bars
									tracking milestone completion
								</div>
							</div>

							<div
								style={{
									marginTop: "auto",
									paddingTop: "8px",
									borderTop: "1px solid var(--border-subtle)",
									display: "flex",
									justifyContent: "space-between",
									alignItems: "center",
									fontSize: "12px",
									color: "var(--text-muted)",
								}}
							>
								<span>Organization Model</span>
								<span style={{ fontWeight: 700, color: "#7c3aed" }}>
									Project-Bound
								</span>
							</div>
						</div>

						{/* Pillar 2: Two-Tier Governance Model */}
						<div
							className="arch-card reveal-init reveal-up delay-1"
							style={{
								display: "flex",
								flexDirection: "column",
								gap: "16px",
							}}
						>
							<div
								style={{
									display: "flex",
									alignItems: "center",
									justifyContent: "space-between",
								}}
							>
								<div
									style={{
										width: "44px",
										height: "44px",
										borderRadius: "11px",
										background: "var(--tint-teal-bg)",
										color: "#0d9488",
										display: "flex",
										alignItems: "center",
										justifyContent: "center",
									}}
								>
									<Users size={22} />
								</div>
								<span
									style={{
										fontSize: "11px",
										fontWeight: 800,
										color: "#0d9488",
										background: "var(--tint-teal-bg)",
										border: "1px solid var(--tint-teal-border)",
										padding: "2px 8px",
										borderRadius: "6px",
									}}
								>
									COLLABORATION
								</span>
							</div>

							<div>
								<h3
									style={{
										fontSize: "18px",
										fontWeight: 800,
										color: "var(--text-primary)",
										marginBottom: "6px",
									}}
								>
									Two-Tier Role Separation
								</h3>
								<p
									style={{
										fontSize: "13.5px",
										color: "var(--text-muted)",
										lineHeight: 1.5,
									}}
								>
									Divides administrative governance from contributor execution
									so team members focus on delivering without distraction.
								</p>
							</div>

							<div
								style={{
									background: "var(--bg-subtle)",
									border: "1px solid var(--border-color)",
									borderRadius: "8px",
									padding: "12px",
									fontSize: "12.5px",
									display: "flex",
									flexDirection: "column",
									gap: "8px",
									color: "var(--text-secondary)",
								}}
							>
								<div
									style={{ display: "flex", alignItems: "center", gap: "6px" }}
								>
									<Check size={14} color="#0d9488" /> Admin controls projects,
									rosters, and custom statuses
								</div>
								<div
									style={{ display: "flex", alignItems: "center", gap: "6px" }}
								>
									<Check size={14} color="#0d9488" /> Member view shows only
									relevant assigned tasks
								</div>
								<div
									style={{ display: "flex", alignItems: "center", gap: "6px" }}
								>
									<Check size={14} color="#0d9488" /> Protected task ownership
									prevents unauthorized edits
								</div>
							</div>

							<div
								style={{
									marginTop: "auto",
									paddingTop: "8px",
									borderTop: "1px solid var(--border-subtle)",
									display: "flex",
									justifyContent: "space-between",
									alignItems: "center",
									fontSize: "12px",
									color: "var(--text-muted)",
								}}
							>
								<span>Responsibility Model</span>
								<span style={{ fontWeight: 700, color: "#0d9488" }}>
									Role-Isolated
								</span>
							</div>
						</div>

						{/* Pillar 3: 3-Stage Deliverable Pipeline */}
						<div
							className="arch-card reveal-init reveal-right delay-2"
							style={{
								display: "flex",
								flexDirection: "column",
								gap: "16px",
							}}
						>
							<div
								style={{
									display: "flex",
									alignItems: "center",
									justifyContent: "space-between",
								}}
							>
								<div
									style={{
										width: "44px",
										height: "44px",
										borderRadius: "11px",
										background: "var(--tint-blue-bg)",
										color: "#3b82f6",
										display: "flex",
										alignItems: "center",
										justifyContent: "center",
									}}
								>
									<ClipboardList size={22} />
								</div>
								<span
									style={{
										fontSize: "11px",
										fontWeight: 800,
										color: "#3b82f6",
										background: "var(--tint-blue-bg)",
										border: "1px solid var(--tint-blue-border)",
										padding: "2px 8px",
										borderRadius: "6px",
									}}
								>
									LIFECYCLE
								</span>
							</div>

							<div>
								<h3
									style={{
										fontSize: "18px",
										fontWeight: 800,
										color: "var(--text-primary)",
										marginBottom: "6px",
									}}
								>
									3-Stage Deliverable Pipeline
								</h3>
								<p
									style={{
										fontSize: "13.5px",
										color: "var(--text-muted)",
										lineHeight: 1.5,
									}}
								>
									Eliminates vague task descriptions and missing deadlines
									through a guided creation wizard before work ever begins.
								</p>
							</div>

							<div
								style={{
									background: "var(--bg-subtle)",
									border: "1px solid var(--border-color)",
									borderRadius: "8px",
									padding: "12px",
									fontSize: "12.5px",
									display: "flex",
									flexDirection: "column",
									gap: "8px",
									color: "var(--text-secondary)",
								}}
							>
								<div
									style={{ display: "flex", alignItems: "center", gap: "6px" }}
								>
									<Check size={14} color="#3b82f6" /> Stage 1: Explicit
									deliverable title, scope, and priority
								</div>
								<div
									style={{ display: "flex", alignItems: "center", gap: "6px" }}
								>
									<Check size={14} color="#3b82f6" /> Stage 2: Verified dates
									aligned with project milestones
								</div>
								<div
									style={{ display: "flex", alignItems: "center", gap: "6px" }}
								>
									<Check size={14} color="#3b82f6" /> Stage 3: Assignees
									selected only from confirmed team members
								</div>
							</div>

							<div
								style={{
									marginTop: "auto",
									paddingTop: "8px",
									borderTop: "1px solid var(--border-subtle)",
									display: "flex",
									justifyContent: "space-between",
									alignItems: "center",
									fontSize: "12px",
									color: "var(--text-muted)",
								}}
							>
								<span>Execution Standard</span>
								<span style={{ fontWeight: 700, color: "#3b82f6" }}>
									Guided Clarity
								</span>
							</div>
						</div>
					</div>

					{/* Visual Deliverable Journey Blueprint */}
					<div
						className="reveal-init reveal-up delay-3"
						style={{
							background: "var(--bg-surface)",
							border: "1px solid var(--border-color)",
							borderRadius: "18px",
							padding: "32px",
							boxShadow: "0 4px 20px rgba(15, 23, 42, 0.04)",
						}}
					>
						<div
							style={{
								display: "flex",
								justifyContent: "space-between",
								alignItems: "center",
								borderBottom: "1px solid var(--border-subtle)",
								paddingBottom: "18px",
								marginBottom: "24px",
								flexWrap: "wrap",
								gap: "12px",
							}}
						>
							<div>
								<span
									style={{
										fontSize: "11px",
										fontWeight: 800,
										color: "#7c3aed",
										letterSpacing: "0.06em",
										textTransform: "uppercase",
									}}
								>
									The Deliverable Journey
								</span>
								<h3
									style={{
										fontSize: "20px",
										fontWeight: 800,
										color: "var(--text-primary)",
										marginTop: "2px",
									}}
								>
									How Ideas Move from Conception to Verified Delivery
								</h3>
							</div>
							<div style={{ display: "flex", gap: "8px" }}>
								<span
									style={{
										fontSize: "12px",
										padding: "4px 10px",
										borderRadius: "6px",
										background: "var(--tint-purple-bg)",
										color: "#7c3aed",
										fontWeight: 600,
										border: "1px solid var(--tint-purple-border)",
									}}
								>
									Clear Accountability
								</span>
								<span
									style={{
										fontSize: "12px",
										padding: "4px 10px",
										borderRadius: "6px",
										background: "var(--tint-green-bg)",
										color: "#059669",
										fontWeight: 600,
										border: "1px solid var(--tint-green-border)",
									}}
								>
									Zero Lost Tasks
								</span>
							</div>
						</div>

						{/* 4 Pipeline Steps */}
						<div
							style={{
								display: "grid",
								gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
								gap: "16px",
							}}
						>
							{[
								{
									step: "01",
									title: "Project Initiation",
									desc: "Admin establishes project boundaries, milestone deadlines, and designates confirmed collaborators.",
									tag: "Scoping",
									color: "#7c3aed",
									bg: "var(--tint-purple-bg)",
								},
								{
									step: "02",
									title: "Guided Task Definition",
									desc: "Deliverable is created through the 3-stage wizard with explicit priority, timeline, and assignee assignment.",
									tag: "Validation",
									color: "#4f46e5",
									bg: "#eef2ff",
								},
								{
									step: "03",
									title: "Interactive Kanban Execution",
									desc: "Team members manage daily progress through intuitive columns with real-time completion tracking.",
									tag: "Execution",
									color: "#0d9488",
									bg: "var(--tint-teal-bg)",
								},
								{
									step: "04",
									title: "Automatic Team Chronicle",
									desc: "Every status handoff, milestone update, and completion is chronicled in the transparent workspace history.",
									tag: "Audit Trail",
									color: "#059669",
									bg: "var(--tint-green-bg)",
								},
							].map((item) => (
								<div
									key={item.step}
									style={{
										background: "var(--bg-subtle)",
										border: "1px solid var(--border-color)",
										borderRadius: "12px",
										padding: "18px",
										display: "flex",
										flexDirection: "column",
										gap: "10px",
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
												fontWeight: 900,
												color: item.color,
												background: item.bg,
												padding: "2px 6px",
												borderRadius: "4px",
											}}
										>
											PHASE {item.step}
										</span>
										<span
											style={{
												fontSize: "11px",
												color: "var(--text-muted)",
												fontWeight: 600,
											}}
										>
											{item.tag}
										</span>
									</div>
									<h4
										style={{
											fontSize: "14.5px",
											fontWeight: 800,
											color: "var(--text-primary)",
										}}
									>
										{item.title}
									</h4>
									<p
										style={{
											fontSize: "12.5px",
											color: "var(--text-muted)",
											lineHeight: 1.5,
										}}
									>
										{item.desc}
									</p>
								</div>
							))}
						</div>
					</div>
				</section>

				{/* ── Security & Architecture Banner ─────────────────── */}
				<section
					id="security"
					style={{
						padding: "80px 24px",
						maxWidth: "1280px",
						margin: "0 auto",
						textAlign: "center",
					}}
				>
					<div
						className="reveal-init reveal-up"
						style={{
							background: "linear-gradient(135deg, #7c3aed, #4f46e5)",
							borderRadius: "20px",
							padding: "48px 32px",
							color: "#ffffff",
							display: "flex",
							flexDirection: "column",
							alignItems: "center",
							gap: "16px",
						}}
					>
						<span
							style={{
								fontSize: "12px",
								fontWeight: 800,
								background: "rgba(255,255,255,0.2)",
								padding: "4px 12px",
								borderRadius: "999px",
								letterSpacing: "0.05em",
							}}
						>
							ENTERPRISE-READY SECURITY
						</span>
						<h2
							style={{
								fontSize: "32px",
								fontWeight: 900,
								color: "#ffffff",
								maxWidth: "700px",
							}}
						>
							Ready to transform how your team executes projects?
						</h2>
						<p
							style={{
								fontSize: "15px",
								color: "rgba(255,255,255,0.85)",
								maxWidth: "560px",
								lineHeight: 1.6,
							}}
						>
							Workstream gives engineering and product teams total clarity over
							deliverables, ownership, and milestone progress.
						</p>
						<Link
							href="/auth/login"
							style={{
								background: "var(--bg-surface)",
								color: "#7c3aed",
								fontWeight: 800,
								fontSize: "14.5px",
								padding: "12px 28px",
								borderRadius: "8px",
								textDecoration: "none",
								marginTop: "10px",
								boxShadow: "0 4px 14px rgba(0,0,0,0.15)",
							}}
						>
							Get Started with Workstream →
						</Link>
					</div>
				</section>

				{/* ── Footer ─────────────────────────────────────────── */}
				<footer
					style={{
						borderTop: "1px solid var(--border-color)",
						background: "var(--bg-surface)",
						padding: "40px 24px",
					}}
				>
					<div
						style={{
							maxWidth: "1280px",
							margin: "0 auto",
							display: "flex",
							justifyContent: "space-between",
							alignItems: "center",
							flexWrap: "wrap",
							gap: "16px",
							fontSize: "13px",
							color: "var(--text-muted)",
						}}
					>
						<div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
							<img
								src="/workstream-horizontal.png"
								alt="WorkStream"
								style={{
									height: "24px",
									width: "auto",
									objectFit: "contain",
									display: "block",
								}}
							/>
							<span>• Professional Project & Task Platform</span>
						</div>

						<div>
							© {new Date().getFullYear()} Workstream. All rights reserved.
						</div>
					</div>
				</footer>
			</main>
		</>
	);
}
