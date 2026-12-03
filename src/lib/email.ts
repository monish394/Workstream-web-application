import nodemailer from "nodemailer";

interface SendInviteEmailParams {
	to: string;
	name: string;
	inviteUrl: string;
	inviterName?: string;
}

// Create reusable SMTP Transporter with connection pooling & timeouts
function createTransporter(portOverride?: number) {
	const host = process.env.BREVO_SMTP_HOST || "smtp-relay.brevo.com";
	const port = portOverride || Number(process.env.BREVO_SMTP_PORT) || 587;
	const user = process.env.BREVO_SMTP_USER || "a48451001@smtp-brevo.com";
	const pass = process.env.BREVO_SMTP_KEY || process.env.EMAIL_PASS;

	if (!pass) {
		throw new Error("BREVO_SMTP_KEY or EMAIL_PASS must be configured");
	}

	return nodemailer.createTransport({
		host,
		port,
		secure: port === 465,
		auth: {
			user,
			pass,
		},
		tls: {
			rejectUnauthorized: false,
		},
		pool: true,
		maxConnections: 3,
		connectionTimeout: 10000,
		greetingTimeout: 10000,
		socketTimeout: 15000,
	});
}

let cachedTransporter: nodemailer.Transporter | null = null;

function getTransporter(portOverride?: number) {
	if (portOverride) {
		return createTransporter(portOverride);
	}
	if (!cachedTransporter) {
		cachedTransporter = createTransporter();
	}
	return cachedTransporter;
}

function buildInviteHtml({
	name,
	inviteUrl,
	inviterName = "Admin",
}: {
	name: string;
	inviteUrl: string;
	inviterName?: string;
}): string {
	return `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>You're invited to WorkStream</title>
  <style>
    body {
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;
      background-color: #f1f5f9;
      margin: 0;
      padding: 40px 20px;
      color: #334155;
    }
    .card {
      max-width: 520px;
      margin: 0 auto;
      background: #ffffff;
      border: 1px solid #e2e8f0;
      border-radius: 16px;
      overflow: hidden;
      box-shadow: 0 10px 25px -5px rgba(0, 0, 0, 0.05), 0 8px 10px -6px rgba(0, 0, 0, 0.02);
    }
    .header {
      background: linear-gradient(135deg, #3b82f6 0%, #6366f1 50%, #8b5cf6 100%);
      padding: 36px 32px;
      text-align: center;
    }
    .header h1 {
      margin: 0;
      font-size: 26px;
      font-weight: 800;
      color: #ffffff;
      letter-spacing: -0.5px;
    }
    .header p {
      margin: 8px 0 0 0;
      color: rgba(255, 255, 255, 0.9);
      font-size: 14px;
    }
    .content {
      padding: 36px 32px;
    }
    .greeting {
      font-size: 18px;
      font-weight: 700;
      color: #0f172a;
      margin-bottom: 12px;
    }
    .message {
      font-size: 15px;
      line-height: 1.6;
      color: #475569;
      margin-bottom: 28px;
    }
    .btn-container {
      text-align: center;
      margin: 32px 0 24px;
    }
    .btn {
      display: inline-block;
      background: linear-gradient(135deg, #3b82f6 0%, #4f46e5 100%);
      color: #ffffff !important;
      text-decoration: none;
      font-weight: 600;
      font-size: 15px;
      padding: 14px 32px;
      border-radius: 10px;
      box-shadow: 0 4px 14px 0 rgba(79, 70, 229, 0.35);
    }
    .direct-link-box {
      background: #f8fafc;
      border: 1px solid #e2e8f0;
      border-radius: 10px;
      padding: 14px 16px;
      margin-top: 24px;
      font-size: 12.5px;
      color: #64748b;
      word-break: break-all;
    }
    .footer {
      border-top: 1px solid #f1f5f9;
      padding: 20px 32px;
      background: #f8fafc;
      text-align: center;
      font-size: 12px;
      color: #94a3b8;
    }
    .badge {
      display: inline-block;
      background: #eff6ff;
      color: #2563eb;
      border: 1px solid #bfdbfe;
      padding: 4px 12px;
      border-radius: 20px;
      font-size: 12px;
      font-weight: 600;
      margin-bottom: 16px;
    }
  </style>
</head>
<body>
  <div class="card">
    <div class="header">
      <h1>⚡ WorkStream</h1>
      <p>Modern Project & Team Collaboration</p>
    </div>
    <div class="content">
      <div class="badge">Team Invitation</div>
      <div class="greeting">Hi ${name},</div>
      <div class="message">
        <strong>${inviterName}</strong> has invited you to join the team workspace on <strong>WorkStream</strong>. 
        Click the button below to set up your password and get started.
      </div>

      <div class="btn-container">
        <a href="${inviteUrl}" target="_blank" class="btn" data-no-tracking="true" data-brevo-no-tracking="true" data-track="false">
          Accept Invitation & Set Password →
        </a>
      </div>

      <div class="direct-link-box">
        <strong style="color: #0f172a; font-size: 13px;">Direct Web Link:</strong><br />
        <span style="color: #64748b; font-size: 12px;">Open in any browser to activate:</span><br />
        <a href="${inviteUrl}" style="color: #2563eb; text-decoration: underline; font-weight: 500;" data-no-tracking="true" data-brevo-no-tracking="true" data-track="false">${inviteUrl}</a>
      </div>
    </div>
    <div class="footer">
      If you did not expect this invitation, please ignore this email.
      <br />&copy; ${new Date().getFullYear()} WorkStream. All rights reserved.
    </div>
  </div>
</body>
</html>
`;
}

