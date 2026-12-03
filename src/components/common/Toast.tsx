import {
	AlertCircle,
	AlertTriangle,
	CheckCircle2,
	Info,
	X,
} from "lucide-react";
import { useEffect, useState } from "react";
import { type ToastItem, toast } from "@/lib/toast";

export function ToastContainer() {
	const [toasts, setToasts] = useState<ToastItem[]>([]);

	useEffect(() => {
		const unsubscribe = toast.subscribe((updated) => {
			setToasts(updated);
		});
		return unsubscribe;
	}, []);

	return (
		<div
			aria-live="polite"
			style={{
				position: "fixed",
				top: "20px",
				left: "50%",
				transform: "translateX(-50%)",
				zIndex: 99999,
				display: "flex",
				flexDirection: "column",
				gap: "10px",
				width: "min(420px, calc(100vw - 32px))",
				pointerEvents: "none",
			}}
		>
			{toasts.map((item) => (
				<ToastCard key={item.id} item={item} />
			))}
		</div>
	);
}

function ToastCard({ item }: { item: ToastItem }) {
	const [isExiting, setIsExiting] = useState(false);

	useEffect(() => {
		const duration = item.duration || 3000;
		const timer = setTimeout(() => {
			setIsExiting(true);
			setTimeout(() => {
				toast.dismiss(item.id);
			}, 150);
		}, duration);

		return () => clearTimeout(timer);
	}, [item.id, item.duration]);

	const config = {
		success: {
			icon: (
				<CheckCircle2 size={18} style={{ color: "#10b981", flexShrink: 0 }} />
			),
			iconBg: "var(--tint-green-bg)",
			iconBorder: "var(--tint-green-border)",
			barColor: "#10b981",
			badgeColor: "var(--tint-green-text)",
			badgeBg: "var(--tint-green-bg)",
			tag: "Success",
		},
		error: {
			icon: (
				<AlertCircle size={18} style={{ color: "#ef4444", flexShrink: 0 }} />
			),
			iconBg: "var(--tint-red-bg)",
			iconBorder: "var(--tint-red-border)",
			barColor: "#ef4444",
			badgeColor: "var(--tint-red-text)",
			badgeBg: "var(--tint-red-bg)",
			tag: "Error",
		},
		warning: {
			icon: (
				<AlertTriangle size={18} style={{ color: "#f59e0b", flexShrink: 0 }} />
			),
			iconBg: "var(--tint-amber-bg)",
			iconBorder: "var(--tint-amber-border)",
			barColor: "#f59e0b",
			badgeColor: "var(--tint-amber-text)",
			badgeBg: "var(--tint-amber-bg)",
			tag: "Warning",
		},
		info: {
			icon: <Info size={18} style={{ color: "#3b82f6", flexShrink: 0 }} />,
			iconBg: "var(--tint-blue-bg)",
			iconBorder: "var(--tint-blue-border)",
			barColor: "#3b82f6",
			badgeColor: "var(--tint-blue-text)",
			badgeBg: "var(--tint-blue-bg)",
			tag: "Info",
		},
	}[item.type];

	const isGenericTitle =
		!item.title ||
		item.title === "Operation Successful" ||
		item.title === "Action Failed" ||
		item.title === "Notice" ||
		item.title === "Warning";

	return (
		<div
			role="status"
			style={{
				pointerEvents: "auto",
				background: "var(--bg-toast)",
				backdropFilter: "blur(12px)",
				border: "1px solid var(--border-color)",
				borderRadius: "14px",
				boxShadow:
					"0 14px 35px -4px rgba(15, 23, 42, 0.14), 0 4px 12px -2px rgba(15, 23, 42, 0.06)",
				padding: "12px 14px 13px 14px",
				display: "flex",
				flexDirection: "column",
				gap: "6px",
				position: "relative",
				overflow: "hidden",
				animation: isExiting
					? "fadeOutToast 0.15s ease forwards"
					: "slideInToast 0.22s cubic-bezier(0.16, 1, 0.3, 1)",
				transition: "transform 0.15s ease, opacity 0.15s ease",
			}}
		>
			<div
				style={{
					display: "flex",
					alignItems: "flex-start",
					gap: "10px",
				}}
			>
				{/* Soft Rounded Icon Pill */}
				<div
					style={{
						width: "32px",
						height: "32px",
						borderRadius: "9px",
						background: config.iconBg,
						border: `1px solid ${config.iconBorder}`,
						display: "flex",
						alignItems: "center",
						justifyContent: "center",
						flexShrink: 0,
					}}
				>
					{config.icon}
				</div>

				{/* Content */}
				<div style={{ flex: 1, minWidth: 0, paddingTop: "1px" }}>
					{!isGenericTitle && item.title ? (
						<>
							<div
								style={{
									display: "flex",
									alignItems: "center",
									gap: "7px",
									marginBottom: "2px",
								}}
							>
								<strong
									style={{
										fontSize: "13px",
										fontWeight: 700,
										color: "var(--text-primary)",
										letterSpacing: "-0.01em",
									}}
								>
									{item.title}
								</strong>
							</div>
							<p
								style={{
									fontSize: "12.5px",
									color: "var(--text-label)",
									lineHeight: 1.45,
									margin: 0,
									wordBreak: "break-word",
								}}
							>
								{item.message}
							</p>
						</>
					) : (
						<p
							style={{
								fontSize: "13px",
								fontWeight: 600,
								color: "var(--text-primary)",
								lineHeight: 1.45,
								margin: 0,
								wordBreak: "break-word",
							}}
						>
							{item.message}
						</p>
					)}
				</div>

				{/* Close Button */}
				<button
					type="button"
					aria-label="Dismiss notification"
					onClick={() => toast.dismiss(item.id)}
					style={{
						background: "transparent",
						border: "none",
						color: "var(--text-faint)",
						cursor: "pointer",
						padding: "4px",
						borderRadius: "6px",
						display: "flex",
						alignItems: "center",
						justifyContent: "center",
						marginTop: "-1px",
						marginRight: "-2px",
						transition: "all 0.15s ease",
					}}
					onMouseEnter={(e) => {
						e.currentTarget.style.color = "var(--text-primary)";
						e.currentTarget.style.background = "var(--bg-muted)";
					}}
					onMouseLeave={(e) => {
						e.currentTarget.style.color = "var(--text-faint)";
						e.currentTarget.style.background = "transparent";
					}}
				>
					<X size={14} />
				</button>
			</div>
		</div>
	);
}
