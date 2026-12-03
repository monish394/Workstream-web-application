import type http from "node:http";
import {
	reviewSchema,
	step1Schema,
	step2Schema,
} from "@/validations/multistep";
import { parseBody, sendJson } from "../server";
import { db } from "../store";

interface TaskDraft {
	isOpen: boolean;
	step: number;
	values: Record<string, unknown>;
	updatedAt: number;
}

let taskDraft: TaskDraft | null = null;

export async function handleMultistepRoutes(
	req: http.IncomingMessage,
	res: http.ServerResponse,
	pathname: string,
	method: string,
): Promise<boolean> {
	const cleanPath = pathname.startsWith("/api/") ? pathname.slice(4) : pathname;

	// -------------------------------------------------------------------------
	// /multistep
	// -------------------------------------------------------------------------
	if (cleanPath === "/multistep") {
		if (method === "GET") {
			sendJson(res, 200, { success: true, draft: taskDraft });
			return true;
		}

		if (method === "DELETE") {
			taskDraft = null;
			sendJson(res, 200, { success: true, message: "Draft cleared" });
			return true;
		}

		if (method === "POST") {
			const body = await parseBody<{
				step?: number;
				values?: Record<string, unknown>;
				data?: Record<string, unknown>;
				action?: string;
				isOpen?: boolean;
				createTask?: boolean;
			}>(req);

			const { step, values, data, action, isOpen } = body;
			const payload = data || values || {};

			// Step 1
			if (step === 1 || action === "step1") {
				const result = step1Schema.safeParse(payload);
				if (!result.success) {
					sendJson(res, 400, {
						valid: false,
						step: 1,
						errors: result.error.flatten().fieldErrors,
					});
					return true;
				}

				taskDraft = {
					isOpen: isOpen !== undefined ? Boolean(isOpen) : true,
					step: 1,
					values: { ...(taskDraft?.values || {}), ...result.data },
					updatedAt: Date.now(),
				};

				sendJson(res, 200, {
					valid: true,
					step: 1,
					draft: taskDraft,
					data: result.data,
				});
				return true;
			}

			// Step 2
			if (step === 2 || action === "step2") {
				const result = step2Schema.safeParse(payload);
				if (!result.success) {
					sendJson(res, 400, {
						valid: false,
						step: 2,
						errors: result.error.flatten().fieldErrors,
					});
					return true;
				}

				taskDraft = {
					isOpen: isOpen !== undefined ? Boolean(isOpen) : true,
					step: 2,
					values: { ...(taskDraft?.values || {}), ...result.data },
					updatedAt: Date.now(),
				};

				sendJson(res, 200, {
					valid: true,
					step: 2,
					draft: taskDraft,
					data: result.data,
				});
				return true;
			}

			// Step 3 / Submit
			if (step === 3 || action === "submit" || action === "step3") {
				const result = reviewSchema.safeParse(payload);
				if (!result.success) {
					sendJson(res, 400, {
						valid: false,
						step: 3,
						errors: result.error.flatten().fieldErrors,
					});
					return true;
				}

				if (action === "submit" || body.createTask) {
					const taskData = result.data as Record<string, any>;
					const newTask = db.tasks.create({
						projectId: taskData.projectId,
						title: taskData.title,
						description: taskData.description || "",
						status: taskData.status || "todo",
						priority: taskData.priority || "medium",
						assigneeId: taskData.assigneeId,
						startDate: taskData.startDate || new Date().toISOString(),
						dueDate: taskData.dueDate,
						tags: taskData.tags || [],
						createdBy: taskData.createdBy || "usr-1",
					});

					db.activities.create({
						userId: taskData.createdBy || "usr-1",
						projectId: taskData.projectId,
						taskId: newTask.id,
						type: "task_created",
						message: `Created task "${newTask.title}" via multi-step wizard`,
						isRead: false,
					});

					taskDraft = null;

					sendJson(res, 201, {
						valid: true,
						success: true,
						task: newTask,
					});
					return true;
				}

				sendJson(res, 200, {
					valid: true,
					step: 3,
					data: result.data,
				});
				return true;
			}

			// Default save draft
			taskDraft = {
				isOpen: isOpen !== undefined ? Boolean(isOpen) : true,
				step: step || 1,
				values: payload,
				updatedAt: Date.now(),
			};
			sendJson(res, 200, { success: true, draft: taskDraft });
			return true;
		}
	}

	// -------------------------------------------------------------------------
	// /multistep/step1
	// -------------------------------------------------------------------------
	if (cleanPath === "/multistep/step1" && method === "POST") {
		const body = await parseBody<Record<string, unknown>>(req);
		const result = step1Schema.safeParse(body);
		if (!result.success) {
			sendJson(res, 400, {
				valid: false,
				errors: result.error.flatten().fieldErrors,
			});
			return true;
		}
		sendJson(res, 200, { valid: true, data: result.data });
		return true;
	}

	// -------------------------------------------------------------------------
	// /multistep/step2
	// -------------------------------------------------------------------------
	if (cleanPath === "/multistep/step2" && method === "POST") {
		const body = await parseBody<Record<string, unknown>>(req);
		const result = step2Schema.safeParse(body);
		if (!result.success) {
			sendJson(res, 400, {
				valid: false,
				errors: result.error.flatten().fieldErrors,
			});
			return true;
		}
		sendJson(res, 200, { valid: true, data: result.data });
		return true;
	}

	return false;
}
