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
	if (!methodGuard(req, res, ["DELETE"])) return;
	res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate");
	const { id } = req.query;

	if (req.method === "DELETE") {
		const token = await getToken({ req, secret });
		if (!token) {
			return res.status(401).json({ error: "Unauthorized: Please log in" });
		}

		if (token.role !== "admin") {
			return res
				.status(403)
				.json({ error: "Only admins can delete task statuses." });
		}

		if (!id || typeof id !== "string") {
			return res.status(400).json({ error: "Status ID is required." });
		}

		const result = db.statuses.delete(id);
		if (!result.success) {
			return res
				.status(400)
				.json({ error: result.error || "Failed to delete status." });
		}

		return res.status(200).json({ success: true });
	}

	res.setHeader("Allow", ["DELETE"]);
	return res.status(405).end(`Method ${req.method} Not Allowed`);
}
