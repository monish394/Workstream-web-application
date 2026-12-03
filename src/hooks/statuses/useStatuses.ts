import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import api from "@/lib/axios";
import type { TaskStatusConfig } from "@/types/status";

export const STATUS_KEYS = {
	all: ["statuses"] as const,
	project: (projectId?: string) => ["statuses", projectId] as const,
};

function sortStatusesWithCompletedLast(
	list: TaskStatusConfig[],
): TaskStatusConfig[] {
	const sorted = [...list].sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
	const nonCompleted = sorted.filter((s) => s.id !== "completed");
	const completed = sorted.filter((s) => s.id === "completed");
	return [...nonCompleted, ...completed];
}

/**
 * Validates that a task status transition moves strictly one step at a time
 * (either one step forward or one step backward) along the ordered workflow
 * statuses (e.g. todo <-> in-progress <-> completed).
 * Shows a toast warning and returns false if the user attempts to skip steps.
 */
export function validateOneStepForwardTransition(
	currentStatus: string,
	nextStatus: string,
	statuses: TaskStatusConfig[],
	toastWarning: (message: string, title?: string) => unknown,
): boolean {
	if (!nextStatus || currentStatus === nextStatus) {
		return false;
	}
	const ordered: TaskStatusConfig[] =
		statuses.length > 0
			? sortStatusesWithCompletedLast(statuses)
			: [
					{
						id: "todo",
						label: "To Do",
						color: "#6366f1",
						isDefault: true,
						order: 1,
					},
					{
						id: "in-progress",
						label: "In Progress",
						color: "#3b82f6",
						isDefault: true,
						order: 2,
					},
					{
						id: "completed",
						label: "Completed",
						color: "#10b981",
						isDefault: true,
						order: 3,
					},
				];

	const normalize = (s: string) => (s === "in_progress" ? "in-progress" : s);
	const curIdx = ordered.findIndex(
		(s) => normalize(s.id) === normalize(currentStatus),
	);
	const nextIdx = ordered.findIndex(
		(s) => normalize(s.id) === normalize(nextStatus),
	);

	if (curIdx !== -1 && nextIdx !== -1 && Math.abs(nextIdx - curIdx) !== 1) {
		const isForward = nextIdx > curIdx;
		const nextExpected = ordered[isForward ? curIdx + 1 : curIdx - 1];
		const curLabel = ordered[curIdx]?.label || currentStatus;
		const nextLabel = ordered[nextIdx]?.label || nextStatus;
		const msg = nextExpected
			? `Cannot skip from "${curLabel}" to "${nextLabel}". Move to "${nextExpected.label}" first.`
			: "Tasks can only move one step at a time.";
		toastWarning(msg, "Invalid Status Transition");
		return false;
	}
	return true;
}

export function normalizeStatus(s: any): TaskStatusConfig {
	if (!s) return s;
	const slug = s.slug || s.id || "";
	return {
		id: slug,
		label: s.label || s.name || slug,
		color: s.color || "#6366f1",
		isDefault: Boolean(s.is_default || s.isDefault),
		order: Number(s.order_num ?? s.order ?? 0),
		projectId: s.project_id ?? s.projectId ?? null,
	};
}

/**
 * Returns the ordered workflow statuses belonging to a specific project.
 * Falls back to global default statuses when no project-specific rows exist.
 */
export function getStatusesForProject(
	statuses: TaskStatusConfig[],
	projectId?: string | null,
): TaskStatusConfig[] {
	const defaults = statuses.filter((s) => !s.projectId);
	if (!projectId) {
		return defaults;
	}
	const projectMatches = statuses.filter((s) => s.projectId === projectId);
	if (projectMatches.length === 0) {
		return defaults.length > 0 ? defaults : statuses;
	}
	const seenIds = new Set(projectMatches.map((s) => s.id));
	const merged = [
		...defaults.filter((d) => !seenIds.has(d.id)),
		...projectMatches,
	];
	return sortStatusesWithCompletedLast(merged);
}

