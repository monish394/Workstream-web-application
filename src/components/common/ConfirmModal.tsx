import { AlertTriangle, ArrowRightLeft, Loader2, Trash2 } from "lucide-react";
import type React from "react";
import { useEffect, useRef } from "react";

export interface ConfirmModalProps {
	isOpen: boolean;
	title: string;
	subtitle?: string;
	message: React.ReactNode;
	confirmText?: string;
	cancelText?: string;
	variant?: "danger" | "primary" | "warning" | "success";
	isLoading?: boolean;
	onConfirm: () => void;
	onClose: () => void;
}

export default function ConfirmModal({
	isOpen,
	title,
	subtitle,
	message,
	confirmText = "Confirm",
	cancelText = "Cancel",
	variant = "primary",
	isLoading = false,
	onConfirm,
	onClose,
}: ConfirmModalProps) {
	const mouseDownOnBackdropRef = useRef(false);

	// Close on Escape key
	useEffect(() => {
		if (!isOpen) return;
		const handleKeyDown = (e: KeyboardEvent) => {
			if (e.key === "Escape" && !isLoading) {
				onClose();
			}
		};
		window.addEventListener("keydown", handleKeyDown);
		return () => window.removeEventListener("keydown", handleKeyDown);
	}, [isOpen, isLoading, onClose]);

	if (!isOpen) return null;

	const isDanger = variant === "danger";
	const isWarning = variant === "warning";
	const isDelete =
		isDanger &&
		(title.toLowerCase().includes("delete") ||
			confirmText.toLowerCase().includes("delete"));

	return (
		<div
			role="dialog"
			aria-modal="true"
			aria-labelledby="confirm-modal-title"
			tabIndex={-1}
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
			onMouseDown={(e) => {
				mouseDownOnBackdropRef.current = e.target === e.currentTarget;
			}}
			onClick={(e) => {
				if (
					e.target === e.currentTarget &&
					mouseDownOnBackdropRef.current &&
					!isLoading
				) {
					onClose();
				}
				mouseDownOnBackdropRef.current = false;
			}}
			onKeyDown={(e) => {
				if (e.key === "Escape" && !isLoading) {
					onClose();
				}
			}}
		>
			<div
				style={{
					background: "var(--bg-surface)",
					borderRadius: "14px",
					width: "100%",
					maxWidth: "420px",
					boxShadow: "var(--shadow-modal)",
					border: "1px solid var(--border-color)",
					overflow: "hidden",
					display: "flex",
					flexDirection: "column",
					position: "relative",
					animation: "scaleUp 0.15s ease-out",
				}}
			>
				{/* Header & Body */}
				<div style={{ padding: "20px 20px 16px 20px" }}>
					<div
						style={{ display: "flex", alignItems: "flex-start", gap: "14px" }}
					>
						{/* Clean Icon Badge */}
						<div
							style={{
								width: "40px",
								height: "40px",
								borderRadius: "10px",
								flexShrink: 0,
								display: "flex",
								alignItems: "center",
								justifyContent: "center",
								background: isDanger
									? "var(--tint-red-bg)"
									: isWarning
										? "var(--tint-amber-bg)"
										: "var(--tint-blue-bg)",
								color: isDanger
									? "var(--tint-red-text)"
									: isWarning
										? "var(--tint-amber-text)"
										: "var(--tint-blue-text)",
								border: `1px solid ${
									isDanger
										? "var(--tint-red-border)"
										: isWarning
											? "var(--tint-amber-border)"
											: "var(--tint-blue-border)"
								}`,
							}}
						>
							{isDelete ? (
								<Trash2 size={20} />
							) : isDanger || isWarning ? (
								<AlertTriangle size={20} />
							) : (
								<ArrowRightLeft size={20} />
							)}
						</div>

						{/* Title & Message */}
						<div style={{ flex: 1, minWidth: 0 }}>
							<h3
								id="confirm-modal-title"
								style={{
									fontSize: "16px",
									fontWeight: 700,
									color: "var(--text-primary)",
									margin: "0 0 6px 0",
									lineHeight: 1.3,
								}}
							>
								{title}
							</h3>
							{subtitle && (
								<p
									style={{
										margin: "0 0 6px 0",
										fontSize: "12px",
										color: "var(--text-muted)",
									}}
								>
									{subtitle}
								</p>
							)}
							<div
								style={{
									fontSize: "13.5px",
									color: "var(--text-label)",
									lineHeight: 1.5,
									overflowWrap: "anywhere",
									wordBreak: "break-word",
								}}
							>
								{message}
							</div>
						</div>
					</div>
				</div>

				{/* Actions Footer */}
				<div
					style={{
						display: "flex",
						alignItems: "center",
						justifyContent: "flex-end",
						gap: "8px",
						padding: "12px 20px",
						background: "var(--bg-subtle)",
						borderTop: "1px solid var(--border-subtle)",
					}}
				>
					<button
						type="button"
						onClick={onClose}
						disabled={isLoading}
						style={{
							padding: "7px 14px",
							fontSize: "13px",
							fontWeight: 500,
							color: "var(--text-label)",
							background: "var(--bg-surface)",
							border: "1px solid var(--border-strong)",
							borderRadius: "7px",
							cursor: isLoading ? "not-allowed" : "pointer",
							transition: "background 0.15s",
						}}
					>
						{cancelText}
					</button>

					<button
						type="button"
						onClick={onConfirm}
						disabled={isLoading}
						style={{
							padding: "7px 16px",
							fontSize: "13px",
							fontWeight: 600,
							color: "#ffffff",
							background: isDanger
								? "#dc2626"
								: isWarning
									? "#d97706"
									: "#2563eb",
							border: "none",
							borderRadius: "7px",
							cursor: isLoading ? "not-allowed" : "pointer",
							display: "inline-flex",
							alignItems: "center",
							gap: "6px",
							transition: "background 0.15s",
							opacity: isLoading ? 0.75 : 1,
						}}
					>
						{isLoading ? (
							<>
								<Loader2 size={13} className="animate-spin" />
								<span>Processing...</span>
							</>
						) : (
							confirmText
						)}
					</button>
				</div>
			</div>
		</div>
	);
}
