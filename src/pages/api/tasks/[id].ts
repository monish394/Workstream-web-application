import type { NextApiRequest, NextApiResponse } from "next";
import { getServerSession } from "next-auth";
import { methodGuard } from "@/lib/methodGuard";
import { db } from "@/mock-server/store";
import { authOptions } from "@/pages/api/auth/[...nextauth]";

export default async function handler(
	req: NextApiRequest,
	res: NextApiResponse,
) {
	if (!methodGuard(req, res, ["GET", "PUT", "PATCH", "DELETE"])) return;

	const { id } = req.query;
	if (typeof id !== "string") {
		return res.status(400).json({ error: "Invalid task ID" });
	}

	if (req.method === "GET") {
		const task = db.tasks.findById(id);
		if (!task) return res.status(404).json({ error: "Task not found" });
		return res.status(200).json(task);
	}

	if (req.method === "PUT" || req.method === "PATCH") {
		const existingTask = db.tasks.findById(id);
		if (!existingTask) return res.status(404).json({ error: "Task not found" });

		// Safely resolve user session
		let session = null;
		try {
			session = await getServerSession(req, res, authOptions);
		} catch (e) {
			console.error("Session lookup error in tasks API:", e);
		}

		let userRole = session?.user?.role;
		let userId = session?.user?.id;

		// Fallback lookup by email from db if id or role is not attached to session
		if (session?.user?.email && (!userRole || !userId)) {
			const dbUser = db.users.findByEmail(session.user.email);
			if (dbUser) {
				userRole = dbUser.role;
				userId = dbUser.id;
			}
		}

		// Also check req.body.userId if provided by client
		if (!userId && req.body?.userId) {
			const dbUser = db.users.findById(req.body.userId);
			if (dbUser) {
				userRole = dbUser.role;
				userId = dbUser.id;
			}
		}

		// Admin can edit all tasks without restriction!
		// If authenticated as a member, they can only edit tasks assigned to them:
		if (userRole && userRole !== "admin") {
			if (
				userId &&
				existingTask.assigneeId &&
				existingTask.assigneeId !== userId
			) {
				return res.status(403).json({
					error:
						"Forbidden: You can only edit the status of tasks assigned to you.",
				});
			}
		}

		const { userId: _bodyUserId, ...updateData } = req.body || {};
		const updated = db.tasks.update(id, updateData);
		if (!updated) return res.status(404).json({ error: "Task not found" });

		const actorName = session?.user?.name || "Team member";
		const actorId = session?.user?.id || req.body.userId || "usr-1";

		if (existingTask.status !== updated.status) {
			db.activities.create({
				userId: actorId,
				targetUserId: userRole === "member" ? undefined : updated.assigneeId,
				projectId: updated.projectId,
				taskId: updated.id,
				type:
					updated.status === "completed" ? "task_completed" : "status_changed",
				message: `${actorName} updated status of "${updated.title}" to ${updated.status}`,
				isRead: false,
			});
		} else {
			db.activities.create({
				userId: actorId,
				projectId: updated.projectId,
				taskId: updated.id,
				type: "status_changed",
				message: `${actorName} updated task "${updated.title}"`,
				isRead: false,
			});
		}

		if (
			updateData.assigneeId &&
			existingTask.assigneeId !== updateData.assigneeId
		) {
			db.activities.create({
				userId: actorId,
				targetUserId: updateData.assigneeId,
				projectId: updated.projectId,
				taskId: updated.id,
				type: "task_assigned",
				message: `Assigned task "${updated.title}" to you`,
				isRead: false,
			});
		}

		return res.status(200).json(updated);
	}

	if (req.method === "DELETE") {
		let session = null;
		try {
			session = await getServerSession(req, res, authOptions);
		} catch (e) {
			console.error("Session lookup error in tasks API:", e);
		}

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
				.json({ error: "Forbidden: Admin access required to delete tasks" });
		}

		const isPermanent =
			req.query.permanent === "true" || req.query.hard === "true";
		const task = db.tasks.findById(id);
		if (isPermanent && task && !task.isDeleted) {
			return res.status(409).json({
				error: "Only soft-deleted tasks can be permanently deleted.",
			});
		}
		const success = db.tasks.delete(id, isPermanent);
		if (!success) return res.status(404).json({ error: "Task not found" });
		return res.status(200).json({
			success: true,
			message: isPermanent
				? "Task permanently deleted"
				: "Task deleted successfully",
		});
	}
}
