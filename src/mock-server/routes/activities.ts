import type http from "node:http";
import type { URL } from "node:url";
import type { Activity } from "@/types/activity";
import { parseBody, sendJson } from "../server";
import { db } from "../store";

export async function handleActivitiesRoutes(
	req: http.IncomingMessage,
	res: http.ServerResponse,
	pathname: string,
	method: string,
	parsedUrl: URL,
): Promise<boolean> {
	// -----------------------------------------------------------------------
	// /api/activities
	// -----------------------------------------------------------------------
	if (pathname === "/api/activities" || pathname === "/api/activities/read") {
		if (method === "GET") {
			const userId =
				parsedUrl.searchParams.get("userId") ||
				parsedUrl.searchParams.get("user_id");
			const projectId =
				parsedUrl.searchParams.get("projectId") ||
				parsedUrl.searchParams.get("project_id");
			const unreadOnly =
				parsedUrl.searchParams.get("unreadOnly") === "true" ||
				parsedUrl.searchParams.get("unread_only") === "true";

			let activities = db.activities.findAll();
			if (userId) {
				activities = unreadOnly
					? db.activities.findUnread(userId)
					: db.activities.findByUser(userId);
			} else if (projectId) {
				activities = db.activities.findByProject(projectId);
			}
			sendJson(res, 200, activities);
			return true;
		}
		if (method === "POST") {
			const body = await parseBody<Partial<Activity>>(req);
			if (!body.userId || !body.type || !body.message) {
				sendJson(res, 400, {
					error: "userId, type and message are required",
				});
				return true;
			}
			const activity = db.activities.create({
				userId: body.userId,
				projectId: body.projectId,
				taskId: body.taskId,
				type: body.type,
				message: body.message,
				isRead: false,
			});
			sendJson(res, 201, activity);
			return true;
		}
		if (method === "PATCH") {
			const body = await parseBody<{
				id?: string;
				markAllRead?: boolean;
				userId?: string;
			}>(req);
			const queryId =
				parsedUrl.searchParams.get("id") ||
				parsedUrl.searchParams.get("activity_id");
			const isAll =
				body.markAllRead ||
				parsedUrl.searchParams.get("all") === "true" ||
				parsedUrl.searchParams.get("markAllRead") === "true";

			if (isAll) {
				db.activities.markAllRead(body.userId);
				sendJson(res, 200, {
					success: true,
					message: "All marked as read",
				});
				return true;
			}
			const targetId = body.id || queryId;
			if (targetId) {
				const updated = db.activities.markRead(targetId);
				sendJson(
					res,
					200,
					updated || { success: true, message: "Marked as read" },
				);
				return true;
			}
			db.activities.markAllRead();
			sendJson(res, 200, { success: true, message: "All marked as read" });
			return true;
		}
	}

	return false;
}
