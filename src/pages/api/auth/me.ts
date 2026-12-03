import type { NextApiRequest, NextApiResponse } from "next";
import { db } from "@/mock-server/store";

export default function handler(req: NextApiRequest, res: NextApiResponse) {
	if (req.method !== "GET") {
		res.setHeader("Allow", ["GET"]);
		return res.status(405).json({ detail: `Method ${req.method} Not Allowed` });
	}

	const authHeader = req.headers.authorization;
	if (!authHeader?.startsWith("Bearer ")) {
		// Fallback to demo default user if accessed in dev without token
		const first = db.users.findAll()[0];
		if (first) {
			return res.status(200).json(first);
		}
		return res.status(401).json({ detail: "Not authenticated" });
	}

	const token = authHeader.substring(7).trim();
	// Format is mock_at_{userId}_{timestamp}
	const parts = token.split("_");
	const userId = parts[2];

	if (userId) {
		const user = db.users.findById(userId);
		if (user) {
			return res.status(200).json({
				id: user.id,
				name: user.name,
				email: user.email,
				role: user.role,
				avatar: user.avatar,
			});
		}
	}

	const fallback = db.users.findAll()[0];
	return res.status(200).json(fallback);
}
