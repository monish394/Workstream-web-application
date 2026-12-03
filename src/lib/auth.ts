import type { NextAuthOptions } from "next-auth";
import { decode } from "next-auth/jwt";
import CredentialsProvider from "next-auth/providers/credentials";
import { db } from "@/mock-server/store";
import type { UserRole } from "@/types/user";

// Ensure NEXTAUTH_SECRET is always present
if (!process.env.NEXTAUTH_SECRET?.trim()) {
	process.env.NEXTAUTH_SECRET =
		"taskflow-super-secret-nextauth-encryption-key-32chars-min!";
}

// Ensure NEXTAUTH_URL is valid and non-empty
const rawAuthUrl = process.env.NEXTAUTH_URL;
if (
	!rawAuthUrl?.trim() ||
	rawAuthUrl.trim() === "undefined" ||
	rawAuthUrl.trim() === "null"
) {
	if (process.env.VERCEL_URL) {
		process.env.NEXTAUTH_URL = `https://${process.env.VERCEL_URL}`;
	} else {
		process.env.NEXTAUTH_URL = "http://localhost:3000";
	}
} else if (
	!rawAuthUrl.startsWith("http://") &&
	!rawAuthUrl.startsWith("https://")
) {
	process.env.NEXTAUTH_URL = `https://${rawAuthUrl.trim()}`;
}

function resolveServerApiUrl(): string {
	if (process.env.INTERNAL_API_URL?.trim()) {
		return process.env.INTERNAL_API_URL.trim().replace(/\/$/, "");
	}
	const raw = process.env.NEXT_PUBLIC_API_URL || "";
	const cleaned = raw.trim().replace(/\/$/, "");
	if (!cleaned || cleaned === "/api") return "";

	// Inside Docker container, 'localhost:4000' refers to the container itself.
	// Only map to 'workstream-backend:4000' if running inside Docker
	const isDocker = (() => {
		try {
			return (
				process.env.IS_DOCKER === "true" ||
				process.env.DOCKER === "true" ||
				require("node:fs").existsSync("/.dockerenv")
			);
		} catch {
			return false;
		}
	})();

	if (isDocker && cleaned.includes("localhost:4000")) {
		return cleaned.replace("localhost", "workstream-backend");
	}
	return cleaned;
}

