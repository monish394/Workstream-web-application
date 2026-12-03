import type { NextApiRequest, NextApiResponse } from "next";
import { methodGuard } from "@/lib/methodGuard";
import { db } from "@/mock-server/store";
import { reviewSchema } from "@/validations/multistep";

export default function handler(req: NextApiRequest, res: NextApiResponse) {
	if (!methodGuard(req, res, ["POST"])) return;
	const payload = req.body.data || req.body.values || req.body;
	const result = reviewSchema.safeParse(payload);

	if (!result.success) {
		return res.status(400).json({
			valid: false,
			step: 3,
			errors: result.error.flatten().fieldErrors,
		});
	}

	// If finalize flag or action is submit, create task and activity log
	if (req.body.action === "submit" || req.body.createTask) {
		const taskData = result.data;
		const newTask = db.tasks.create({
			projectId: taskData.projectId,
			title: taskData.title,
			description: taskData.description || "",
			status: "todo",
			priority: taskData.priority,
			assigneeId: taskData.assigneeId,
			startDate: taskData.startDate
				? new Date(taskData.startDate).toISOString()
				: new Date().toISOString(),
			dueDate: new Date(taskData.dueDate).toISOString(),
			tags: taskData.tags || ["feature"],
			createdBy: req.body.createdBy || "usr-1",
		});

		db.activities.create({
			userId: req.body.createdBy || "usr-1",
			projectId: newTask.projectId,
			taskId: newTask.id,
			type: "task_created",
			message: `Created task "${newTask.title}" via multistep review`,
			isRead: false,
		});

		return res.status(201).json({
			success: true,
			valid: true,
			task: newTask,
			message: "Task created successfully via multistep review",
		});
	}

	return res.status(200).json({
		valid: true,
		step: 3,
		data: result.data,
		message: "Review validation passed",
	});
}
