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
	// 1. Method Guard (405 Method Not Allowed)
	if (!methodGuard(req, res, ["GET", "POST"])) return;

	// 2. NextAuth Session Token Guard (from Cookie or Bearer header)
	const token = await getToken({ req, secret });
	if (!token) {
		return res.status(401).json({
			error: "Unauthorized",
			message:
				"Authentication required. Please pass session token in cookies or Bearer header.",
		});
	}

	// 3. GET /api/projects (allowed for both admin and member)
	if (req.method === "GET") {
		const includeDeleted = req.query.includeDeleted === "true";
		const projects = db.projects
			.findAll()
			.filter((project) => includeDeleted || !project.isDeleted);
		return res.status(200).json(projects);
	}

	// 4. POST /api/projects (admin only)
	if (req.method === "POST") {
		if (token.role !== "admin") {
			return res.status(403).json({
				error: "Forbidden",
				message: "Admin privileges required to create projects.",
			});
		}

		const { name, description, status, memberIds, createdBy } = req.body;
		if (!name) {
			return res.status(400).json({ error: "Project name is required" });
		}
		const newProject = db.projects.create({
			name,
			description: description || "",
			status: status || "active",
			memberIds: memberIds || [(token.id as string) || "usr-1"],
			createdBy: createdBy || (token.id as string) || "usr-1",
		});

		return res.status(201).json(newProject);
	}
}
