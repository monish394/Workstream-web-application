import type { NextApiRequest, NextApiResponse } from "next";
import activitiesHandler from "./index";

export default async function handler(
	req: NextApiRequest,
	res: NextApiResponse,
) {
	return activitiesHandler(req, res);
}