export function useStatuses(projectId?: string) {
	const query = useQuery<TaskStatusConfig[]>({
		queryKey: projectId ? STATUS_KEYS.project(projectId) : STATUS_KEYS.all,
		queryFn: async () => {
			const res = await api.get<any[]>("/statuses", {
				params: projectId ? { projectId } : { includeAll: true },
			});
			const rawList = Array.isArray(res.data) ? res.data : [];
			const filtered = rawList.map(normalizeStatus).filter((status) => {
				const normalizedSlug = status.id
					.toLowerCase()
					.replace(/-[0-9a-f]{8}$/i, "");
				return (
					normalizedSlug !== "in-review" &&
					status.label.trim().toLowerCase() !== "in review"
				);
			});
			// Keep "completed" as the final terminal column so custom intermediate stages (e.g. QA Testing) come before it
			const nonCompleted = filtered.filter((s) => s.id !== "completed");
			const completed = filtered.filter((s) => s.id === "completed");
			return [...nonCompleted, ...completed];
		},
	});

	return {
		...query,
		statuses: Array.isArray(query.data) ? query.data : [],
	};
}

export function useCreateStatus(projectId?: string) {
	const queryClient = useQueryClient();
	return useMutation({
		mutationFn: async (data: {
			slug?: string;
			label: string;
			color?: string;
		}) => {
			if (!projectId) {
				throw new Error("A project is required to create a status.");
			}
			const cleanSlug =
				data.slug ||
				data.label
					.toLowerCase()
					.trim()
					.replace(/[^a-z0-9]+/g, "-")
					.replace(/^-+|-+$/g, "");
			const res = await api.post<any>("/statuses", {
				...data,
				slug: cleanSlug,
				project_id: projectId || undefined,
			});
			return normalizeStatus(res.data);
		},
		onSuccess: (newStatus) => {
			const projectKey = projectId
				? STATUS_KEYS.project(projectId)
				: STATUS_KEYS.all;
			queryClient.setQueryData<TaskStatusConfig[]>(projectKey, (old = []) => [
				...old,
				newStatus,
			]);
			queryClient.invalidateQueries({ queryKey: projectKey });
			queryClient.invalidateQueries({ queryKey: STATUS_KEYS.all });
		},
	});
}

export function useDeleteStatus(projectId?: string) {
	const queryClient = useQueryClient();
	return useMutation({
		mutationFn: async (id: string) => {
			const res = await api.delete(`/statuses/${encodeURIComponent(id)}`, {
				params: projectId ? { projectId } : undefined,
			});
			return res.data;
		},
		onSuccess: (_, id) => {
			const projectKey = projectId
				? STATUS_KEYS.project(projectId)
				: STATUS_KEYS.all;
			queryClient.setQueryData<TaskStatusConfig[]>(projectKey, (old = []) =>
				old.filter((s) => s.id !== id),
			);
			queryClient.invalidateQueries({ queryKey: projectKey });
			queryClient.invalidateQueries({ queryKey: STATUS_KEYS.all });
			if (projectId) {
				queryClient.invalidateQueries({
					queryKey: ["tasks", "project", projectId],
				});
			}
			queryClient.invalidateQueries({ queryKey: ["tasks"] });
			queryClient.invalidateQueries({ queryKey: ["activities"] });
		},
	});
}

export function useReorderStatuses(projectId?: string) {
	const queryClient = useQueryClient();
	return useMutation({
		mutationFn: async (statusSlugs: string[]) => {
			if (!projectId)
				throw new Error("A project is required to reorder statuses.");
			const res = await api.patch<any[]>("/statuses/reorder", {
				project_id: projectId,
				status_slugs: statusSlugs,
			});
			return res.data.map(normalizeStatus);
		},
		onMutate: async (statusSlugs) => {
			if (!projectId) return;
			const queryKey = STATUS_KEYS.project(projectId);
			await queryClient.cancelQueries({ queryKey });
			const previousStatuses =
				queryClient.getQueryData<TaskStatusConfig[]>(queryKey);
			if (previousStatuses) {
				const orderById = new Map(
					statusSlugs.map((statusId, index) => [statusId, index]),
				);
				queryClient.setQueryData<TaskStatusConfig[]>(
					queryKey,
					[...previousStatuses].sort(
						(a, b) =>
							(orderById.get(a.id) ?? Number.MAX_SAFE_INTEGER) -
							(orderById.get(b.id) ?? Number.MAX_SAFE_INTEGER),
					),
				);
			}
			return { previousStatuses };
		},
		onError: (_error, _statusSlugs, context) => {
			if (projectId && context?.previousStatuses) {
				queryClient.setQueryData(
					STATUS_KEYS.project(projectId),
					context.previousStatuses,
				);
			}
		},
		onSuccess: () => {
			const projectKey = projectId
				? STATUS_KEYS.project(projectId)
				: STATUS_KEYS.all;
			queryClient.invalidateQueries({ queryKey: projectKey });
			queryClient.invalidateQueries({ queryKey: STATUS_KEYS.all });
		},
	});
}
