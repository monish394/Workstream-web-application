import { TrendingUp } from "lucide-react";
import { useEffect, useState } from "react";
import {
	CartesianGrid,
	Line,
	LineChart,
	ResponsiveContainer,
	Tooltip,
	XAxis,
	YAxis,
} from "recharts";
import type { Activity } from "@/types/activity";
import { computeNiceYTicks } from "./chartUtils";

interface ActivityTrendProps {
	activities?: Activity[];
	title?: string;
	subtitle?: string;
}

export function ActivityTrendChart({
	activities = [],
	title = "Activity Trend",
	subtitle = "Task updates & events over the last 7 days",
}: ActivityTrendProps) {
	const [isMounted, setIsMounted] = useState(false);

	useEffect(() => {
		setIsMounted(true);
	}, []);

	const dayNames = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
	const chartData: { name: string; value: number }[] = [];

	for (let i = 6; i >= 0; i--) {
		const d = new Date();
		d.setDate(d.getDate() - i);
		d.setHours(0, 0, 0, 0);

		const dayLabel = `${d.getDate()} ${dayNames[d.getDay()]}`;

		const count = activities.filter((a) => {
			const aDate = new Date(a.createdAt);
			return (
				aDate.getFullYear() === d.getFullYear() &&
				aDate.getMonth() === d.getMonth() &&
				aDate.getDate() === d.getDate()
			);
		}).length;

		chartData.push({ name: dayLabel, value: count });
	}

	const maxVal = Math.max(...chartData.map((d) => d.value), 0);
	const { yMax, yTicks } = computeNiceYTicks(maxVal);

	const totalActions = chartData.reduce((acc, d) => acc + d.value, 0);

	return (
		<div
			style={{
				background: "var(--bg-surface)",
				borderRadius: "18px",
				border: "1px solid var(--border-color)",
				boxShadow: "0 2px 10px rgba(0,0,0,0.03)",
				padding: "20px 22px",
				display: "flex",
				flexDirection: "column",
				justifyContent: "space-between",
				minHeight: "330px",
			}}
		>
			<div
				style={{
					display: "flex",
					justifyContent: "space-between",
					alignItems: "flex-start",
					marginBottom: "8px",
				}}
			>
				<div>
					<h3
						style={{
							fontSize: "15px",
							fontWeight: 700,
							color: "var(--text-primary)",
							margin: 0,
						}}
					>
						{title}
					</h3>
					<p
						style={{
							fontSize: "11px",
							color: "var(--text-faint)",
							margin: "3px 0 0 0",
						}}
					>
						{subtitle}
					</p>
				</div>

				<div
					style={{
						width: "32px",
						height: "32px",
						borderRadius: "8px",
						background: "var(--tint-blue-bg)",
						border: "1px solid #dbeafe",
						color: "#2563eb",
						display: "flex",
						alignItems: "center",
						justifyContent: "center",
					}}
				>
					<TrendingUp size={16} />
				</div>
			</div>

			<div style={{ width: "100%", height: "190px" }}>
				{!isMounted ? (
					<div
						style={{
							height: "100%",
							display: "flex",
							alignItems: "center",
							justifyContent: "center",
							color: "var(--text-faint)",
							fontSize: "12px",
						}}
					>
						Loading chart…
					</div>
				) : (
					<ResponsiveContainer width="100%" height={190}>
						<LineChart
							data={chartData}
							margin={{ top: 15, right: 12, left: -22, bottom: 4 }}
						>
							<CartesianGrid stroke="var(--chart-grid)" vertical={false} />
							<XAxis
								dataKey="name"
								tick={{ fontSize: 9.5, fill: "var(--text-muted)" }}
								axisLine={{ stroke: "var(--border-color)" }}
								tickLine={false}
							/>
							<YAxis
								domain={[0, yMax]}
								ticks={yTicks}
								allowDecimals={false}
								tick={{ fontSize: 9.5, fill: "var(--text-faint)" }}
								axisLine={false}
								tickLine={false}
							/>
							<Tooltip
								// eslint-disable-next-line @typescript-eslint/no-explicit-any
								formatter={
									((value: unknown) => [
										`${Number(value) || 0} events`,
										"Activity",
									]) as never
								}
								contentStyle={{
									backgroundColor: "#0f172a",
									border: "none",
									borderRadius: "8px",
									color: "#ffffff",
									fontSize: "12px",
									padding: "6px 10px",
								}}
								itemStyle={{ color: "#ffffff" }}
							/>
							<Line
								type="linear"
								dataKey="value"
								stroke="#2563eb"
								strokeWidth={2.5}
								dot={{
									r: 4,
									fill: "var(--bg-surface)",
									stroke: "#2563eb",
									strokeWidth: 2.5,
								}}
								activeDot={{
									r: 6,
									fill: "#2563eb",
									stroke: "var(--bg-surface)",
									strokeWidth: 2,
								}}
							/>
						</LineChart>
					</ResponsiveContainer>
				)}
			</div>

			<div
				style={{
					fontSize: "11.5px",
					color: "var(--text-muted)",
					textAlign: "center",
					marginTop: "8px",
					paddingTop: "10px",
					borderTop: "1px solid var(--border-subtle)",
				}}
			>
				Total 7-day activity:{" "}
				<strong style={{ color: "var(--text-primary)" }}>
					{totalActions} actions
				</strong>
			</div>
		</div>
	);
}
