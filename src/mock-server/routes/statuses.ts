import type http from "node:http";
import { parseBody, sendJson } from "../server";
import { db } from "../store";

export async function handleStatusesRoutes(
	req: http.IncomingMessage,
	res: http.ServerResponse,
	pathname: string,
	method: string,
): Promise<boolean> {
	// Normalize path to support both /api/statuses and /statuses
	const cleanPath = pathname.startsWith("/api/") ? pathname.slice(4) : pathname;

	// -------------------------------------------------------------------------
	// /statuses
	// -------------------------------------------------------------------------
	if (cleanPath === "/statuses") {
		if (method === "GET") {
			const statuses = db.statuses.findAll();
			sendJson(res, 200, statuses);
			return true;
		}

		if (method === "POST") {
			const body = await parseBody<{ label?: string; color?: string }>(req);
			if (!body.label?.trim()) {
				sendJson(res, 400, { error: "Status label is required." });
				return true;
			}

			const existing = db.statuses.findAll();
			if (existing.length >= 5) {
				sendJson(res, 400, {
					error: "Maximum limit of 5 task statuses reached.",
				});
				return true;
			}

			try {
				const created = db.statuses.create({
					label: body.label.trim(),
					color: body.color,
				});
				sendJson(res, 201, created);
				return true;
			} catch (error: unknown) {
				const msg =
					error instanceof Error ? error.message : "Failed to create status";
				sendJson(res, 400, { error: msg });
				return true;
			}
		}
	}

	// -------------------------------------------------------------------------
	// /statuses/:id
	// -------------------------------------------------------------------------
	const statusMatch = cleanPath.match(/^\/statuses\/([^/]+)$/);
	if (statusMatch) {
		const id = statusMatch[1];
		if (method === "DELETE") {
			const result = db.statuses.delete(id);
			if (!result.success) {
				sendJson(res, 400, {
					error: result.error || "Failed to delete status.",
				});
				return true;
			}
			sendJson(res, 200, { success: true });
			return true;
		}
	}

	return false;
}
