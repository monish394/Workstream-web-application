import type { NextApiRequest, NextApiResponse } from "next";
import commentsHandler from "../../comments";

export default async function handler(
	req: NextApiRequest,
	res: NextApiResponse,
) {
	if (req.query.id && !req.query.taskId) {
		req.query.taskId = req.query.id;
	}
	return commentsHandler(req, res);
}
