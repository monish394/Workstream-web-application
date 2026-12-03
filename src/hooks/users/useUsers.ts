import {
	keepPreviousData,
	useMutation,
	useQuery,
	useQueryClient,
} from "@tanstack/react-query";
import api from "@/lib/axios";
import type { User } from "@/types/user";

export const USER_KEYS = {
	all: ["users"] as const,
	detail: (id?: string) => ["users", id] as const,
};

type UserPage = {
	items: Array<Record<string, unknown>>;
	pagination: {
		limit: number;
		offset: number;
		total: number;
		has_more: boolean;
	};
};

export type UsersPage = {
	users: User[];
	pagination: UserPage["pagination"];
};

type UsersPageOptions = {
	isDeleted?: boolean;
	limit: number;
	offset: number;
	role?: string;
	search?: string;
	enabled?: boolean;
};

function normalizeUsers(users: Array<Record<string, unknown>>): User[] {
	return users.map((user) => ({
		...user,
		createdAt: (user.createdAt ?? user.created_at) as string,
		isDeleted: Boolean(user.isDeleted ?? user.is_deleted),
	})) as User[];
}

export function useUsersPage({
	isDeleted = false,
	limit,
	offset,
	role,
	search,
	enabled = true,
}: UsersPageOptions) {
	const query = useQuery<UsersPage>({
		queryKey: [
			...USER_KEYS.all,
			"page",
			{ isDeleted, limit, offset, role, search },
		],
		queryFn: async () => {
			const params = {
				limit,
				offset,
				...(isDeleted ? { isDeleted: true } : {}),
				...(role ? { role } : {}),
				...(search ? { search } : {}),
			};
			const res = await api.get<UserPage | Array<Record<string, unknown>>>(
				"/users",
				{ params },
			);

			if (Array.isArray(res.data)) {
				const filtered = res.data.filter((user) => {
					const matchesRole = !role || user.role === role;
					const term = search?.toLowerCase();
					const matchesSearch =
						!term ||
						String(user.name || "")
							.toLowerCase()
							.includes(term) ||
						String(user.email || "")
							.toLowerCase()
							.includes(term);
					return (
						Boolean(user.isDeleted ?? user.is_deleted) === isDeleted &&
						matchesRole &&
						matchesSearch
					);
				});
				return {
					users: normalizeUsers(filtered.slice(offset, offset + limit)),
					pagination: {
						limit,
						offset,
						total: filtered.length,
						has_more: offset + limit < filtered.length,
					},
				};
			}

			return {
				users: normalizeUsers(res.data.items),
				pagination: res.data.pagination,
			};
		},
		enabled,
		placeholderData: keepPreviousData,
	});

	return {
		...query,
		users: query.data?.users ?? [],
		pagination: query.data?.pagination,
	};
}

// Hook to fetch all users/members
export function useUsers(isDeleted = false) {
	const query = useQuery<User[]>({
		queryKey: isDeleted ? [...USER_KEYS.all, "deleted"] : USER_KEYS.all,
		queryFn: async () => {
			const users: Array<Record<string, unknown>> = [];
			let offset = 0;
			let hasMore = true;

			while (hasMore) {
				const res = await api.get<Array<Record<string, unknown>> | UserPage>(
					"/users",
					{
						params: {
							limit: 100,
							offset,
							...(isDeleted ? { isDeleted: true } : {}),
						},
					},
				);

				if (Array.isArray(res.data)) {
					users.push(...res.data);
					break;
				}

				users.push(...res.data.items);
				hasMore = res.data.pagination.has_more;
				offset += res.data.pagination.limit;
			}

			return normalizeUsers(users);
		},
	});

	return {
		...query,
		users: Array.isArray(query.data) ? query.data : [],
	};
}

// Hook to fetch a single user by id
export function useUser(id?: string, enabled = true) {
	return useQuery<User | null>({
		queryKey: USER_KEYS.detail(id),
		queryFn: async () => {
			if (!id) return null;
			const res = await api.get<
				User & { created_at?: string; is_deleted?: boolean }
			>(`/users/${encodeURIComponent(id)}`);
			return {
				...res.data,
				createdAt: res.data.createdAt ?? res.data.created_at ?? "",
				isDeleted: Boolean(res.data.isDeleted ?? res.data.is_deleted),
			};
		},
		enabled: Boolean(id) && enabled,
	});
}

// Hook to invite or create a new member/user
export function useInviteMember() {
	const queryClient = useQueryClient();

	return useMutation({
		mutationFn: async (newMember: {
			name: string;
			email: string;
			role?: "admin" | "member";
			password?: string;
			avatar?: string;
		}) => {
			const res = await api.post<User>("/users/invite", newMember);
			return res.data;
		},
		onSuccess: () => {
			queryClient.invalidateQueries({ queryKey: USER_KEYS.all });
			queryClient.invalidateQueries({ queryKey: ["activities"] });
		},
	});
}

// Hook to update a user
export function useUpdateUser() {
	const queryClient = useQueryClient();

	return useMutation({
		mutationFn: async ({
			id,
			...data
		}: Partial<User> & {
			id: string;
			currentPassword?: string;
			newPassword?: string;
		}) => {
			const encodedId = encodeURIComponent(id.trim());
			const res = await api.patch<User>(`/users/${encodedId}`, data);
			return res.data;
		},
		onSuccess: (_data, variables) => {
			queryClient.invalidateQueries({ queryKey: USER_KEYS.all });
			queryClient.invalidateQueries({
				queryKey: USER_KEYS.detail(variables.id),
			});
			queryClient.invalidateQueries({ queryKey: ["projects"] });
			queryClient.invalidateQueries({ queryKey: ["tasks"] });
		},
	});
}

// Hook to delete a user
export function useDeleteUser() {
	const queryClient = useQueryClient();

	return useMutation({
		mutationFn: async (
			payload: string | { id: string; permanent?: boolean },
		) => {
			const id = typeof payload === "string" ? payload : payload.id;
			const permanent =
				typeof payload === "string" ? false : Boolean(payload.permanent);
			const res = await api.delete(`/users/${encodeURIComponent(id)}`, {
				params: permanent ? { permanent: true } : undefined,
			});
			return res.data;
		},
		onSuccess: () => {
			queryClient.invalidateQueries({ queryKey: USER_KEYS.all });
			queryClient.invalidateQueries({ queryKey: ["projects"] });
			queryClient.invalidateQueries({ queryKey: ["tasks"] });
		},
	});
}

// Hook to resend invitation email
export function useResendInvite() {
	const queryClient = useQueryClient();

	return useMutation({
		mutationFn: async ({ id, email }: { id?: string; email?: string }) => {
			const res = await api.post("/users/resend-invite", { id, email });
			return res.data;
		},
		onSuccess: () => {
			queryClient.invalidateQueries({ queryKey: USER_KEYS.all });
			queryClient.invalidateQueries({ queryKey: ["projects"] });
			queryClient.invalidateQueries({ queryKey: ["tasks"] });
		},
	});
}
