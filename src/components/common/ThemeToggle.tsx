import { Moon, Sun } from "lucide-react";
import { useUIStore } from "@/store";

export default function ThemeToggle({ size = 38 }: { size?: number }) {
	const theme = useUIStore((s) => s.theme);
	const toggleTheme = useUIStore((s) => s.toggleTheme);

	return (
		<button
			type="button"
			onClick={toggleTheme}
			aria-label={
				theme === "dark" ? "Switch to light mode" : "Switch to dark mode"
			}
			title={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
			style={{
				width: `${size}px`,
				height: `${size}px`,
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
				flexShrink: 0,
			}}
		>
			{theme === "dark" ? <Sun size={17} /> : <Moon size={17} />}
		</button>
	);
}
