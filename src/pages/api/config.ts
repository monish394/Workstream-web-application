import type { NextApiRequest, NextApiResponse } from "next";

export default function handler(req: NextApiRequest, res: NextApiResponse) {
	const apiUrl =
		process.env.NEXT_PUBLIC_API_URL?.trim().replace(/\/$/, "") ||
		"http://localhost:4000/task_management/api/v1";
	return res.status(200).json({ apiUrl });
}
