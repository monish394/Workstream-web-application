import type { NextApiRequest, NextApiResponse } from "next";
import { db } from "@/mock-server/store";

export default function handler(req: NextApiRequest, res: NextApiResponse) {
	if (req.method !== "POST") {
		res.setHeader("Allow", ["POST"]);
		return res.status(405).json({ detail: `Method ${req.method} Not Allowed` });
	}

	const { email, password } = req.body || {};

	if (!email || !password) {
		return res.status(400).json({ detail: "Email and password are required." });
	}

	const normalizedEmail = String(email).trim().toLowerCase();
	let user = db.users.findByEmail(normalizedEmail);

	// Cross-domain fallback for demo accounts
	if (!user && normalizedEmail.endsWith("@workstream.io")) {
		user = db.users.findByEmail(
			normalizedEmail.replace("@workstream.io", "@taskflow.io"),
		);
	} else if (!user && normalizedEmail.endsWith("@taskflow.io")) {
		user = db.users.findByEmail(
			normalizedEmail.replace("@taskflow.io", "@workstream.io"),
		);
	}

	if (!user) {
		return res.status(401).json({
			detail:
				"No account found with this email. Please check your credentials.",
		});
	}

	const isExactMatch = user.password === password;
	const isInitialHashedSeed =
		typeof user.password === "string" &&
		user.password.startsWith("hashed_password_") &&
		password === "password123";

	if (!isExactMatch && !isInitialHashedSeed) {
		return res.status(401).json({
			detail: "Incorrect password. Please verify and try again.",
		});
	}

	const accessToken = `mock_at_${user.id}_${Date.now()}`;
	const refreshToken = `mock_rt_${user.id}_${Date.now()}`;

	return res.status(200).json({
		access_token: accessToken,
		refresh_token: refreshToken,
		token_type: "bearer",
		access_token_expires_in: 3600,
		refresh_token_expires_in: 604800,
		user: {
			id: user.id,
			name: user.name,
			email: user.email,
			role: user.role,
			avatar: user.avatar,
		},
	});
}
