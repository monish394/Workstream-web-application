import type { NextApiRequest, NextApiResponse } from "next";
import { methodGuard } from "@/lib/methodGuard";
import { step1Schema } from "@/validations/multistep";

export default function handler(req: NextApiRequest, res: NextApiResponse) {
	if (!methodGuard(req, res, ["POST"])) return;
	const payload = req.body.data || req.body.values || req.body;
	const result = step1Schema.safeParse(payload);

	if (!result.success) {
		return res.status(400).json({
			valid: false,
			step: 1,
			errors: result.error.flatten().fieldErrors,
		});
	}

	return res.status(200).json({
		valid: true,
		step: 1,
		data: result.data,
		message: "Step 1 validated successfully",
	});
}
