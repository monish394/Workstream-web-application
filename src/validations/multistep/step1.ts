import { z } from "zod";

export const step1Schema = z.object({
	projectId: z.string().min(1, "Project is required"),
	title: z
		.string()
		.min(3, "Task title must be at least 3 characters")
		.max(100, "Task title must be under 100 characters"),
	description: z.string().optional(),
});

export type Step1FormData = z.infer<typeof step1Schema>;
