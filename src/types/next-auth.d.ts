import type { DefaultSession } from "next-auth";
import type { UserRole } from "@/types/user";

declare module "next-auth" {
	interface Session {
		user: {
			id: string;
			role: UserRole;
			avatar?: string;
		} & DefaultSession["user"];
		accessToken?: string;
		refreshToken?: string;
	}

	interface User {
		id: string;
		name: string;
		email: string;
		role: UserRole;
		avatar?: string;
	}
}

declare module "next-auth/jwt" {
	interface JWT {
		id: string;
		role: UserRole;
		avatar?: string;
	}
}
