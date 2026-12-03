import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ANALYTICS_KEYS } from "@/hooks/analytics";
import api from "@/lib/axios";
import type { Task } from "@/types/task";

export const TASK_KEYS = {
	all: ["tasks"] as const,
	detail: (id?: string) => ["tasks", id] as const,
	project: (projectId?: string) => ["tasks", "project", projectId] as const,
};

export function normalizeTask(t: any): Task {
	if (!t) return t;
	const rawStatus = t.status || t.status_slug || "todo";
	const status = typeof rawStatus === "string"
		? rawStatus.replace(/-[0-9a-f]{8}$/i, "")
		: rawStatus;
	return {
		id: String(t.id),
		projectId: String(t.projectId || t.project_id || ""),
		title: t.title || "",
		description: t.description || "",
		status,
		priority: t.priority || "medium",
		assigneeId: String(t.assigneeId || t.assignee_id || ""),
		assigneeName: t.assigneeName || t.assignee_name || "",
		startDate: t.startDate || t.start_date,
		dueDate: t.dueDate || t.due_date || "",
		tags: Array.isArray(t.tags) ? t.tags : [],
		createdBy: String(t.createdBy || t.created_by || ""),
		createdAt: t.createdAt || t.created_at || new Date().toISOString(),
		updatedAt: t.updatedAt || t.updated_at || new Date().toISOString(),
		isDeleted: Boolean(t.isDeleted ?? t.is_deleted),
		comments: Array.isArray(t.comments) ? t.comments : [],
	};
}

// Hook to fetch all tasks
export function useTasks(includeDeleted = false) {
	const query = useQuery<Task[]>({
		queryKey: [...TASK_KEYS.all, { includeDeleted }],
		queryFn: async () => {
			const res = await api.get<any[]>("/tasks", {
				params: includeDeleted ? { includeDeleted: true } : undefined,
			});
			const rawList = Array.isArray(res.data) ? res.data : [];
			return rawList.map(normalizeTask);
		},
	});

	return {
		...query,
		tasks: Array.isArray(query.data) ? query.data : [],
	};
}

// Hook to fetch a single task by id
export function useTask(id?: string) {
	return useQuery<Task | null>({
		queryKey: TASK_KEYS.detail(id),
		queryFn: async () => {
			if (!id) return null;
			const res = await api.get<any>(`/tasks/${id}`);
			return res.data ? normalizeTask(res.data) : null;
		},
		enabled: Boolean(id),
	});
}

// Hook to create a new task
export function useCreateTask() {
	const queryClient = useQueryClient();

	return useMutation({
		mutationFn: async (newTask: {
			projectId: string;
			title: string;
			description?: string;
			status?: Task["status"];
			priority?: Task["priority"];
			assigneeId?: string;
			startDate?: string;
			dueDate?: string;
			tags?: string[];
			createdBy?: string;
		}) => {
			const res = await api.post<Task>("/tasks", newTask);
			return res.data;
		},
		onSuccess: () => {
			queryClient.invalidateQueries({ queryKey: TASK_KEYS.all });
			queryClient.invalidateQueries({ queryKey: ANALYTICS_KEYS.all });
			queryClient.invalidateQueries({ queryKey: ["activities"] });
		},
	});
}

// Hook to update a task (e.g. status, details, priority, assignee)
export function useUpdateTask() {
	const queryClient = useQueryClient();

	return useMutation({
		mutationFn: async ({ id, ...data }: Partial<Task> & { id: string }) => {
			const res = await api.patch<Task>(`/tasks/${id}`, data);
			return res.data;
		},
		onSuccess: (_data, variables) => {
			queryClient.invalidateQueries({ queryKey: TASK_KEYS.all });
			queryClient.invalidateQueries({
				queryKey: TASK_KEYS.detail(variables.id),
			});
			queryClient.invalidateQueries({ queryKey: ANALYTICS_KEYS.all });
			queryClient.invalidateQueries({ queryKey: ["activities"] });
		},
	});
}

