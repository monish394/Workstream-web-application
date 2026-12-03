import type http from "node:http";
import type { URL } from "node:url";
import type { Task } from "@/types/task";
import { parseBody, sendJson } from "../server";
import { db } from "../store";

export async function handleTasksRoutes(
	req: http.IncomingMessage,
	res: http.ServerResponse,
	pathname: string,
	method: string,
	parsedUrl: URL,
): Promise<boolean> {
	// -----------------------------------------------------------------------
	// /api/tasks
	// -----------------------------------------------------------------------
	if (pathname === "/api/tasks") {
		if (method === "GET") {
			const projectId = parsedUrl.searchParams.get("projectId");
			const assigneeId = parsedUrl.searchParams.get("assigneeId");
			let tasks = db.tasks.findAll();
			if (parsedUrl.searchParams.get("includeDeleted") !== "true") {
				tasks = tasks.filter((task) => !task.isDeleted);
			}
			if (projectId) tasks = tasks.filter((t) => t.projectId === projectId);
			if (assigneeId) tasks = tasks.filter((t) => t.assigneeId === assigneeId);
			sendJson(res, 200, tasks);
			return true;
		}
		if (method === "POST") {
			const body = await parseBody<Partial<Task>>(req);
			if (!body.title) {
				sendJson(res, 400, { error: "Task title is required" });
				return true;
			}
			const task = db.tasks.create({
				projectId: body.projectId || "proj-1",
				title: body.title,
				description: body.description || "",
				status: body.status || "todo",
				priority: body.priority || "medium",
				assigneeId: body.assigneeId || "usr-1",
				startDate: body.startDate || new Date().toISOString(),
				dueDate:
					body.dueDate || new Date(Date.now() + 7 * 86400000).toISOString(),
				tags: body.tags || [],
				createdBy: body.createdBy || "usr-1",
			});

			db.activities.create({
				userId: task.createdBy,
				targetUserId:
					task.assigneeId !== task.createdBy ? task.assigneeId : undefined,
				projectId: task.projectId,
				taskId: task.id,
				type: "task_created",
				message: `Created task "${task.title}"`,
				isRead: false,
			});

			if (task.assigneeId && task.assigneeId !== task.createdBy) {
				db.activities.create({
					userId: task.createdBy,
					targetUserId: task.assigneeId,
					projectId: task.projectId,
					taskId: task.id,
					type: "task_assigned",
					message: `Assigned task "${task.title}" to you`,
					isRead: false,
				});
			}

			sendJson(res, 201, task);
			return true;
		}
	}

	// -----------------------------------------------------------------------
	// /api/tasks/comments or /api/tasks/:id/comments
	// -----------------------------------------------------------------------
	const commentMatch = pathname.match(/^\/api\/tasks\/([^/]+)\/comments$/);
	if (pathname === "/api/tasks/comments" || commentMatch) {
		if (method === "POST") {
			const body = await parseBody<{
				taskId?: string;
				userId?: string;
				author?: string;
				text?: string;
				content?: string;
			}>(req);
			const taskId = commentMatch ? commentMatch[1] : body.taskId;
			const text = (body.text || body.content || "").trim();
			if (!taskId || !text) {
				sendJson(res, 400, { error: "taskId and text are required" });
				return true;
			}
			const userId = body.userId || "usr-1";
			const authorUser = db.users.findById(userId);
			const incoming = body as { role?: "admin" | "member"; author?: string };
			const role: "admin" | "member" =
				incoming.role || (authorUser?.role === "admin" ? "admin" : "member");
			const author =
				body.author ||
				authorUser?.name ||
				(role === "admin" ? "Admin" : "Team member");
			const existingTask = db.tasks.findById(taskId);
			if (!existingTask) {
				sendJson(res, 404, { error: "Task not found" });
				return true;
			}
			const updated = db.tasks.addComment(taskId, {
				author,
				role,
				text,
			});
			if (!updated) {
				sendJson(res, 404, { error: "Task not found" });
				return true;
			}

			const targetUserId =
				updated.assigneeId && updated.assigneeId !== userId
					? updated.assigneeId
					: undefined;

			db.activities.create({
				userId,
				targetUserId,
				projectId: updated.projectId,
				taskId: updated.id,
				type: "comment_added",
				message: `${author} commented on "${updated.title}"`,
				isRead: false,
			});

			sendJson(res, 201, updated);
			return true;
		}

		if (method === "DELETE") {
			const body = await parseBody<{
				taskId?: string;
				commentId?: string;
			}>(req);
			const queryTaskId = parsedUrl.searchParams.get("taskId");
			const queryCommentId = parsedUrl.searchParams.get("commentId");

			const taskId = commentMatch
				? commentMatch[1]
				: body.taskId || queryTaskId;
			const commentId = body.commentId || queryCommentId;

			if (!taskId || !commentId) {
				sendJson(res, 400, { error: "taskId and commentId are required" });
				return true;
			}

			const updated = db.tasks.deleteComment(taskId, commentId);
			if (!updated) {
				sendJson(res, 404, { error: "Task or comment not found" });
				return true;
			}

			sendJson(res, 200, updated);
			return true;
		}
	}

	// -----------------------------------------------------------------------
	// /api/tasks/:id
	// -----------------------------------------------------------------------
	const taskMatch = pathname.match(/^\/api\/tasks\/([^/]+)$/);
	if (taskMatch) {
		const id = taskMatch[1];
		if (method === "GET") {
			const task = db.tasks.findById(id);
			if (!task) {
				sendJson(res, 404, { error: "Task not found" });
				return true;
			}
			sendJson(res, 200, task);
			return true;
		}
		if (method === "PUT" || method === "PATCH") {
			const body = await parseBody<Partial<Task> & { userId?: string }>(req);
			const oldTask = db.tasks.findById(id);
			const updated = db.tasks.update(id, body);
			if (!updated) {
				sendJson(res, 404, { error: "Task not found" });
				return true;
			}

			const actor = db.users.findById(body.userId || "");
			const actorName = actor?.name || "Team member";

			// Status change notification
			if (oldTask && oldTask.status !== updated.status) {
				db.activities.create({
					userId: body.userId || updated.assigneeId || "usr-1",
					targetUserId:
						actor?.role === "member" ? undefined : updated.assigneeId,
					projectId: updated.projectId,
					taskId: updated.id,
					type:
						updated.status === "completed"
							? "task_completed"
							: "status_changed",
					message: `${actorName} updated status of "${updated.title}" to ${updated.status}`,
					isRead: false,
				});
			} else {
				db.activities.create({
					userId: body.userId || updated.assigneeId || "usr-1",
					projectId: updated.projectId,
					taskId: updated.id,
					type: "status_changed",
					message: `${actorName} updated task "${updated.title}"`,
					isRead: false,
				});
			}

			// If assignee changed, notify new assignee
			if (
				oldTask &&
				body.assigneeId &&
				oldTask.assigneeId !== body.assigneeId
			) {
				db.activities.create({
					userId: body.userId || "usr-1",
					targetUserId: body.assigneeId,
					projectId: updated.projectId,
					taskId: updated.id,
					type: "task_assigned",
					message: `Assigned task "${updated.title}" to you`,
					isRead: false,
				});
			}

			sendJson(res, 200, updated);
			return true;
		}
		if (method === "DELETE") {
			const isPermanent =
				parsedUrl.searchParams.get("permanent") === "true" ||
				parsedUrl.searchParams.get("hard") === "true";
			const task = db.tasks.findById(id);
			if (isPermanent && task && !task.isDeleted) {
				sendJson(res, 409, {
					error: "Only soft-deleted tasks can be permanently deleted.",
				});
				return true;
			}
			const deleted = db.tasks.delete(id, isPermanent);
			if (!deleted) {
				sendJson(res, 404, { error: "Task not found" });
				return true;
			}
			sendJson(res, 200, {
				success: true,
				message: isPermanent
					? "Task permanently deleted"
					: "Task deleted successfully",
			});
			return true;
		}
	}

	return false;
}
