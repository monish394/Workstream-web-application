import { useQuery } from "@tanstack/react-query";
import api from "@/lib/axios";

export interface StatusDistributionItem {
	slug: string;
	label: string;
	count: number;
	color: string;
}

export interface PriorityBreakdown {
	low: number;
	medium: number;
	high: number;
}

export interface DashboardAnalytics {
	totalProjects: number;
	totalTasks: number;
	completedTasks: number;
	inProgressTasks: number;
	todoTasks: number;
	overdueTasks: number;
	priorityBreakdown: PriorityBreakdown;
	statusDistribution: StatusDistributionItem[];
}

export const ANALYTICS_KEYS = {
	all: ["analytics", "dashboard"] as const,
	dashboard: (projectId?: string) =>
		[...ANALYTICS_KEYS.all, projectId || "all"] as const,
};

export function useDashboardAnalytics(projectId?: string) {
	return useQuery<DashboardAnalytics>({
		queryKey: ANALYTICS_KEYS.dashboard(projectId),
		queryFn: async () => {
			const res = await api.get("/analytics/dashboard", {
				params: projectId ? { project_id: projectId } : undefined,
			});
			const data = res.data || {};

			return {
				totalProjects: Number(data.total_projects ?? data.totalProjects ?? 0),
				totalTasks: Number(data.total_tasks ?? data.totalTasks ?? 0),
				completedTasks: Number(
					data.completed_tasks ?? data.completedTasks ?? 0,
				),
				inProgressTasks: Number(
					data.in_progress_tasks ?? data.inProgressTasks ?? 0,
				),
				todoTasks: Number(data.todo_tasks ?? data.todoTasks ?? 0),
				overdueTasks: Number(data.overdue_tasks ?? data.overdueTasks ?? 0),
				priorityBreakdown: {
					low: Number(
						data.priority_breakdown?.low ?? data.priorityBreakdown?.low ?? 0,
					),
					medium: Number(
						data.priority_breakdown?.medium ??
							data.priorityBreakdown?.medium ??
							0,
					),
					high: Number(
						data.priority_breakdown?.high ?? data.priorityBreakdown?.high ?? 0,
					),
				},
				statusDistribution: Array.isArray(
					data.status_distribution || data.statusDistribution,
				)
					? (data.status_distribution || data.statusDistribution).map(
							(item: any) => ({
								slug: item.slug || "",
								label: item.label || item.slug || "",
								count: Number(item.count || 0),
								color: item.color || "#6366f1",
							}),
						)
					: [],
			};
		},
		staleTime: 60 * 1000,
	});
}
