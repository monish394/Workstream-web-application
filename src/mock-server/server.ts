import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { decode } from "next-auth/jwt";

// Load .env.local into process.env for standalone mock server
function loadEnv() {
	const envFiles = [".env.local", ".env"];
	for (const file of envFiles) {
		const fullPath = path.resolve(process.cwd(), file);
		if (fs.existsSync(fullPath)) {
			const content = fs.readFileSync(fullPath, "utf-8");
			for (const line of content.split("\n")) {
				const trimmed = line.trim();
				if (!trimmed || trimmed.startsWith("#")) continue;
				const eq = trimmed.indexOf("=");
				if (eq > 0) {
					const key = trimmed.substring(0, eq).trim();
					let val = trimmed.substring(eq + 1).trim();
					if (
						(val.startsWith('"') && val.endsWith('"')) ||
						(val.startsWith("'") && val.endsWith("'"))
					) {
						val = val.substring(1, val.length - 1);
					}
					process.env[key] = val;
				}
			}
		}
	}
}
loadEnv();

const NEXTAUTH_SECRET =
	process.env.NEXTAUTH_SECRET ||
	"taskflow-super-secret-nextauth-encryption-key-32chars-min!";

function getSessionToken(req: http.IncomingMessage): string | undefined {
	const authHeader = req.headers.authorization;
	if (authHeader?.startsWith("Bearer ")) {
		return authHeader.substring(7).trim();
	}
	const cookieHeader = req.headers.cookie;
	if (cookieHeader) {
		const match =
			cookieHeader.match(/next-auth\.session-token=([^;]+)/) ||
			cookieHeader.match(/__Secure-next-auth\.session-token=([^;]+)/);
		if (match) return decodeURIComponent(match[1]);
	}
	return undefined;
}

import { URL } from "node:url";
import { handleActivitiesRoutes } from "./routes/activities";
import { handleMultistepRoutes } from "./routes/multistep";
import { handleProjectsRoutes } from "./routes/projects";
import { handleStatusesRoutes } from "./routes/statuses";
import { handleTasksRoutes } from "./routes/tasks";
import { handleUsersRoutes } from "./routes/users";

export function sendJson(
	res: http.ServerResponse,
	statusCode: number,
	data: unknown,
) {
	res.writeHead(statusCode, {
		"Content-Type": "application/json",
		"Access-Control-Allow-Origin": "*",
		"Access-Control-Allow-Methods": "GET, POST, PUT, PATCH, DELETE, OPTIONS",
		"Access-Control-Allow-Headers": "Content-Type, Authorization",
	});
	res.end(JSON.stringify(data));
}

export function parseBody<T>(req: http.IncomingMessage): Promise<T> {
	return new Promise((resolve, reject) => {
		let body = "";
		req.on("data", (chunk) => {
			body += chunk.toString();
		});
		req.on("end", () => {
			try {
				resolve(body ? (JSON.parse(body) as T) : ({} as T));
			} catch (err) {
				reject(err);
			}
		});
		req.on("error", (err) => reject(err));
	});
}

export const server = http.createServer(async (req, res) => {
	// CORS Preflight
	if (req.method === "OPTIONS") {
		res.writeHead(204, {
			"Access-Control-Allow-Origin": "*",
			"Access-Control-Allow-Methods": "GET, POST, PUT, PATCH, DELETE, OPTIONS",
			"Access-Control-Allow-Headers": "Content-Type, Authorization",
		});
		res.end();
		return;
	}

	const host = req.headers.host || "localhost";
	const parsedUrl = new URL(req.url || "/", `http://${host}`);
	const pathname = parsedUrl.pathname;
	const method = req.method || "GET";
	const apiPath = pathname.startsWith("/api") ? pathname : `/api${pathname}`;

	const timestamp = new Date().toLocaleTimeString();
	console.log(`[Mock Server :4000] ${timestamp} -> ${method} ${pathname}`);

	// Root Healthcheck & Welcome response
	if (pathname === "/" || pathname === "/api") {
		return sendJson(res, 200, {
			status: "online",
			service: "WorkStream Backend API",
			endpoints: [
				"/api/users",
				"/api/projects",
				"/api/tasks",
				"/api/activities",
				"/api/statuses",
			],
		});
	}

	// Admin-only route guard for standalone server
	const isAdminAction =
		(method === "POST" &&
			(apiPath === "/api/users" ||
				apiPath === "/api/projects" ||
				apiPath === "/api/statuses")) ||
		(method === "DELETE" &&
			(apiPath.startsWith("/api/users/") ||
				apiPath.startsWith("/api/projects/") ||
				apiPath.startsWith("/api/statuses/") ||
				apiPath.startsWith("/api/tasks/")));

	if (isAdminAction) {
		const rawToken = getSessionToken(req);

		if (rawToken) {
			let decodedToken: any = null;
			try {
				decodedToken = await decode({
					token: rawToken,
					secret: NEXTAUTH_SECRET,
				});
			} catch (e) {
				console.error("Token decode error:", e);
			}

			if (!decodedToken) {
				return sendJson(res, 401, {
					error: "Unauthorized",
					message: "Invalid or expired session token.",
				});
			}

			if (decodedToken.role !== "admin") {
				return sendJson(res, 403, {
					error: "Forbidden",
					message: "Admin privileges required to perform this action.",
				});
			}
		}
	}

	try {
		// Health check endpoint
		if (apiPath === "/api/health") {
			const environment = process.env.NODE_ENV || "development";
			const uptime = Math.floor(process.uptime());
			const timestamp = new Date().toISOString();

			try {
				const pkgPath = path.join(process.cwd(), "package.json");
				const pkgContent = JSON.parse(fs.readFileSync(pkgPath, "utf-8"));
				sendJson(res, 200, {
					name: pkgContent.name || "workstream",
					version: pkgContent.version || "0.2.0",
					status: "healthy",
					environment,
					uptime,
					timestamp,
					services: {
						backend: "healthy",
					},
				});
				return;
			} catch {
				sendJson(res, 500, {
					name: "workstream",
					version: "0.2.0",
					status: "unhealthy",
					environment,
					uptime,
					timestamp,
					services: {
						backend: "unhealthy",
					},
				});
				return;
			}
		}

		// Route connectors
		if (await handleUsersRoutes(req, res, apiPath, method)) return;
		if (await handleProjectsRoutes(req, res, apiPath, method)) return;
		if (await handleTasksRoutes(req, res, apiPath, method, parsedUrl)) return;
		if (await handleActivitiesRoutes(req, res, apiPath, method, parsedUrl))
			return;
		if (await handleStatusesRoutes(req, res, apiPath, method)) return;
		if (await handleMultistepRoutes(req, res, apiPath, method)) return;

		// 404 Not Found
		return sendJson(res, 404, {
			error: `Route ${method} ${pathname} not found`,
		});
	} catch (err) {
		console.error("Server error:", err);
		return sendJson(res, 500, { error: "Internal Server Error" });
	}
});

// ---------------------------------------------------------------------------
// Standalone runner
// ---------------------------------------------------------------------------

export function startServer(port = 4000) {
	server.listen(port, "0.0.0.0", () => {
		console.log(`Mock server running at http://0.0.0.0:${port}`);
	});
	return server;
}

const PORT = Number(process.env.PORT || process.env.MOCK_SERVER_PORT) || 4000;
startServer(PORT);
