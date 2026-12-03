import crypto from "node:crypto";
import type { NextApiRequest, NextApiResponse } from "next";
import { getToken } from "next-auth/jwt";
import { sendInviteEmail } from "@/lib/email";
import { methodGuard } from "@/lib/methodGuard";
import { db } from "@/mock-server/store";

const secret =
	process.env.NEXTAUTH_SECRET ||
	"taskflow-super-secret-nextauth-encryption-key-32chars-min!";

export default async function handler(
	req: NextApiRequest,
	res: NextApiResponse,
) {
	if (!methodGuard(req, res, ["GET", "POST"])) return;

	const token = await getToken({ req, secret });
	if (!token) {
		return res.status(401).json({
			error: "Unauthorized",
			message:
				"Authentication required. Please pass session token in cookies or Bearer header.",
		});
	}

	if (req.method === "GET") {
		const isDeleted = req.query.isDeleted === "true";
		const limit = Number(req.query.limit ?? 5);
		const offset = Number(req.query.offset ?? 0);
		if (!Number.isInteger(limit) || limit < 1 || limit > 100) {
			return res.status(422).json({ error: "limit must be between 1 and 100" });
		}
		if (!Number.isInteger(offset) || offset < 0) {
			return res.status(422).json({ error: "offset must be zero or greater" });
		}

		const role =
			typeof req.query.role === "string" ? req.query.role : undefined;
		const search =
			typeof req.query.search === "string"
				? req.query.search.trim().toLowerCase()
				: undefined;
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
		return res.status(200).json({
			items: users.slice(offset, offset + limit),
			pagination: {
				limit,
				offset,
				total: users.length,
				has_more: offset + limit < users.length,
			},
		});
	}

	if (req.method === "POST") {
		if (token.role !== "admin") {
			return res.status(403).json({
				error: "Forbidden",
				message: "Admin privileges required to create users.",
			});
		}

		const { name, email, password, role: newRole, avatar } = req.body;
		if (!name || !email) {
			return res.status(400).json({ error: "Name and email are required" });
		}
		const cleanEmail = String(email).trim().toLowerCase();
		const cleanName = String(name).trim();

		const existing = db.users.findByEmail(cleanEmail);
		if (existing) {
			return res
				.status(400)
				.json({ error: "User already exists with this email" });
		}

		const isDirectPassword = Boolean(
			password && String(password).trim().length > 0,
		);
		const inviteToken = isDirectPassword
			? undefined
			: crypto.randomBytes(32).toString("hex");
		const inviteExpiresAt = isDirectPassword
			? undefined
			: new Date(Date.now() + 48 * 60 * 60 * 1000).toISOString();

		const newUser = db.users.create({
			name: cleanName,
			email: cleanEmail,
			password: isDirectPassword ? String(password).trim() : "pending_setup",
			role: newRole || "member",
			status: isDirectPassword ? "active" : "pending",
			inviteToken,
			inviteExpiresAt,
			avatar:
				avatar ||
				`https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(cleanName)}`,
		});

		// Trigger Brevo Email if it's an invite
		if (!isDirectPassword && inviteToken) {
			const rawAppUrl =
				process.env.NEXT_PUBLIC_APP_URL ||
				process.env.APP_URL ||
				"https://workstreamapp.vercel.app";
			const appUrl = rawAppUrl.trim().replace(/\s+/g, "").replace(/\/+$/, "");
			const inviteUrl = `${appUrl}/auth/accept-invite?email=${encodeURIComponent(cleanEmail)}&token=${inviteToken}`;

			try {
				const emailResult = await sendInviteEmail({
					to: cleanEmail,
					name: cleanName,
					inviteUrl,
					inviterName: String(token.name || "Admin"),
				});
				console.log(
					`[Next.js API Invite] Sent invite to ${cleanEmail}:`,
					emailResult,
				);
			} catch (err) {
				console.error("[Next.js API Invite] Failed to send invite email:", err);
			}
		}

		return res.status(201).json(newUser);
	}
}
