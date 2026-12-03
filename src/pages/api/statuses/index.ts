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
	if (!methodGuard(req, res, ["GET", "POST"])) return;
	res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate");

	if (req.method === "GET") {
		const statuses = db.statuses.findAll();
		return res.status(200).json(statuses);
	}

	if (req.method === "POST") {
		const token = await getToken({ req, secret });
		if (!token) {
			return res.status(401).json({ error: "Unauthorized: Please log in" });
		}

		if (token.role !== "admin") {
			return res
				.status(403)
				.json({ error: "Only admins can add task statuses." });
		}

		const { label, color } = req.body;
		if (!label || typeof label !== "string" || !label.trim()) {
			return res.status(400).json({ error: "Status label is required." });
		}

		const existing = db.statuses.findAll();
		if (existing.length >= 5) {
			return res
				.status(400)
				.json({ error: "Maximum limit of 5 task statuses reached." });
		}

		try {
			const created = db.statuses.create({ label: label.trim(), color });
			return res.status(201).json(created);
		} catch (error: unknown) {
			const msg =
				error instanceof Error ? error.message : "Failed to create status";
			return res.status(400).json({ error: msg });
		}
	}

	res.setHeader("Allow", ["GET", "POST"]);
	return res.status(405).end(`Method ${req.method} Not Allowed`);
}
