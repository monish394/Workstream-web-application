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
	if (!methodGuard(req, res, ["POST"])) return;

	const token = await getToken({ req, secret });
	if (!token || token.role !== "admin") {
		return res.status(403).json({
			error: "Forbidden",
			message: "Admin privileges required to resend invitations.",
		});
	}

	const { id, email } = req.body || {};
	const user = id
		? db.users.findById(String(id))
		: email
			? db.users.findByEmail(String(email))
			: undefined;

	if (!user) {
		return res.status(404).json({ error: "User not found" });
	}

	const rawAppUrl =
		process.env.NEXT_PUBLIC_APP_URL ||
		process.env.APP_URL ||
		"https://workstreamapp.vercel.app";
	const appUrl = rawAppUrl.trim().replace(/\s+/g, "").replace(/\/+$/, "");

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

	try {
		const emailResult = await sendInviteEmail({
			to: user.email,
			name: user.name,
			inviteUrl,
			inviterName: String(token.name || "Admin"),
		});
		console.log(`[Resend Invite] Email sent to ${user.email}:`, emailResult);
		return res.status(200).json({
			success: true,
			message: `Invitation email resent to ${user.email}`,
		});
	} catch (err: any) {
		console.error("[Resend Invite] Failed to send email:", err);
		return res.status(500).json({
			error: "Failed to send invitation email",
			details: err?.message,
		});
	}
}
