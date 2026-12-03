export type TaskStatus = "todo" | "in-progress" | "completed" | (string & {});

export type TaskPriority = "low" | "medium" | "high";

export type TaskComment = {
	id: string;
	userId?: string;
	author: string;
	role: "admin" | "member";
	text: string;
	createdAt: string;
};

export type Task = {
	id: string;
	projectId: string;
	title: string;
	description: string;
	status: TaskStatus;
	priority: TaskPriority;
	assigneeId: string;
	assigneeName?: string;
	startDate?: string;
	dueDate: string;
	tags: string[];
	createdBy: string;
	createdAt: string;
	updatedAt: string;
	isDeleted?: boolean;
	comments?: (TaskComment | string | Record<string, unknown>)[];
};

/**
 * Normalizes any task comment representation (string, legacy object, or TaskComment)
 * into a structured TaskComment so [object Object] is never displayed.
 */
export function normalizeComment(c: unknown, index = 0): TaskComment {
	if (!c) {
		return {
			id: `comment-${index}`,
			author: "User",
			role: "member",
			text: "",
			createdAt: new Date().toISOString(),
		};
	}
	if (typeof c === "string") {
		return {
			id: `comment-${index}`,
			author: "User",
			role: "member",
			text: c,
			createdAt: new Date().toISOString(),
		};
	}
	if (typeof c === "object") {
		const obj = c as Record<string, unknown>;
		const text = String(obj.text || obj.content || obj.message || "");
		const author = String(
			obj.author ||
				obj.author_name ||
				(obj.role === "admin" || obj.author_role === "admin"
					? "Admin"
					: "Team Member"),
		);
		const role: "admin" | "member" =
			obj.role === "admin" ||
			obj.author_role === "admin" ||
			author.toLowerCase().includes("admin")
				? "admin"
				: "member";
		const userId =
			obj.userId || obj.user_id ? String(obj.userId || obj.user_id) : undefined;
		return {
			id: String(obj.id || `comment-${index}`),
			userId,
			author,
			role,
			text: text.trim() ? text : JSON.stringify(c),
			createdAt: String(
				obj.createdAt || obj.created_at || new Date().toISOString(),
			),
		};
	}
	return {
		id: `comment-${index}`,
		author: "Team Member",
		role: "member",
		text: String(c),
		createdAt: new Date().toISOString(),
	};
}
