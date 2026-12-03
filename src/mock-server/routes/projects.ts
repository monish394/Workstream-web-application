import type http from "node:http";
import type { Project } from "@/types/project";
import { parseBody, sendJson } from "../server";
import { db } from "../store";

export async function handleProjectsRoutes(
	req: http.IncomingMessage,
	res: http.ServerResponse,
	pathname: string,
	method: string,
): Promise<boolean> {
	// -----------------------------------------------------------------------
	// /api/projects
	// -----------------------------------------------------------------------
	if (pathname === "/api/projects") {
		if (method === "GET") {
			const url = new URL(req.url || "", `http://${req.headers.host}`);
			const includeDeleted = url.searchParams.get("includeDeleted") === "true";
			sendJson(
				res,
				200,
				db.projects
					.findAll()
					.filter((project) => includeDeleted || !project.isDeleted),
			);
			return true;
		}
		if (method === "POST") {
			const body = await parseBody<Partial<Project>>(req);
			if (!body.name) {
				sendJson(res, 400, { error: "Project name is required" });
				return true;
			}
			const project = db.projects.create({
				name: body.name,
				description: body.description || "",
				status: body.status || "active",
				memberIds: body.memberIds || ["usr-1"],
				createdBy: body.createdBy || "usr-1",
			});
			sendJson(res, 201, project);
			return true;
		}
	}

	// -----------------------------------------------------------------------
	// /api/projects/:id
	// -----------------------------------------------------------------------
	const projMatch = pathname.match(/^\/api\/projects\/([^/]+)$/);
	if (projMatch) {
		const id = projMatch[1];
		if (method === "GET") {
			const project = db.projects.findById(id);
			if (!project) {
				sendJson(res, 404, { error: "Project not found" });
				return true;
			}
			sendJson(res, 200, project);
			return true;
		}
		if (method === "PUT" || method === "PATCH") {
			const body = await parseBody<Partial<Project>>(req);
			if (body.memberIds !== undefined) {
				if (!Array.isArray(body.memberIds) || body.memberIds.length === 0) {
					sendJson(res, 400, {
						error: "A project must have at least 1 assigned team collaborator.",
					});
					return true;
				}
				const existingTasks = db.tasks.findByProject(id);
				const newMemberSet = new Set(body.memberIds);
				const blockedTask = existingTasks.find(
					(t) => t.assigneeId && !newMemberSet.has(t.assigneeId),
				);
				if (blockedTask?.assigneeId) {
					const blockedUser = db.users.findById(blockedTask.assigneeId);
					sendJson(res, 400, {
						error: `Cannot remove member "${blockedUser?.name || blockedTask.assigneeId}" because they have active assigned tasks in this project. Please reassign or delete their tasks before removing them.`,
					});
					return true;
				}
			}
			if (body.name !== undefined && body.name.trim().length < 3) {
				sendJson(res, 400, {
					error: "Project name must be at least 3 characters.",
				});
				return true;
			}
			const updated = db.projects.update(id, body);
			if (!updated) {
				sendJson(res, 404, { error: "Project not found" });
				return true;
			}
			sendJson(res, 200, updated);
			return true;
		}
		if (method === "DELETE") {
			const url = new URL(req.url || "", `http://${req.headers.host}`);
			const permanent = url.searchParams.get("permanent") === "true";
			const project = db.projects.findById(id);
			if (permanent && project && !project.isDeleted) {
				sendJson(res, 409, {
					error: "Only soft-deleted projects can be permanently deleted.",
				});
				return true;
			}
			const deleted = db.projects.delete(id, permanent);
			if (!deleted) {
				sendJson(res, 404, { error: "Project not found" });
				return true;
			}
			sendJson(res, 200, {
				success: true,
				message: permanent
					? "Project permanently deleted"
					: "Project deleted successfully",
			});
			return true;
		}
	}

	return false;
}
