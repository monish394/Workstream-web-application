import type { NextApiRequest, NextApiResponse } from "next";
import { db } from "@/mock-server/store";

export default function handler(req: NextApiRequest, res: NextApiResponse) {
	if (req.method !== "POST") {
		res.setHeader("Allow", ["POST"]);
		return res.status(405).json({ error: `Method ${req.method} Not Allowed` });
	}

	const { name, email, password } = req.body;

	if (!name || !email || !password) {
		return res
			.status(400)
			.json({ error: "Full name, email, and password are required" });
	}

	if (password.length < 8) {
		return res
			.status(400)
			.json({ error: "Password must be at least 8 characters long" });
	}

	const existing = db.users.findByEmail(email);
	if (existing) {
		return res
			.status(409)
			.json({ error: "An account with this email address already exists" });
	}

	const newUser = db.users.create({
		name,
		email,
		password,
		role: "member",
		avatar: `https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(name)}`,
	});

	db.activities.create({
		userId: newUser.id,
		projectId: "proj-1",
		type: "status_changed",
		message: `${name} joined Workstream workspace`,
		isRead: false,
	});

	return res.status(201).json({
		success: true,
		user: newUser,
		message: "Account created successfully",
	});
}
