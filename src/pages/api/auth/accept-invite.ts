import type { NextApiRequest, NextApiResponse } from "next";
import { methodGuard } from "@/lib/methodGuard";
import { db } from "@/mock-server/store";

export default async function handler(
	req: NextApiRequest,
	res: NextApiResponse,
) {
	if (!methodGuard(req, res, ["GET", "POST"])) return;

	// GET: Validate invite by token or email
	if (req.method === "GET") {
		const token = typeof req.query.token === "string" ? req.query.token : "";
		const email = typeof req.query.email === "string" ? req.query.email : "";
		const identifier = token || email;

		if (!identifier) {
			return res
				.status(400)
				.json({ valid: false, error: "Email or invite token is required" });
		}

		const user = db.users.findByInviteToken(identifier);
		if (!user) {
			return res.status(404).json({
				valid: false,
				error: "User not found or no pending invitation found for this email.",
			});
		}

		if (user.inviteExpiresAt && new Date(user.inviteExpiresAt) < new Date()) {
			return res.status(410).json({
				valid: false,
				error:
					"This invitation link has expired. Please ask your administrator to send a new invite.",
			});
		}

		return res.status(200).json({
			valid: true,
			user: {
				id: user.id,
				name: user.name,
				email: user.email,
				role: user.role,
			},
		});
	}

	// POST: Accept invitation and set password
	if (req.method === "POST") {
		const { token, email, password } = req.body || {};
		const identifier = token || email;

		if (!identifier || !password) {
			return res.status(400).json({
				error: "Email/token and new password are required",
			});
		}

		const cleanPassword = String(password).trim();
		if (cleanPassword.length < 6) {
			return res.status(400).json({
				error: "Password must be at least 6 characters long",
			});
		}

		const user = db.users.findByInviteToken(String(identifier));
		if (!user) {
			return res.status(404).json({
				error: "No pending invitation found for this account.",
			});
		}

		if (user.inviteExpiresAt && new Date(user.inviteExpiresAt) < new Date()) {
			return res.status(410).json({
				error:
					"This invitation link has expired. Please ask your administrator to send a new invite.",
			});
		}

		const updated = db.users.acceptInvite(String(identifier), cleanPassword);
		if (!updated) {
			return res.status(500).json({ error: "Failed to activate account" });
		}

		return res.status(200).json({
			success: true,
			message: "Account activated successfully!",
			user: {
				id: updated.id,
				name: updated.name,
				email: updated.email,
				role: updated.role,
			},
		});
	}
}
