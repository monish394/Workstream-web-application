import type { NextApiRequest, NextApiResponse } from "next";
import { getServerSession } from "next-auth/next";
import { methodGuard } from "@/lib/methodGuard";
import { db } from "@/mock-server/store";
import { authOptions } from "@/pages/api/auth/[...nextauth]";

export default async function handler(
	req: NextApiRequest,
	res: NextApiResponse,
) {
	if (!methodGuard(req, res, ["GET", "PUT", "PATCH", "DELETE"])) return;

	const session = await getServerSession(req, res, authOptions);
	if (!session?.user) {
		return res.status(401).json({ error: "Unauthorized: Please log in" });
	}

	const { id } = req.query;
	if (typeof id !== "string") {
		return res.status(400).json({ error: "Invalid project ID" });
	}

	if (req.method === "GET") {
		const project = db.projects.findById(id);
		if (!project) return res.status(404).json({ error: "Project not found" });
		return res.status(200).json(project);
	}

	if (req.method === "PUT" || req.method === "PATCH") {
		const { name, memberIds } = req.body || {};
		if (memberIds !== undefined) {
			if (!Array.isArray(memberIds) || memberIds.length === 0) {
				return res.status(400).json({
					error: "A project must have at least 1 assigned team collaborator.",
				});
			}
			const existingTasks = db.tasks.findByProject(id);
			const newMemberSet = new Set(memberIds);
			const blockedTask = existingTasks.find(
				(t) => t.assigneeId && !newMemberSet.has(t.assigneeId),
			);
			if (blockedTask?.assigneeId) {
				const blockedUser = db.users.findById(blockedTask.assigneeId);
				return res.status(400).json({
					error: `Cannot remove member "${blockedUser?.name || blockedTask.assigneeId}" because they have active assigned tasks in this project. Please reassign or delete their tasks before removing them.`,
				});
			}
		}
		if (
			name !== undefined &&
			typeof name === "string" &&
			name.trim().length < 3
		) {
			return res.status(400).json({
				error: "Project name must be at least 3 characters.",
			});
		}
		const updated = db.projects.update(id, req.body);
		if (!updated) return res.status(404).json({ error: "Project not found" });
		return res.status(200).json(updated);
	}

	if (req.method === "DELETE") {
		let userRole = session?.user?.role;
		if (session?.user?.email && !userRole) {
			const dbUser = db.users.findByEmail(session.user.email);
			if (dbUser) userRole = dbUser.role;
		}
		if (req.headers["x-user-role"] && !userRole) {
			userRole = req.headers["x-user-role"] as "admin" | "member";
		}
		if (userRole && userRole !== "admin") {
			return res
				.status(403)
				.json({ error: "Forbidden: Admin access required to delete projects" });
		}
		const permanent = req.query.permanent === "true";
		const project = db.projects.findById(id);
		if (permanent && project && !project.isDeleted) {
			return res.status(409).json({
				error: "Only soft-deleted projects can be permanently deleted.",
			});
		}
		const success = db.projects.delete(id, permanent);
		if (!success) return res.status(404).json({ error: "Project not found" });
		return res.status(200).json({
			success: true,
			message: permanent
				? "Project permanently deleted"
				: "Project deleted successfully",
		});
	}
}
