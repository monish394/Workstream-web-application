import type { NextApiRequest, NextApiResponse } from "next";
import { methodGuard } from "@/lib/methodGuard";
import { step2Schema } from "@/validations/multistep";

export default function handler(req: NextApiRequest, res: NextApiResponse) {
	if (!methodGuard(req, res, ["POST"])) return;
	const payload = req.body.data || req.body.values || req.body;
	const result = step2Schema.safeParse(payload);

	if (!result.success) {
		return res.status(400).json({
			valid: false,
			step: 2,
			errors: result.error.flatten().fieldErrors,
		});
	}

	return res.status(200).json({
		valid: true,
		step: 2,
		data: result.data,
		message: "Step 2 validated successfully",
	});
}
