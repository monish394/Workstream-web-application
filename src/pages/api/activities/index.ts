import type { NextApiRequest, NextApiResponse } from "next";
import { getServerSession } from "next-auth/next";
import { methodGuard } from "@/lib/methodGuard";
import { db } from "@/mock-server/store";
import { authOptions } from "@/pages/api/auth/[...nextauth]";

export default async function handler(
	req: NextApiRequest,
	res: NextApiResponse,
) {
	if (!methodGuard(req, res, ["GET", "POST", "PATCH"])) return;

	const session = await getServerSession(req, res, authOptions);
	if (!session?.user) {
		return res.status(401).json({ error: "Unauthorized: Please log in" });
	}

	if (req.method === "GET") {
		const { userId, projectId, unreadOnly } = req.query;
		let activities = db.activities.findAll();
		if (userId && typeof userId === "string") {
			activities =
				unreadOnly === "true"
					? db.activities.findUnread(userId)
					: db.activities.findByUser(userId);
		} else if (projectId && typeof projectId === "string") {
			activities = db.activities.findByProject(projectId);
		}
		return res.status(200).json(activities);
	}

	if (req.method === "POST") {
		const { userId, projectId, taskId, type, message } = req.body;
		if (!userId || !type || !message) {
			return res
				.status(400)
				.json({ error: "userId, type and message are required" });
		}
		const newActivity = db.activities.create({
			userId,
			projectId,
			taskId,
			type,
			message,
			isRead: false,
		});
		return res.status(201).json(newActivity);
	}

	if (req.method === "PATCH") {
		const { id, userId, markAllRead } = req.body;
		if (markAllRead) {
			const targetUser =
				userId || (session.user.role === "admin" ? undefined : session.user.id);
			db.activities.markAllRead(targetUser);
			return res
				.status(200)
				.json({ success: true, message: "All marked as read" });
		}
		if (id) {
			const updated = db.activities.markRead(id);
			return res.status(200).json(updated);
		}
		return res.status(400).json({ error: "id or markAllRead required" });
	}

	res.setHeader("Allow", ["GET", "POST", "PATCH"]);
	return res.status(405).json({ error: `Method ${req.method} Not Allowed` });
}
