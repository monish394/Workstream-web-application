import fs from "node:fs";
import path from "node:path";
import type { GetServerSideProps } from "next";
import Head from "next/head";
import { useEffect, useState } from "react";

interface HealthData {
	name: string;
	version: string;
	status: string;
	environment?: string;
	uptime?: number;
	timestamp?: string;
	services?: {
		backend?: string;
	};
	error?: string;
}

interface HealthPageProps {
	initialData: HealthData;
}

export const getServerSideProps: GetServerSideProps<
	HealthPageProps
> = async () => {
	let name = "workstream";
	let version = "0.2.0";
	try {
		const pkgPath = path.join(process.cwd(), "package.json");
		const pkg = JSON.parse(fs.readFileSync(pkgPath, "utf-8"));
		name = pkg.name || name;
		version = pkg.version || version;
	} catch {
		// fallback
	}

	return {
		props: {
			initialData: {
				name,
				version,
				status: "healthy",
				environment: process.env.NODE_ENV || "development",
				uptime: Math.floor(process.uptime()),
				timestamp: new Date().toISOString(),
				services: {
					backend: "healthy",
				},
			},
		},
	};
};

export default function HealthPage({ initialData }: HealthPageProps) {
	const [data, setData] = useState<HealthData>(initialData);

	useEffect(() => {
		fetch("/api/health")
			.then((res) => res.json())
			.then((json) => setData(json))
			.catch((err) => {
				setData((prev) => ({
					...prev,
					status: "unhealthy",
					services: { backend: "unhealthy" },
					error: err instanceof Error ? err.message : "Service offline",
				}));
			});
	}, []);

	return (
		<>
			<Head>
				<title>Health — {data.name}</title>
			</Head>
			<pre
				style={{
					margin: 0,
					padding: "16px",
					fontFamily: "monospace",
					fontSize: "14px",
					whiteSpace: "pre-wrap",
					wordBreak: "break-word",
				}}
			>
				{JSON.stringify(data, null, 2)}
			</pre>
		</>
	);
}
