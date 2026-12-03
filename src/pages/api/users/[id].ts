import type { NextApiRequest, NextApiResponse } from "next";
import { getToken } from "next-auth/jwt";
import { methodGuard } from "@/lib/methodGuard";
import { db } from "@/mock-server/store";

const secret =
	process.env.NEXTAUTH_SECRET ||
	"taskflow-super-secret-nextauth-encryption-key-32chars-min!";

export default async function handler(
	req: NextApiRequest,
	res: NextApiResponse,
) {
	if (!methodGuard(req, res, ["GET", "PUT", "PATCH", "DELETE"])) return;

	const token = await getToken({ req, secret });
	if (!token) {
		return res.status(401).json({
			error:
				"Unauthorized: No valid NextAuth session token found. Pass 'next-auth.session-token' cookie or 'Authorization: Bearer <token>'.",
		});
	}

	const { id } = req.query;
	if (typeof id !== "string") {
		return res.status(400).json({ error: "Invalid user ID" });
	}

	const decodedId = decodeURIComponent(id).trim();

	if (req.method === "GET") {
		const user =
			db.users.findById(decodedId) || db.users.findByEmail(decodedId);
		if (!user) return res.status(404).json({ error: "User not found" });
		return res.status(200).json(user);
	}

	if (req.method === "PUT" || req.method === "PATCH") {
		let user = db.users.findById(decodedId) || db.users.findByEmail(decodedId);
		if (!user && req.body?.email) {
			user = db.users.findByEmail(req.body.email);
		}
		if (!user && token?.email) {
			user = db.users.findByEmail(token.email);
		}
		if (!user) return res.status(404).json({ error: "User not found" });

		const incomingPassword = req.body.newPassword || req.body.password;
		if (incomingPassword) {
			const currentPassword = req.body.currentPassword || req.body.oldPassword;
			if (!currentPassword) {
				return res.status(400).json({
					error: "Current password is required to change password",
				});
			}
			const isExactCurrent = user.password === currentPassword;
			const isInitialHashedSeed =
				typeof user.password === "string" &&
				user.password.startsWith("hashed_password_") &&
				currentPassword === "password123";
			const isValidCurrent = isExactCurrent || isInitialHashedSeed;
			if (!isValidCurrent) {
				return res.status(400).json({
					error: "Current password is incorrect. Please try again.",
				});
			}
		}

		const {
			currentPassword: _cp,
			oldPassword: _op,
			newPassword: _np,
			...userData
		} = req.body;
		if (incomingPassword) {
			userData.password = incomingPassword;
		}
		const updated = db.users.update(user.id, userData);
		return res.status(200).json(updated || { ...user, ...userData });
	}

	if (req.method === "DELETE") {
		if (token.role !== "admin") {
			return res
				.status(403)
				.json({ error: "Forbidden: Admin access required to delete users" });
		}
		const user =
			db.users.findById(decodedId) || db.users.findByEmail(decodedId);
		if (!user) return res.status(404).json({ error: "User not found" });
		const permanent = req.query.permanent === "true";
		if (permanent) {
			if (!user.isDeleted) {
				return res.status(409).json({
					error: "Only soft-deleted members can be permanently deleted.",
				});
			}
			const hasCreatedContent =
				db.projects
					.findAll()
					.some((project) => project.createdBy === user.id) ||
				db.tasks.findAll().some((task) => task.createdBy === user.id);
			if (hasCreatedContent) {
				return res.status(409).json({
					error:
						"This member created projects or tasks. Permanently delete those records first.",
				});
			}
		} else if (user.isDeleted) {
			return res.status(404).json({ error: "User not found" });
		}
		const success = permanent
			? db.users.delete(user.id)
			: Boolean(
					db.users.update(user.id, {
						isDeleted: true,
						status: "suspended",
					}),
				);
		if (!success) return res.status(404).json({ error: "User not found" });
		return res.status(200).json({
			success: true,
			message: permanent
				? "User permanently deleted"
				: "User deleted successfully",
		});
	}
}
