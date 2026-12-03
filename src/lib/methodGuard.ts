import type { NextApiRequest, NextApiResponse } from "next";

/**
 * Validates request HTTP method.
 * If not allowed, automatically sets 'Allow' header, returns 405, and returns false.
 */
export function methodGuard(
	req: NextApiRequest,
	res: NextApiResponse,
	allowedMethods: string[],
): boolean {
	const method = req.method?.toUpperCase() || "";
	if (!allowedMethods.includes(method)) {
		res.setHeader("Allow", allowedMethods);
		res.status(405).json({ error: `Method ${method} Not Allowed` });
		return false;
	}
	return true;
}
