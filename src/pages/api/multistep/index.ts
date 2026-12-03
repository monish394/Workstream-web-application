import type { NextApiRequest, NextApiResponse } from "next";
import { methodGuard } from "@/lib/methodGuard";
import { db } from "@/mock-server/store";
import {
	reviewSchema,
	step1Schema,
	step2Schema,
} from "@/validations/multistep";

interface TaskDraft {
	isOpen: boolean;
	step: number;
	values: Record<string, unknown>;
	updatedAt: number;
}

let taskDraft: TaskDraft | null = null;

export default function handler(req: NextApiRequest, res: NextApiResponse) {
	if (!methodGuard(req, res, ["GET", "POST", "DELETE"])) return;

	// GET: Retrieve in-progress draft for steps 1, 2, or 3
	if (req.method === "GET") {
		return res.status(200).json({
			success: true,
			draft: taskDraft,
		});
	}

	// POST: Handles Step 1, Step 2, and Step 3 (Review & Completion) in a single API route
	if (req.method === "POST") {
		const { step, values, data, action, isOpen } = req.body;
		const payload = data || values;

		// 1. Step 1: Validate Basic Info & sync draft
		if (step === 1 || action === "step1") {
			const result = step1Schema.safeParse(payload);
			if (!result.success) {
				return res.status(400).json({
					valid: false,
					step: 1,
					errors: result.error.flatten().fieldErrors,
				});
			}

			taskDraft = {
				isOpen: isOpen !== undefined ? Boolean(isOpen) : true,
				step: 1,
				values: { ...(taskDraft?.values || {}), ...result.data },
				updatedAt: Date.now(),
			};

			return res.status(200).json({
				valid: true,
				step: 1,
				draft: taskDraft,
				data: result.data,
			});
		}

		// 2. Step 2: Validate Details & Collaborators & sync draft
		if (step === 2 || action === "step2") {
			const result = step2Schema.safeParse(payload);
			if (!result.success) {
				return res.status(400).json({
					valid: false,
					step: 2,
					errors: result.error.flatten().fieldErrors,
				});
			}

			taskDraft = {
				isOpen: isOpen !== undefined ? Boolean(isOpen) : true,
				step: 2,
				values: { ...(taskDraft?.values || {}), ...result.data },
				updatedAt: Date.now(),
			};

			return res.status(200).json({
				valid: true,
				step: 2,
				draft: taskDraft,
				data: result.data,
			});
		}

		// 3. Step 3: Full Review validation & finalize Task creation
		if (step === 3 || action === "submit" || action === "step3") {
			const result = reviewSchema.safeParse(payload);
			if (!result.success) {
				return res.status(400).json({
					valid: false,
					step: 3,
					errors: result.error.flatten().fieldErrors,
				});
			}

			// If action is finalize/submit, persist task into db and clear draft
			if (action === "submit" || req.body.createTask) {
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
					tags: taskData.tags || [],
					createdBy: req.body.createdBy || "usr-1",
				});

				db.activities.create({
					userId: req.body.createdBy || "usr-1",
					projectId: newTask.projectId,
					taskId: newTask.id,
					type: "task_created",
					message: `Created task "${newTask.title}" via multistep wizard`,
					isRead: false,
				});

				// Clear the completed draft
				taskDraft = null;

				return res.status(201).json({
					valid: true,
					step: 3,
					completed: true,
					task: newTask,
				});
			}

			// Otherwise, save draft state at Step 3
			taskDraft = {
				isOpen: isOpen !== undefined ? Boolean(isOpen) : true,
				step: 3,
				values: { ...(taskDraft?.values || {}), ...result.data },
				updatedAt: Date.now(),
			};

			return res.status(200).json({
				valid: true,
				step: 3,
				draft: taskDraft,
				data: result.data,
			});
		}

		// Fallback: Generic draft update
		taskDraft = {
			isOpen: isOpen !== undefined ? Boolean(isOpen) : true,
			step: typeof step === "number" ? step : 1,
			values: payload || {},
			updatedAt: Date.now(),
		};

		return res.status(200).json({
			success: true,
			draft: taskDraft,
		});
	}

	// DELETE: Clear the in-progress draft
	if (req.method === "DELETE") {
		taskDraft = null;
		return res.status(200).json({
			success: true,
			message: "Multistep draft cleared",
		});
	}

	res.setHeader("Allow", ["GET", "POST", "DELETE"]);
	return res.status(405).json({ error: `Method ${req.method} Not Allowed` });
}
