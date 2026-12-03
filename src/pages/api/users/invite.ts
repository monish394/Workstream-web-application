import type { NextApiRequest, NextApiResponse } from "next";
import usersHandler from "./index";

export default async function handler(
	req: NextApiRequest,
	res: NextApiResponse,
) {
	return usersHandler(req, res);
}
