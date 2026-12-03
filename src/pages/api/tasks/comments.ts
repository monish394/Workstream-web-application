import type { NextApiRequest, NextApiResponse } from "next";
import { getServerSession } from "next-auth/next";
import { methodGuard } from "@/lib/methodGuard";
import { db } from "@/mock-server/store";
import { authOptions } from "@/pages/api/auth/[...nextauth]";

export default async function handler(
	req: NextApiRequest,
	res: NextApiResponse,
) {
	if (!methodGuard(req, res, ["POST", "DELETE"])) return;

	const session = await getServerSession(req, res, authOptions);
	if (!session?.user) {
		return res.status(401).json({ error: "Unauthorized: Please log in" });
	}

	if (req.method === "DELETE") {
		const { taskId, commentId } = req.query as {
			taskId?: string;
			commentId?: string;
		};
		const body = req.body || {};
		const effectiveTaskId = taskId || body.taskId;
		const effectiveCommentId = commentId || body.commentId;

		if (!effectiveTaskId || !effectiveCommentId) {
			return res
				.status(400)
				.json({ error: "taskId and commentId are required" });
		}

		const task = db.tasks.findById(effectiveTaskId);
		if (!task) {
			return res.status(404).json({ error: "Task not found" });
		}

		const isAdmin = session.user.role === "admin";
		const comments = (task.comments || []) as Array<{
			id?: string;
			author?: string;
		}>;
		const targetComment = comments.find(
			(c, i) => (c.id || `c-${i}`) === effectiveCommentId,
		);

		const commentUserId =
			(targetComment as any)?.userId || (targetComment as any)?.user_id;
		const isAuthor = Boolean(
			(commentUserId && session.user.id && commentUserId === session.user.id) ||
				(targetComment?.author &&
					session.user.name &&
					(targetComment.author.toLowerCase() ===
						session.user.name.toLowerCase() ||
						targetComment.author
							.toLowerCase()
							.startsWith(session.user.name.toLowerCase()) ||
						session.user.name
							.toLowerCase()
							.startsWith(targetComment.author.toLowerCase()))),
		);

		if (!isAdmin && !isAuthor) {
			return res.status(403).json({
				error:
					"Forbidden: Only administrators or the comment author can delete this comment.",
			});
		}

		const updatedTask = db.tasks.deleteComment(
			effectiveTaskId,
			effectiveCommentId,
		);
		if (!updatedTask) {
			return res.status(500).json({ error: "Failed to delete comment" });
		}

		return res.status(200).json(updatedTask);
	}

	const { taskId, text, content, userId } = req.body || {};
	const commentText = (text || content || "").trim();
	if (!taskId || !commentText) {
		return res
			.status(400)
			.json({ error: "taskId and non-empty comment text are required" });
	}

	const authorId = session.user.id || userId || "usr-1";
	const task = db.tasks.findById(taskId);
	if (!task) {
		return res.status(404).json({ error: "Task not found" });
	}

	const role: "admin" | "member" =
		(session.user.role as "admin" | "member") || "member";
	const authorName =
		session.user.name || (role === "admin" ? "Admin" : "Team Member");

	const updatedTask = db.tasks.addComment(taskId, {
		author: authorName,
		role,
		text: commentText,
	});

	if (!updatedTask) {
		return res.status(500).json({ error: "Failed to add comment" });
	}

	const targetUserId =
		task.assigneeId && task.assigneeId !== session.user.id
			? task.assigneeId
			: undefined;

	db.activities.create({
		userId: authorId,
		targetUserId,
		projectId: task.projectId,
		taskId: task.id,
		type: "comment_added",
		message: `${authorName} commented on "${task.title}"`,
		isRead: false,
	});

	return res.status(201).json(updatedTask);
}
