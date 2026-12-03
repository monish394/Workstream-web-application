import { z } from "zod";

export const step2BaseSchema = z.object({
	priority: z.enum(["low", "medium", "high"]),
	assigneeId: z.string().min(1, "Assignee is required"),
	startDate: z.string().min(1, "Please specify a start date"),
	dueDate: z.string().min(1, "Please specify a target due date"),
});

export const step2Schema = step2BaseSchema
	.refine(
		(data) => {
			if (!data.startDate) return true;
			const today = new Date().toISOString().split("T")[0];
			return data.startDate >= today;
		},
		{
			message: "Start date cannot be in the past",
			path: ["startDate"],
		},
	)
	.refine(
		(data) => {
			if (!data.dueDate) return true;
			const today = new Date().toISOString().split("T")[0];
			return data.dueDate >= today;
		},
		{
			message: "Due date cannot be in the past",
			path: ["dueDate"],
		},
	)
	.refine(
		(data) => {
			if (!data.startDate || !data.dueDate) return true;
			return new Date(data.dueDate) >= new Date(data.startDate);
		},
		{
			message: "Due date cannot precede start date",
			path: ["dueDate"],
		},
	);

export type Step2FormData = z.infer<typeof step2BaseSchema>;
