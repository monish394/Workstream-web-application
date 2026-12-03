import type { NextApiRequest, NextApiResponse } from "next";
import { db } from "@/mock-server/store";

export default function handler(req: NextApiRequest, res: NextApiResponse) {
	if (req.method !== "GET") {
		res.setHeader("Allow", ["GET"]);
		return res.status(405).json({ detail: `Method ${req.method} Not Allowed` });
	}

	const projectId = req.query.project_id || req.query.projectId;
	const allProjects = db.projects.findAll();
	const allTasks = db.tasks.findAll();
	const allStatuses = db.statuses.findAll();

	const filteredTasks = projectId
		? allTasks.filter((t) => String(t.projectId) === String(projectId))
		: allTasks;

	const now = new Date();
	const completedTasks = filteredTasks.filter(
		(t) => t.status === "completed",
	).length;
	const inProgressTasks = filteredTasks.filter(
		(t) => t.status === "in-progress",
	).length;
	const todoTasks = filteredTasks.filter((t) => t.status === "todo").length;
	const overdueTasks = filteredTasks.filter((t) => {
		if (t.status === "completed") return false;
		return new Date(t.dueDate) < now;
	}).length;

	const low = filteredTasks.filter((t) => t.priority === "low").length;
	const medium = filteredTasks.filter((t) => t.priority === "medium").length;
	const high = filteredTasks.filter((t) => t.priority === "high").length;

	const statusDistribution = allStatuses.map((s) => ({
		slug: s.id,
		label: s.label,
		count: filteredTasks.filter((t) => t.status === s.id).length,
		color: s.color || "#6366f1",
	}));

	return res.status(200).json({
		total_projects: allProjects.length,
		total_tasks: filteredTasks.length,
		completed_tasks: completedTasks,
		in_progress_tasks: inProgressTasks,
		todo_tasks: todoTasks,
		overdue_tasks: overdueTasks,
		priority_breakdown: { low, medium, high },
		status_distribution: statusDistribution,
	});
}
