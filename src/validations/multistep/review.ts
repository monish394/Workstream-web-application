import { z } from "zod";
import { step1Schema } from "./step1";
import { step2BaseSchema } from "./step2";

export const reviewSchema = step1Schema
	.merge(step2BaseSchema)
	.extend({
		tags: z.array(z.string()),
	})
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

export type ReviewFormData = z.infer<typeof reviewSchema>;
export type TaskFormValues = ReviewFormData;
