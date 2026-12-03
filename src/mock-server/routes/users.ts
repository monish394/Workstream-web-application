import crypto from "node:crypto";
import type http from "node:http";
import { sendInviteEmail } from "@/lib/email";
import type { User } from "@/types/user";
import { parseBody, sendJson } from "../server";
import { db } from "../store";

export async function handleUsersRoutes(
	req: http.IncomingMessage,
	res: http.ServerResponse,
	pathname: string,
	method: string,
): Promise<boolean> {
	const rawAppUrl =
		process.env.NEXT_PUBLIC_APP_URL ||
		process.env.APP_URL ||
		"https://workstreamapp.vercel.app";
	const appUrl = rawAppUrl.trim().replace(/\s+/g, "").replace(/\/+$/, "");

	// -----------------------------------------------------------------------
	// /api/users
	// -----------------------------------------------------------------------
	if (pathname === "/api/users" || pathname === "/api/users/invite") {
		if (method === "GET") {
			const url = new URL(req.url || "", `http://${req.headers.host}`);
			const isDeleted = url.searchParams.get("isDeleted") === "true";
			const limit = Number(url.searchParams.get("limit") ?? 5);
			const offset = Number(url.searchParams.get("offset") ?? 0);
			if (!Number.isInteger(limit) || limit < 1 || limit > 100) {
				sendJson(res, 422, { error: "limit must be between 1 and 100" });
				return true;
			}
			if (!Number.isInteger(offset) || offset < 0) {
				sendJson(res, 422, { error: "offset must be zero or greater" });
				return true;
			}
			const role = url.searchParams.get("role");
			const search = url.searchParams.get("search")?.trim().toLowerCase();
			const users = db.users
				.findAll()
				.filter((user) => Boolean(user.isDeleted) === isDeleted)
				.filter((user) => !role || user.role === role)
				.filter(
					(user) =>
						!search ||
						user.name.toLowerCase().includes(search) ||
						user.email.toLowerCase().includes(search),
				);
			sendJson(res, 200, {
				items: users.slice(offset, offset + limit),
				pagination: {
					limit,
					offset,
					total: users.length,
					has_more: offset + limit < users.length,
				},
			});
			return true;
		}
		if (method === "POST") {
			const body = await parseBody<Partial<User> & { sendInvite?: boolean }>(
				req,
			);
			if (!body.name || !body.email) {
				sendJson(res, 400, { error: "Name and email are required" });
				return true;
			}
			const cleanEmail = String(body.email).trim().toLowerCase();
			const cleanName = String(body.name).trim();

			if (db.users.findByEmail(cleanEmail)) {
				sendJson(res, 400, {
					error: "User already exists with this email",
				});
				return true;
			}

			// Generate invitation token
			const inviteToken = crypto.randomBytes(32).toString("hex");
			const inviteExpiresAt = new Date(
				Date.now() + 48 * 60 * 60 * 1000,
			).toISOString(); // 48 hours

			const user = db.users.create({
				name: cleanName,
				email: cleanEmail,
				password: body.password
					? String(body.password).trim()
					: "pending_setup",
				role: body.role || "member",
				status: body.password ? "active" : "pending",
				inviteToken: body.password ? undefined : inviteToken,
				inviteExpiresAt: body.password ? undefined : inviteExpiresAt,
				avatar:
					body.avatar ||
					`https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(cleanName)}`,
			});

			// If invited without fixed password, send invite email via Brevo
			if (!body.password) {
				const inviteUrl = `${appUrl}/auth/accept-invite?email=${encodeURIComponent(cleanEmail)}&token=${inviteToken}`;
				const emailResult = await sendInviteEmail({
					to: cleanEmail,
					name: cleanName,
					inviteUrl,
					inviterName: "Admin",
				});
				console.log(
					`[Invite] Email delivery status for ${cleanEmail}:`,
					emailResult,
				);
			}

			sendJson(res, 201, user);
			return true;
		}
	}

	// -----------------------------------------------------------------------
	// /api/users/resend-invite
	// -----------------------------------------------------------------------
	if (pathname === "/api/users/resend-invite" && method === "POST") {
		const body = await parseBody<{ email?: string; id?: string }>(req);
		const user = body.id
			? db.users.findById(body.id)
			: body.email
				? db.users.findByEmail(body.email)
				: undefined;

		if (!user) {
			sendJson(res, 404, { error: "User not found" });
			return true;
		}

		const inviteToken = crypto.randomBytes(32).toString("hex");
		const inviteExpiresAt = new Date(
			Date.now() + 48 * 60 * 60 * 1000,
		).toISOString();

		db.users.update(user.id, {
			inviteToken,
			inviteExpiresAt,
			status: "pending",
		});

		const inviteUrl = `${appUrl}/auth/accept-invite?email=${encodeURIComponent(user.email)}&token=${inviteToken}`;
		await sendInviteEmail({
			to: user.email,
			name: user.name,
			inviteUrl,
			inviterName: "Admin",
		});

		sendJson(res, 200, {
			success: true,
			message: `Invitation email resent to ${user.email}`,
		});
		return true;
	}

	// -----------------------------------------------------------------------
	// /api/auth/accept-invite (Validate Token/Email or Set Password)
	// -----------------------------------------------------------------------
	if (pathname === "/api/auth/accept-invite") {
		const parsedUrl = new URL(req.url || "", `http://${req.headers.host}`);
		const token = parsedUrl.searchParams.get("token");
		const email = parsedUrl.searchParams.get("email");
		const identifier = token || email;

		if (method === "GET") {
			if (!identifier) {
				sendJson(res, 400, {
					valid: false,
					error: "Email or invite token is required",
				});
				return true;
			}
			const user = db.users.findByInviteToken(identifier);
			if (!user) {
				sendJson(res, 404, {
					valid: false,
					error: "No pending invitation found for this email.",
				});
				return true;
			}
			if (user.inviteExpiresAt && new Date(user.inviteExpiresAt) < new Date()) {
				sendJson(res, 410, {
					valid: false,
					error:
						"This invitation link has expired. Please request a new invite.",
				});
				return true;
			}
			sendJson(res, 200, {
				valid: true,
				user: {
					id: user.id,
					name: user.name,
					email: user.email,
					role: user.role,
				},
			});
			return true;
		}

		if (method === "POST") {
			const body = await parseBody<{
				token?: string;
				email?: string;
				password?: string;
			}>(req);
			const postIdentifier = body.token || body.email || identifier;
			const newPassword = body.password;

			if (!postIdentifier || !newPassword) {
				sendJson(res, 400, {
					error: "Email/token and password are required",
				});
				return true;
			}
			if (newPassword.length < 6) {
				sendJson(res, 400, {
					error: "Password must be at least 6 characters long",
				});
				return true;
			}

			const user = db.users.findByInviteToken(postIdentifier);
			if (!user) {
				sendJson(res, 404, {
					error: "No pending invitation found for this account.",
				});
				return true;
			}
			if (user.inviteExpiresAt && new Date(user.inviteExpiresAt) < new Date()) {
				sendJson(res, 410, {
					error:
						"This invitation link has expired. Please contact your administrator.",
				});
				return true;
			}

			const updated = db.users.acceptInvite(postIdentifier, newPassword);
			if (!updated) {
				sendJson(res, 500, { error: "Failed to activate account" });
				return true;
			}

			sendJson(res, 200, {
				success: true,
				message: "Account activated successfully!",
				user: {
					id: updated.id,
					name: updated.name,
					email: updated.email,
					role: updated.role,
				},
			});
			return true;
		}
	}

	// -----------------------------------------------------------------------
	// /api/users/:id
	// -----------------------------------------------------------------------
	const userMatch = pathname.match(/^\/api\/users\/([^/]+)$/);
	if (userMatch) {
		const rawId = userMatch[1];
		const id = decodeURIComponent(rawId).trim();
		if (method === "GET") {
			const user = db.users.findById(id) || db.users.findByEmail(id);
			if (!user) {
				sendJson(res, 404, { error: "User not found" });
				return true;
			}
			sendJson(res, 200, user);
			return true;
		}
		if (method === "PUT" || method === "PATCH") {
			const body = await parseBody<
				Partial<User> & {
					currentPassword?: string;
					oldPassword?: string;
					newPassword?: string;
				}
			>(req);
			let user = db.users.findById(id) || db.users.findByEmail(id);
			if (!user && body.email) {
				user = db.users.findByEmail(body.email);
			}
			if (!user) {
				// Fallback to dynamic users cookie if user was created locally
				const rawCookie = req.headers?.cookie || "";
				const match = rawCookie.match(/workstream_dynamic_users=([^;]+)/);
				if (match) {
					try {
						const dynList = JSON.parse(decodeURIComponent(match[1]));
						if (Array.isArray(dynList)) {
							const found = dynList.find(
								(u: Partial<User> & { id?: string; email?: string }) =>
									(u?.id && u.id === id) ||
									(u?.email && u.email.toLowerCase() === id.toLowerCase()) ||
									(body.email &&
										u?.email &&
										u.email.toLowerCase() === body.email.toLowerCase()),
							);
							if (found) {
								user = db.users.create({
									name: found.name || "Member",
									email: found.email,
									password: found.password || body.password || "password123",
									role: found.role || "member",
									status: "active",
									avatar: found.avatar,
								});
							}
						}
					} catch (_e) {}
				}
			}
			if (!user) {
				sendJson(res, 404, { error: "User not found" });
				return true;
			}
			const incomingPassword = body.newPassword || body.password;
			if (incomingPassword) {
				const currentPassword = body.currentPassword || body.oldPassword;
				if (!currentPassword) {
					sendJson(res, 400, {
						error: "Current password is required to change password",
					});
					return true;
				}
				const isExactCurrent = user.password === currentPassword;
				const isInitialHashedSeed =
					typeof user.password === "string" &&
					user.password.startsWith("hashed_password_") &&
					currentPassword === "password123";
				const isValidCurrent = isExactCurrent || isInitialHashedSeed;
				if (!isValidCurrent) {
					sendJson(res, 400, {
						error: "Current password is incorrect. Please try again.",
					});
					return true;
				}
			}
			const {
				currentPassword: _cp,
				oldPassword: _op,
				newPassword: _np,
				...userData
			} = body as typeof body & { newPassword?: string };
			if (incomingPassword) {
				userData.password = incomingPassword;
			}
			const normalizedData = {
				...userData,
				isDeleted: userData.isDeleted ?? user.isDeleted,
			};
			if (normalizedData.isDeleted === false) {
				normalizedData.status = body.status || "active";
			}
			const updated = db.users.update(user.id, normalizedData);
			sendJson(res, 200, updated || { ...user, ...userData });
			return true;
		}
		if (method === "DELETE") {
			const url = new URL(req.url || "", `http://${req.headers.host}`);
			const permanent = url.searchParams.get("permanent") === "true";
			const user = db.users.findById(id) || db.users.findByEmail(id);
			if (!user) {
				sendJson(res, 404, { error: "User not found" });
				return true;
			}
			if (permanent) {
				if (!user.isDeleted) {
					sendJson(res, 409, {
						error: "Only soft-deleted members can be permanently deleted.",
					});
					return true;
				}
				const hasCreatedContent =
					db.projects
						.findAll()
						.some((project) => project.createdBy === user.id) ||
					db.tasks.findAll().some((task) => task.createdBy === user.id);
				if (hasCreatedContent) {
					sendJson(res, 409, {
						error:
							"This member created projects or tasks. Permanently delete those records first.",
					});
					return true;
				}
				const deleted = db.users.delete(user.id);
				if (!deleted) {
					sendJson(res, 404, { error: "User not found" });
					return true;
				}
				sendJson(res, 200, {
					success: true,
					message: "User permanently deleted",
				});
				return true;
			}
			if (user.isDeleted) {
				sendJson(res, 404, { error: "User not found" });
				return true;
			}
			const deleted = db.users.update(user.id, {
				isDeleted: true,
				status: "suspended",
			});
			if (!deleted) {
				sendJson(res, 404, { error: "User not found" });
				return true;
			}
			sendJson(res, 200, { success: true });
			return true;
		}
	}

	// -----------------------------------------------------------------------
	// /api/auth/register
	// -----------------------------------------------------------------------
	if (pathname === "/api/auth/register" && method === "POST") {
		const body = await parseBody<{
			name?: string;
			email?: string;
			password?: string;
		}>(req);
		if (!body.name || !body.email || !body.password) {
			sendJson(res, 400, {
				error: "Full name, email, and password are required",
			});
			return true;
		}
		if (body.password.length < 8) {
			sendJson(res, 400, {
				error: "Password must be at least 8 characters long",
			});
			return true;
		}
		if (db.users.findByEmail(body.email)) {
			sendJson(res, 409, {
				error: "An account with this email address already exists",
			});
			return true;
		}
		const newUser = db.users.create({
			name: body.name,
			email: body.email,
			password: body.password,
			role: "member",
			status: "active",
			avatar: `https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(body.name)}`,
		});
		db.activities.create({
			userId: newUser.id,
			projectId: "proj-1",
			type: "status_changed",
			message: `${newUser.name} joined Workstream workspace`,
			isRead: false,
		});
		sendJson(res, 201, {
			success: true,
			user: newUser,
			message: "Account created successfully",
		});
		return true;
	}

	return false;
}
