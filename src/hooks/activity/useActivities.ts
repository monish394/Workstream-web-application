import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import api from "@/lib/axios";
import type { Activity } from "@/types/activity";

export const ACTIVITY_KEYS = {
	all: ["activities"] as const,
};

export function normalizeActivity(a: any): Activity {
	if (!a) return a;
	let rawType = a.type;
	if (rawType === "task_status_changed") rawType = "status_changed";
	if (rawType === "task_comment") rawType = "comment_added";

	return {
		id: String(a.id),
		type: rawType,
		message: a.message || "",
		userId: String(a.userId || a.user_id || ""),
		targetUserId:
			a.targetUserId ||
			a.target_user_id ||
			(a.user_id ? String(a.user_id) : undefined),
		projectId: a.projectId || a.project_id,
		taskId: a.taskId || a.task_id,
		createdAt: a.createdAt || a.created_at || new Date().toISOString(),
		isRead: Boolean(a.isRead ?? a.is_read ?? false),
		actorName: a.actorName || a.actor_name || "",
	};
}

// Hook to fetch workspace activities
export function useActivities(params?: {
	userId?: string;
	unreadOnly?: boolean;
	projectId?: string;
	allWorkspace?: boolean;
}) {
	const query = useQuery<Activity[]>({
		queryKey: ["activities", params || {}],
		staleTime: 0,
		refetchOnMount: "always",
		refetchOnWindowFocus: true,
		queryFn: async () => {
			const queryParams: Record<string, any> = { ...params };
			if (params?.unreadOnly !== undefined) {
				queryParams.unread_only = params.unreadOnly;
			}
			if (params?.userId) {
				queryParams.user_id = params.userId;
			}
			if (params?.allWorkspace !== undefined) {
				queryParams.all_workspace = params.allWorkspace;
			}
			const res = await api.get<any[]>("/activities", { params: queryParams });
			const rawList = Array.isArray(res.data) ? res.data : [];
			return rawList.map(normalizeActivity);
		},
	});

	return {
		...query,
		activities: Array.isArray(query.data) ? query.data : [],
	};
}

// Hook to log a new activity
export function useCreateActivity() {
	const queryClient = useQueryClient();

	return useMutation({
		mutationFn: async (newActivity: Partial<Activity>) => {
			const res = await api.post<Activity>("/activities", newActivity);
			return res.data;
		},
		onSuccess: () => {
			queryClient.invalidateQueries({ queryKey: ACTIVITY_KEYS.all });
		},
	});
}

// Hook to mark activities as read
export function useMarkActivitiesRead() {
	const queryClient = useQueryClient();

	return useMutation({
		mutationFn: async (
			payload?:
				| string
				| { markAllRead?: boolean; userId?: string; id?: string },
		) => {
			const targetId = typeof payload === "string" ? payload : payload?.id;
			const isAll =
				typeof payload === "object" ? Boolean(payload.markAllRead) : !targetId;

			const params: Record<string, any> = {};
			if (targetId) {
				params.activity_id = targetId;
				params.id = targetId;
			} else if (isAll) {
				params.all = true;
				params.markAllRead = true;
			}

			const body =
				typeof payload === "string"
					? { id: payload }
					: payload || { markAllRead: true };

			// Call canonical backend route /activities/read with query params and body fallback
			const res = await api.patch<any>("/activities/read", body, { params });
			return res.data;
		},
		onSuccess: () => {
			queryClient.invalidateQueries({ queryKey: ACTIVITY_KEYS.all });
		},
	});
}
