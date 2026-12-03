import { parseApiError } from "@monish394/api-response-utils";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import api from "@/lib/axios";
import type { Project } from "@/types/project";

export const PROJECT_KEYS = {
	all: ["projects"] as const,
	detail: (id?: string) => ["projects", id] as const,
};

function toRecord(value: unknown): Record<string, unknown> {
	if (typeof value !== "object" || value === null) {
		throw new Error("Invalid project response");
	}
	return value as Record<string, unknown>;
}

function toStringOr(value: unknown, fallback: string): string {
	return typeof value === "string" ? value : fallback;
}

export function normalizeProject(value: unknown): Project {
	const p = toRecord(value);
	const rawMembers: unknown[] = Array.isArray(p.members) ? p.members : [];
	const rawMemberIds: unknown[] = Array.isArray(p.memberIds)
		? p.memberIds
		: Array.isArray(p.member_ids)
			? p.member_ids
			: [];
	const memberIds = rawMemberIds.length
		? rawMemberIds.map(String)
		: rawMembers.map((member) => {
				const record =
					typeof member === "object" && member !== null
						? (member as Record<string, unknown>)
						: null;
				return String(record?.id || member);
			});
	const members = rawMembers.map((member) => {
		const record =
			typeof member === "object" && member !== null
				? (member as Record<string, unknown>)
				: null;
		return {
			id: String(record?.id || member),
			name: toStringOr(record?.name, ""),
			avatar: toStringOr(record?.avatar, "") || undefined,
		};
	});
	const rawStatus = p.status;

	return {
		id: String(p.id || ""),
		name: toStringOr(p.name, ""),
		description: toStringOr(p.description, ""),
		status:
			rawStatus === "completed" || rawStatus === "archived"
				? rawStatus
				: "active",
		createdBy: String(p.createdBy || p.created_by || ""),
		memberIds,
		members,
		startDate: toStringOr(p.startDate || p.start_date, ""),
		dueDate: toStringOr(p.dueDate || p.due_date, ""),
		createdAt:
			toStringOr(p.createdAt || p.created_at, "") || new Date().toISOString(),
		updatedAt:
			toStringOr(p.updatedAt || p.updated_at, "") || new Date().toISOString(),
		isDeleted: Boolean(p.isDeleted ?? p.is_deleted),
	};
}

// Hook to fetch all projects
export function useProjects(includeDeleted = false) {
	const query = useQuery<Project[], Error>({
		queryKey: [...PROJECT_KEYS.all, { includeDeleted }],
		queryFn: async () => {
			try {
				const res = await api.get<unknown>("/projects", {
					params: includeDeleted ? { includeDeleted: true } : undefined,
				});
				const data = res.data as unknown;
				const items = Array.isArray(data)
					? data
					: data &&
							typeof data === "object" &&
							Array.isArray((data as { items?: unknown }).items)
						? (data as { items: unknown[] }).items
						: [];
				const normalized = items.map(normalizeProject);
				console.log("[Get Projects Parsed Response]:", normalized);
				return normalized;
			} catch (err) {
				const errorMessage = parseApiError(err);
				console.error("[Get Projects Error]:", errorMessage, err);
				throw new Error(errorMessage);
			}
		},
	});

	return {
		...query,
		projects: Array.isArray(query.data) ? query.data : [],
	};
}

// Hook to fetch a single project by id
export function useProject(id?: string) {
	return useQuery<Project | null>({
		queryKey: PROJECT_KEYS.detail(id),
		queryFn: async () => {
			if (!id) return null;
			const res = await api.get<unknown>(`/projects/${id}`);
			return res.data ? normalizeProject(res.data) : null;
		},
		enabled: Boolean(id),
	});
}

// Hook to create a new project
export function useCreateProject() {
	const queryClient = useQueryClient();

	return useMutation({
		mutationFn: async (newProject: {
			name: string;
			description?: string;
			status?: Project["status"];
			startDate?: string;
			dueDate?: string;
			memberIds?: string[];
			createdBy?: string;
		}) => {
			const res = await api.post<Project>("/projects", newProject);
			return res.data;
		},
		onSuccess: () => {
			queryClient.invalidateQueries({ queryKey: PROJECT_KEYS.all });
			queryClient.invalidateQueries({ queryKey: ["activities"] });
		},
	});
}

// Hook to update a project
export function useUpdateProject() {
	const queryClient = useQueryClient();

	return useMutation({
		mutationFn: async ({ id, ...data }: Partial<Project> & { id: string }) => {
			const res = await api.patch<Project>(`/projects/${id}`, data);
			return res.data;
		},
		onSuccess: (_data, variables) => {
			queryClient.invalidateQueries({ queryKey: PROJECT_KEYS.all });
			queryClient.invalidateQueries({
				queryKey: PROJECT_KEYS.detail(variables.id),
			});
			queryClient.invalidateQueries({ queryKey: ["tasks"] });
			queryClient.invalidateQueries({ queryKey: ["activities"] });
		},
	});
}

// Hook to delete a project
export function useDeleteProject() {
	const queryClient = useQueryClient();

	return useMutation({
		mutationFn: async (
			payload: string | { id: string; permanent?: boolean },
		) => {
			const id = typeof payload === "string" ? payload : payload.id;
			const permanent =
				typeof payload === "string" ? false : Boolean(payload.permanent);
			const res = await api.delete(`/projects/${id}`, {
				params: permanent ? { permanent: true } : undefined,
			});
			return res.data;
		},
		onSuccess: () => {
			queryClient.invalidateQueries({ queryKey: PROJECT_KEYS.all });
			queryClient.invalidateQueries({ queryKey: ["tasks"] });
			queryClient.invalidateQueries({ queryKey: ["activities"] });
		},
	});
}