/**
 * Send member invitation email with connection resilience
 */
export async function sendInviteEmail({
	to,
	name,
	inviteUrl,
	inviterName,
}: SendInviteEmailParams): Promise<{
	success: boolean;
	messageId?: string;
	error?: string;
}> {
	const cleanInviteUrl = inviteUrl.trim().replace(/\s+/g, "");
	const from =
		process.env.EMAIL_FROM ||
		`"WorkStream" <${process.env.BREVO_SENDER_EMAIL || "monish123ar@gmail.com"}>`;

	const mailOptions = {
		from,
		to: `"${name}" <${to}>`,
		subject: "⚡ You're invited to join WorkStream - Set up your account",
		html: buildInviteHtml({ name, inviteUrl: cleanInviteUrl, inviterName }),
		text: `Hi ${name},\n\nYou have been invited to join WorkStream by ${inviterName || "Admin"}.\n\nPlease open this link to accept the invitation and set your password:\n${cleanInviteUrl}\n\nThis link is valid for 48 hours.\n\n- The WorkStream Team`,
		headers: {
			"X-Mailin-Track-Links": "0",
			"X-Mailin-Click-Tracking": "0",
			"X-SIB-Track-Links": "0",
			"X-Brevo-Track-Clicks": "0",
			"X-Brevo-Tracking": "0",
			"X-Mailin-Tag": "transactional-invite",
		},
	};

	// Attempt 1: Default port (587)
	try {
		const transporter = getTransporter();
		const info = await transporter.sendMail(mailOptions);
		console.log(
			`[Email] Invite email sent successfully to ${to}. MessageId: ${info.messageId}`,
		);
		return { success: true, messageId: info.messageId };
	} catch (primaryError: unknown) {
		const err1 = primaryError as { message?: string };
		console.warn(
			`[Email] Port 587 attempt failed (${err1?.message}). Retrying on fallback port 2525...`,
		);

		// Attempt 2: Fallback port (2525) in case 587 is throttled by ISP
		try {
			const fallbackTransporter = getTransporter(2525);
			const fallbackInfo = await fallbackTransporter.sendMail(mailOptions);
			console.log(
				`[Email] Fallback delivery successful to ${to}. MessageId: ${fallbackInfo.messageId}`,
			);
			return { success: true, messageId: fallbackInfo.messageId };
		} catch (fallbackError: unknown) {
			const err2 = fallbackError as { message?: string };
			console.error(
				`[Email] All delivery attempts failed for ${to}:`,
				err2?.message,
			);
			return {
				success: false,
				error: err2?.message || "Email delivery failed",
			};
		}
	}
}