// Hook specifically for updating task status with optimistic UI updates
export function useUpdateTaskStatus() {
	const queryClient = useQueryClient();

	return useMutation({
		mutationFn: async ({
			id,
			taskId,
			status,
			userId,
		}: {
			id?: string;
			taskId?: string;
			status: Task["status"];
			userId?: string;
		}) => {
			const targetId = taskId || id;
			if (!targetId) throw new Error("Task ID is required");
			const res = await api.patch<Task>(`/tasks/${targetId}`, {
				status,
				userId,
			});
			return res.data;
		},
		onMutate: async ({ id, taskId, status }) => {
			const targetId = taskId || id;
			if (!targetId) return;

			// Cancel any outgoing refetches so they don't overwrite our optimistic update
			await queryClient.cancelQueries({ queryKey: TASK_KEYS.all });

			// Snapshot the previous tasks state
			const previousTasks = queryClient.getQueryData<Task[]>(TASK_KEYS.all);

			// Optimistically update to the new value instantly
			queryClient.setQueryData<Task[]>(TASK_KEYS.all, (old) => {
				if (!old) return [];
				return old.map((task) =>
					task.id === targetId ? { ...task, status } : task,
				);
			});

			return { previousTasks, targetId };
		},
		onError: (_err, _variables, context) => {
			// Roll back to previous snapshot on error
			if (context?.previousTasks) {
				queryClient.setQueryData(TASK_KEYS.all, context.previousTasks);
			}
		},
		onSuccess: (updatedTask) => {
			if (updatedTask?.id) {
				queryClient.setQueryData<Task[]>(TASK_KEYS.all, (old) => {
					if (!old) return [updatedTask];
					return old.map((task) =>
						task.id === updatedTask.id ? updatedTask : task,
					);
				});
			}
		},
		onSettled: (_data, _error, variables) => {
			queryClient.invalidateQueries({ queryKey: TASK_KEYS.all });
			const targetId = variables?.taskId || variables?.id;
			if (targetId) {
				queryClient.invalidateQueries({ queryKey: TASK_KEYS.detail(targetId) });
			}
			queryClient.invalidateQueries({ queryKey: ANALYTICS_KEYS.all });
			queryClient.invalidateQueries({ queryKey: ["activities"] });
		},
	});
}

// Hook to delete a task (soft-deletes into backlog unless permanent is set)
export function useDeleteTask() {
	const queryClient = useQueryClient();

	return useMutation({
		mutationFn: async (
			payload: string | { taskId: string; permanent?: boolean },
		) => {
			const taskId = typeof payload === "string" ? payload : payload.taskId;
			const isPermanent =
				typeof payload === "object" ? Boolean(payload.permanent) : false;
			const res = await api.delete(`/tasks/${taskId}`, {
				params: isPermanent ? { permanent: "true" } : undefined,
			});
			return res.data;
		},
		onSuccess: () => {
			queryClient.invalidateQueries({ queryKey: TASK_KEYS.all });
			queryClient.invalidateQueries({ queryKey: ANALYTICS_KEYS.all });
			queryClient.invalidateQueries({ queryKey: ["activities"] });
		},
	});
}

// Hook to add a comment to a task
export function useAddComment() {
	const queryClient = useQueryClient();

	return useMutation({
		mutationFn: async ({
			taskId,
			text,
			author,
			role,
			userId,
		}: {
			taskId: string;
			text: string;
			author?: string;
			role?: "admin" | "member";
			userId?: string;
		}) => {
			const res = await api.post(`/tasks/${taskId}/comments`, {
				content: text,
				text,
				author,
				role,
				userId,
			});
			return res.data;
		},
		onSuccess: (data: any, variables) => {
			if (data && data.id && data.projectId) {
				queryClient.setQueryData<Task>(TASK_KEYS.detail(data.id), data);
				queryClient.setQueryData<Task[]>(TASK_KEYS.all, (old) => {
					if (!old) return [data];
					return old.map((t) => (t.id === data.id ? data : t));
				});
			}
			queryClient.invalidateQueries({
				queryKey: TASK_KEYS.detail(variables.taskId),
			});
			queryClient.invalidateQueries({ queryKey: TASK_KEYS.all });
			queryClient.invalidateQueries({ queryKey: ["activities"] });
		},
	});
}

export function useDeleteComment() {
	const queryClient = useQueryClient();
	return useMutation({
		mutationFn: async ({
			taskId,
			commentId,
		}: {
			taskId: string;
			commentId: string;
		}) => {
			const res = await api.delete(`/tasks/${taskId}/comments/${commentId}`, {
				params: { taskId, commentId },
				data: { taskId, commentId },
			});
			return res.data;
		},
		onSuccess: (data: any, variables) => {
			if (data && data.id && data.projectId) {
				queryClient.setQueryData<Task>(TASK_KEYS.detail(data.id), data);
				queryClient.setQueryData<Task[]>(TASK_KEYS.all, (old) => {
					if (!old) return [data];
					return old.map((t) => (t.id === data.id ? data : t));
				});
			}
			queryClient.invalidateQueries({
				queryKey: TASK_KEYS.detail(variables.taskId),
			});
			queryClient.invalidateQueries({ queryKey: TASK_KEYS.all });
			queryClient.invalidateQueries({ queryKey: ["activities"] });
		},
	});
}
