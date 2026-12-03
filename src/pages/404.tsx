import Head from "next/head";
import Link from "next/link";
import { useSession } from "next-auth/react";
import BrandLogo from "@/components/common/BrandLogo";
import ThemeToggle from "@/components/common/ThemeToggle";

export default function Custom404() {
	const { data: session } = useSession();
	const userRole = session?.user?.role;

	const dashboardHref =
		userRole === "admin"
			? "/admin/dashboard"
			: userRole === "member"
				? "/member/dashboard"
				: "/";

	const buttonText =
		userRole === "admin"
			? "GO TO ADMIN DASHBOARD"
			: userRole === "member"
				? "GO TO MEMBER DASHBOARD"
				: "GO TO HOMEPAGE";

	return (
		<div
			style={{
				minHeight: "100vh",
				display: "flex",
				flexDirection: "column",
				background: "var(--bg-surface)",
				color: "var(--text-primary)",
				fontFamily: "Inter, system-ui, -apple-system, sans-serif",
			}}
		>
			<Head>
				<title>404 — Page Not Found | WorkStream</title>
				<meta
					name="description"
					content="The page you are looking for has been moved or deleted."
				/>
			</Head>

			{/* Top Navigation Bar */}
			<header
				style={{
					borderBottom: "1px solid var(--border-subtle)",
					background: "var(--bg-surface)",
					position: "sticky",
					top: 0,
					zIndex: 50,
				}}
			>
				<div
					style={{
						maxWidth: "1200px",
						margin: "0 auto",
						padding: "16px 24px",
						display: "flex",
						alignItems: "center",
						justifyContent: "space-between",
					}}
				>
					<Link
						href={dashboardHref}
						style={{
							display: "inline-flex",
							alignItems: "center",
							textDecoration: "none",
						}}
					>
						<BrandLogo height={36} />
					</Link>
					<ThemeToggle size={36} />
				</div>
			</header>

			{/* Main Content Area */}
			<main
				style={{
					flex: 1,
					display: "flex",
					flexDirection: "column",
					alignItems: "center",
					justifyContent: "center",
					padding: "40px 20px 80px 20px",
					textAlign: "center",
				}}
			>
				<div
					style={{
						width: "100%",
						maxWidth: "540px",
						display: "flex",
						flexDirection: "column",
						alignItems: "center",
					}}
				>
					{/* Vector Illustration matching exact reference design */}
					<svg
						viewBox="0 0 500 370"
						width="100%"
						role="img"
						aria-label="404 Page Not Found Illustration"
						style={{
							maxWidth: "440px",
							height: "auto",
							marginBottom: "24px",
						}}
						fill="none"
						xmlns="http://www.w3.org/2000/svg"
					>
						<title>Page Not Found</title>
						{/* Background Circle on Right */}
						<circle cx="340" cy="242" r="54" fill="#E2E8F0" />

						{/* Yellow Triangle */}
						<polygon points="120,335 228,335 174,250" fill="#FBBF24" />

						{/* Red Triangle on Left */}
						<polygon points="76,335 160,335 118,278" fill="#EF4444" />

						{/* Blue Triangle on Right */}
						<polygon points="328,335 448,335 388,242" fill="#2563EB" />

						{/* Fluffy Yellow Cloud */}
						<g transform="translate(190, 20)">
							{/* Cloud Bubbles */}
							<path
								d="M 28 65 
								   C 12 65 0 53 0 38 
								   C 0 24 10 13 23 11 
								   C 28 4 39 0 52 0 
								   C 68 0 81 7 88 18 
								   C 94 13 103 10 112 10 
								   C 126 10 138 21 138 35 
								   C 142 35 145 37 145 42 
								   C 145 48 141 53 135 55 
								   C 134 61 128 65 120 65 
								   Z"
								fill="#FFCA28"
							/>

							{/* Red Lightning Bolt */}
							<polygon
								points="65,48 83,48 71,76 85,76 56,116 67,82 55,82"
								fill="#EF4444"
							/>

							{/* Rain Dashes */}
							{/* Left dashes */}
							<line
								x1="18"
								y1="75"
								x2="18"
								y2="83"
								stroke="#FFCA28"
								strokeWidth="3.5"
								strokeLinecap="round"
							/>
							<line
								x1="38"
								y1="85"
								x2="38"
								y2="93"
								stroke="#FFCA28"
								strokeWidth="3.5"
								strokeLinecap="round"
							/>
							<line
								x1="24"
								y1="102"
								x2="24"
								y2="110"
								stroke="#FFCA28"
								strokeWidth="3.5"
								strokeLinecap="round"
							/>
							<line
								x1="44"
								y1="116"
								x2="44"
								y2="124"
								stroke="#FFCA28"
								strokeWidth="3.5"
								strokeLinecap="round"
							/>

							{/* Right dashes */}
							<line
								x1="95"
								y1="78"
								x2="95"
								y2="86"
								stroke="#FFCA28"
								strokeWidth="3.5"
								strokeLinecap="round"
							/>
							<line
								x1="118"
								y1="74"
								x2="118"
								y2="82"
								stroke="#FFCA28"
								strokeWidth="3.5"
								strokeLinecap="round"
							/>
							<line
								x1="104"
								y1="97"
								x2="104"
								y2="105"
								stroke="#FFCA28"
								strokeWidth="3.5"
								strokeLinecap="round"
							/>
							<line
								x1="126"
								y1="108"
								x2="126"
								y2="116"
								stroke="#FFCA28"
								strokeWidth="3.5"
								strokeLinecap="round"
							/>
							<line
								x1="100"
								y1="122"
								x2="100"
								y2="130"
								stroke="#FFCA28"
								strokeWidth="3.5"
								strokeLinecap="round"
							/>
						</g>

						{/* Laptop Screen Body */}
						<rect
							x="152"
							y="150"
							width="216"
							height="146"
							rx="10"
							ry="10"
							fill="#282E38"
						/>
						{/* Laptop Screen Inner Display */}
						<rect
							x="162"
							y="160"
							width="196"
							height="126"
							rx="4"
							ry="4"
							fill="#FFFFFF"
						/>

						{/* Exclamation Badge on Screen */}
						<circle cx="260" cy="223" r="26" fill="#F8FAFC" />
						<circle cx="260" cy="223" r="23" fill="#F1F5F9" />
						{/* Exclamation Mark */}
						<rect
							x="256.5"
							y="207"
							width="7"
							height="20"
							rx="3.5"
							fill="#EF4444"
						/>
						<circle cx="260" cy="234" r="3.5" fill="#EF4444" />

						{/* Laptop Base Stand Shadow */}
						<ellipse
							cx="260"
							cy="348"
							rx="125"
							ry="5"
							fill="#000000"
							opacity="0.12"
						/>

						{/* Laptop Base Stand */}
						<path
							d="M 132 334 
							   L 388 334 
							   C 394 334 397 340 392 344 
							   L 378 348 
							   L 142 348 
							   L 128 344 
							   C 123 340 126 334 132 334 Z"
							fill="#F1F5F9"
						/>
						{/* Laptop Base Opening Notch */}
						<rect x="242" y="334" width="36" height="4" rx="2" fill="#CBD5E1" />
					</svg>

					{/* Message */}
					<p
						style={{
							fontSize: "18px",
							fontWeight: 500,
							color: "var(--text-primary)",
							lineHeight: 1.45,
							margin: "0 0 28px 0",
							maxWidth: "460px",
						}}
					>
						Unfortunately the page you are looking for has been moved or deleted
					</p>

					{/* Dynamic Role-Based Action Button */}
					<Link
						href={dashboardHref}
						style={{
							display: "inline-flex",
							alignItems: "center",
							justifyContent: "center",
							background: "#2563eb",
							color: "#ffffff",
							padding: "13px 32px",
							borderRadius: "6px",
							fontSize: "14px",
							fontWeight: 700,
							letterSpacing: "0.03em",
							textTransform: "uppercase",
							textDecoration: "none",
							boxShadow: "0 4px 12px rgba(37, 99, 235, 0.28)",
							transition: "all 0.15s ease",
						}}
						onMouseEnter={(e) => {
							e.currentTarget.style.background = "#1d4ed8";
							e.currentTarget.style.transform = "translateY(-1px)";
							e.currentTarget.style.boxShadow =
								"0 6px 16px rgba(37, 99, 235, 0.35)";
						}}
						onMouseLeave={(e) => {
							e.currentTarget.style.background = "#2563eb";
							e.currentTarget.style.transform = "translateY(0)";
							e.currentTarget.style.boxShadow =
								"0 4px 12px rgba(37, 99, 235, 0.28)";
						}}
					>
						{buttonText}
					</Link>
				</div>
			</main>
		</div>
	);
}
