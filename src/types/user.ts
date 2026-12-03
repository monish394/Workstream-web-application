export type UserRole = "admin" | "member";
export type UserStatus = "active" | "pending" | "suspended";

export type User = {
	id: string;
	name: string;
	email: string;
	password: string;
	role: UserRole;
	status?: UserStatus;
	inviteToken?: string;
	inviteExpiresAt?: string;
	avatar?: string;
	createdAt: string;
	isDeleted?: boolean;
};