export const authOptions: NextAuthOptions = {
	providers: [
		CredentialsProvider({
			name: "Credentials",
			credentials: {
				email: { label: "Email", type: "email" },
				password: { label: "Password", type: "password" },
				preAuthUser: { label: "PreAuthUser", type: "text" },
				accessToken: { label: "AccessToken", type: "text" },
				refreshToken: { label: "RefreshToken", type: "text" },
			},
			async authorize(credentials, req) {
				// Fast path: if the login client already authenticated against the backend /auth/login
				if (credentials?.preAuthUser) {
					try {
						const preAuth = JSON.parse(credentials.preAuthUser);
						if (preAuth && preAuth.email) {
							return {
								id: String(preAuth.id || preAuth.userId || "user-1"),
								name: preAuth.name || preAuth.email.split("@")[0],
								email: preAuth.email,
								role: (preAuth.role as UserRole) || "member",
								avatar: preAuth.avatar,
								accessToken:
									credentials.accessToken || preAuth.accessToken || "",
								refreshToken:
									credentials.refreshToken || preAuth.refreshToken || "",
							};
						}
					} catch (e) {
						console.error("Failed to parse preAuthUser in authorize:", e);
					}
				}

				if (!credentials?.email || !credentials?.password) {
					throw new Error("Please enter your email and password.");
				}

				const normalizedEmail = credentials.email.toLowerCase().trim();
				let user: any = null;

				// 0. Authenticate with live FastAPI backend via POST /auth/login if backend URL is configured
				const apiUrl = resolveServerApiUrl();
				if (apiUrl && apiUrl.startsWith("http")) {
					try {
						const loginRes = await fetch(`${apiUrl}/auth/login`, {
							method: "POST",
							headers: { "Content-Type": "application/json" },
							body: JSON.stringify({
								email: normalizedEmail,
								password: credentials.password,
							}),
							cache: "no-store",
						});

						if (loginRes.ok) {
							const tokens = await loginRes.json();
							const accessToken = tokens.access_token;
							const refreshToken = tokens.refresh_token;

							const meRes = await fetch(`${apiUrl}/auth/me`, {
								headers: {
									Authorization: `Bearer ${accessToken}`,
									"Content-Type": "application/json",
								},
								cache: "no-store",
							});

							if (meRes.ok) {
								const profile = await meRes.json();
								user = {
									id: String(profile.id),
									name: profile.name,
									email: profile.email,
									role: (profile.role as UserRole) || "member",
									avatar: profile.avatar,
									accessToken,
									refreshToken,
								};
							}
						} else {
							const errData = await loginRes.json().catch(() => null);
							const errMsg =
								(errData?.detail && typeof errData.detail === "string"
									? errData.detail
									: null) ||
								errData?.message ||
								errData?.error ||
								"Invalid credentials. Please verify and try again.";
							throw new Error(errMsg);
						}
					} catch (e: any) {
						if (
							e?.message &&
							!e.message.includes("fetch failed") &&
							!e.message.includes("ECONNREFUSED") &&
							!e.message.includes("ENOTFOUND")
						) {
							throw e;
						}
						console.error(
							"Backend auth failed or unreachable, falling back to local memory DB:",
							e,
						);
					}
				}

				// If authenticated via live backend, return immediately
				if (user) {
					return user;
				}

				// Fallback to local memory DB if not found on remote server
				if (!user) {
					user = db.users.findByEmail(normalizedEmail);
					if (!user && normalizedEmail.endsWith("@workstream.io")) {
						user = db.users.findByEmail(
							normalizedEmail.replace("@workstream.io", "@taskflow.io"),
						);
					} else if (!user && normalizedEmail.endsWith("@taskflow.io")) {
						user = db.users.findByEmail(
							normalizedEmail.replace("@taskflow.io", "@workstream.io"),
						);
					}
				}

				// 1. Try recovering or synchronizing user from dynamic users cookie/headers
				if (req) {
					try {
						const rawReq = req as {
							headers?: { cookie?: string };
							cookies?: Record<string, string> | string;
						};
						const rawCookie = rawReq.headers?.cookie || rawReq.cookies || "";
						const cookieStr =
							typeof rawCookie === "string"
								? rawCookie
								: Object.entries(rawCookie || {})
										.map(([k, v]) => `${k}=${v}`)
										.join("; ");
						const match = cookieStr.match(/workstream_dynamic_users=([^;]+)/);
						if (match) {
							const dynamicUsers = JSON.parse(decodeURIComponent(match[1]));
							if (Array.isArray(dynamicUsers)) {
								const found = dynamicUsers.find(
									(u: { email?: string }) =>
										(u?.email || "").trim().toLowerCase() === normalizedEmail,
								);
								if (found) {
									if (!user) {
										user = db.users.create({
											name: found.name || "Member",
											email: found.email || normalizedEmail,
											password: found.password || credentials.password,
											role: found.role || "member",
											avatar: found.avatar,
											status: found.status || "active",
										});
									} else if (found.password && user.status === "pending") {
										const updated = db.users.update(user.id, {
											password: found.password,
											status: "active",
											inviteToken: undefined,
											inviteExpiresAt: undefined,
										});
										user = updated || {
											...user,
											password: found.password,
											status: "active",
										};
									}
								}
							}
						}
					} catch (e) {
						console.error("Failed to parse dynamic users cookie:", e);
					}
				}

				// Sync found remote user to local Vercel memory DB for callbacks
				if (user) {
					try {
						const existingLocal = db.users.findByEmail(user.email);
						if (!existingLocal) {
							db.users.create(user);
						} else {
							db.users.update(existingLocal.id, user);
						}
					} catch (_e) {}
				}

				// If user doesn't exist, reject authentication immediately
				if (!user) {
					throw new Error(
						"No account found with this email. Please check the address or ask your admin for an invitation.",
					);
				}

				// If user was invited but hasn't accepted yet, require invite completion
				if (user.status === "pending") {
					throw new Error(
						"Your account invitation is pending. Please click the link in your invitation email to set your password.",
					);
				}

				// Verify credentials against user's actual password
				const isExactMatch = user.password === credentials.password;
				const isInitialHashedSeed =
					typeof user.password === "string" &&
					user.password.startsWith("hashed_password_") &&
					credentials.password === "password123";

				const isValidPassword = isExactMatch || isInitialHashedSeed;

				if (!isValidPassword) {
					throw new Error("Incorrect password. Please verify and try again.");
				}

				return {
					id: user.id,
					name: user.name,
					email: user.email,
					role: user.role,
					avatar: user.avatar,
				};
			},
		}),
	],
	session: {
		strategy: "jwt",
		maxAge: 30 * 24 * 60 * 60, // 30 days
	},
	jwt: {
		async decode(params) {
			try {
				return await decode(params);
			} catch {
				return null;
			}
		},
	},
	callbacks: {
		async jwt({ token, user, trigger, session: updateData }) {
			try {
				if (user) {
					token.id = user.id;
					token.name = user.name;
					token.email = user.email;
					token.role = (user.role as UserRole) || "member";
					token.avatar = user.avatar;
					if ((user as any).accessToken) {
						token.accessToken = (user as any).accessToken;
					}
					if ((user as any).refreshToken) {
						token.refreshToken = (user as any).refreshToken;
					}
				} else if (trigger === "update" && updateData) {
					if (updateData.name) token.name = updateData.name;
					if (updateData.avatar) token.avatar = updateData.avatar;
				} else if (token.email && (!token.id || !token.role)) {
					const dbUser = db.users.findByEmail(token.email);
					if (dbUser) {
						token.id = dbUser.id;
						token.name = dbUser.name;
						token.role = dbUser.role;
						token.avatar = dbUser.avatar;
					}
				}
			} catch (e) {
				console.error("NextAuth jwt callback error:", e);
			}
			return token;
		},
		async session({ session, token }) {
			try {
				if (session.user) {
					session.user.id = (token.id as string) || "";
					session.user.name = (token.name as string) || session.user.name;
					session.user.role = (token.role as UserRole) || "member";
					session.user.avatar = token.avatar as string | undefined;

					if ((!session.user.id || !session.user.role) && session.user.email) {
						const dbUser = db.users.findByEmail(session.user.email);
						if (dbUser) {
							session.user.id = dbUser.id;
							session.user.name = dbUser.name;
							session.user.role = dbUser.role;
							session.user.avatar = dbUser.avatar;
						}
					}
				}
				(session as any).accessToken = token.accessToken;
				(session as any).refreshToken = token.refreshToken;
			} catch (e) {
				console.error("NextAuth session callback error:", e);
			}
			return session;
		},
	},
	pages: {
		signIn: "/auth/login",
		error: "/auth/login",
	},
	secret: process.env.NEXTAUTH_SECRET,
};
