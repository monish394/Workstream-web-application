import type { NextApiRequest, NextApiResponse } from "next";
import { getServerSession } from "next-auth/next";
import { methodGuard } from "@/lib/methodGuard";
import { db } from "@/mock-server/store";
import { authOptions } from "@/pages/api/auth/[...nextauth]";

export default async function handler(
	req: NextApiRequest,
	res: NextApiResponse,
) {
	if (!methodGuard(req, res, ["GET", "POST"])) return;

	const session = await getServerSession(req, res, authOptions);
	if (!session?.user) {
		return res.status(401).json({ error: "Unauthorized: Please log in" });
	}

	if (req.method === "GET") {
		res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate");
		const { projectId, assigneeId } = req.query;
		let tasks = db.tasks.findAll();
		if (req.query.includeDeleted !== "true") {
			tasks = tasks.filter((task) => !task.isDeleted);
		}
		if (projectId && typeof projectId === "string") {
			tasks = tasks.filter((t) => t.projectId === projectId);
		}
		if (assigneeId && typeof assigneeId === "string") {
			tasks = tasks.filter((t) => t.assigneeId === assigneeId);
		}
		return res.status(200).json(tasks);
	}

	if (req.method === "POST") {
		const {
			projectId,
			title,
			description,
			status,
			priority,
			assigneeId,
			startDate,
			dueDate,
			tags,
			createdBy,
		} = req.body;
		if (!title) {
			return res.status(400).json({ error: "Task title is required" });
		}
		const newTask = db.tasks.create({
			projectId: projectId || "proj-1",
			title,
			description: description || "",
			status: status || "todo",
			priority: priority || "medium",
			assigneeId: assigneeId || "usr-1",
			startDate: startDate || new Date().toISOString(),
			dueDate: dueDate || new Date(Date.now() + 7 * 86400000).toISOString(),
			tags: tags || [],
			createdBy: createdBy || "usr-1",
		});

		db.activities.create({
			userId: createdBy || "usr-1",
			targetUserId:
				newTask.assigneeId !== createdBy ? newTask.assigneeId : undefined,
			projectId: newTask.projectId,
			taskId: newTask.id,
			type: "task_created",
			message: `Created task "${newTask.title}"`,
			isRead: false,
		});

		if (newTask.assigneeId && newTask.assigneeId !== createdBy) {
			db.activities.create({
				userId: createdBy || "usr-1",
				targetUserId: newTask.assigneeId,
				projectId: newTask.projectId,
				taskId: newTask.id,
				type: "task_assigned",
				message: `Assigned task "${newTask.title}" to you`,
				isRead: false,
			});
		}

		return res.status(201).json(newTask);
	}

	res.setHeader("Allow", ["GET", "POST"]);
	return res.status(405).json({ error: `Method ${req.method} Not Allowed` });
}
