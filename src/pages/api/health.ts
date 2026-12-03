import fs from "node:fs";
import http from "node:http";
import https from "node:https";
import path from "node:path";
import type { NextApiRequest, NextApiResponse } from "next";

function pingBackend(urlStr: string): Promise<boolean> {
	return new Promise((resolve) => {
		try {
			const parsed = new URL(urlStr);
			const isHttps = parsed.protocol === "https:";
			const client = isHttps ? https : http;

			let checkPath = parsed.pathname.replace(/\/$/, "");
			if (!checkPath.endsWith("/health")) {
				checkPath = `${checkPath}/health`;
			}

			const req = client.get(
				{
					hostname: parsed.hostname,
					port: parsed.port || (isHttps ? 443 : 80),
					path: checkPath,
					timeout: 2500,
				},
				(res) => {
					resolve(Boolean(res.statusCode && res.statusCode < 500));
				},
			);

			req.on("error", () => resolve(false));
			req.on("timeout", () => {
				req.destroy();
				resolve(false);
			});
		} catch {
			resolve(false);
		}
	});
}

export default async function handler(
	req: NextApiRequest,
	res: NextApiResponse,
) {
	if (req.method !== "GET" && req.method !== "HEAD") {
		return res.status(405).json({ error: "Method not allowed" });
	}

	let pkgName = "workstream";
	let pkgVersion = "0.2.0";

	try {
		const pkgPath = path.join(process.cwd(), "package.json");
		const pkgContent = JSON.parse(fs.readFileSync(pkgPath, "utf-8"));
		pkgName = pkgContent.name || pkgName;
		pkgVersion = pkgContent.version || pkgVersion;
	} catch {
		// fallback to defaults if reading package.json fails
	}

	const environment = process.env.NODE_ENV || "development";
	const uptime = Math.floor(process.uptime());
	const timestamp = new Date().toISOString();

	// Determine backend server target to check
	const backendUrl =
		process.env.NEXT_PUBLIC_API_URL ||
		process.env.API_URL ||
		(process.env.NODE_ENV !== "production"
			? "http://127.0.0.1:4000/api"
			: undefined);

	// If backend URL is specified and not same-origin internal Next route
	if (backendUrl && !backendUrl.startsWith("/")) {
		const isBackendHealthy = await pingBackend(backendUrl);

		if (!isBackendHealthy) {
			return res.status(503).json({
				name: pkgName,
				version: pkgVersion,
				status: "unhealthy",
				environment,
				uptime,
				timestamp,
				services: {
					backend: "unhealthy",
				},
			});
		}

		return res.status(200).json({
			name: pkgName,
			version: pkgVersion,
			status: "healthy",
			environment,
			uptime,
			timestamp,
			services: {
				backend: "healthy",
			},
		});
	}

	return res.status(200).json({
		name: pkgName,
		version: pkgVersion,
		status: "healthy",
		environment,
		uptime,
		timestamp,
		services: {
			backend: "healthy",
		},
	});
}
