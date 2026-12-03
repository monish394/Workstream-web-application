import asyncio
import logging
import smtplib
from email.mime.multipart import MIMEMultipart
from email.mime.text import MIMEText
from datetime import datetime

from app.core.config import settings

logger = logging.getLogger("workstream.email")


def build_invite_html(name: str, invite_url: str, inviter_name: str = "Admin") -> str:
    """Generates modern responsive HTML invitation email matching WorkStream design."""
    return f"""<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>You're invited to WorkStream</title>
  <style>
    body {{
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;
      background-color: #f1f5f9;
      margin: 0;
      padding: 40px 20px;
      color: #334155;
    }}
    .card {{
      max-width: 520px;
      margin: 0 auto;
      background: #ffffff;
      border: 1px solid #e2e8f0;
      border-radius: 16px;
      overflow: hidden;
      box-shadow: 0 10px 25px -5px rgba(0, 0, 0, 0.05), 0 8px 10px -6px rgba(0, 0, 0, 0.02);
    }}
    .header {{
      background: linear-gradient(135deg, #3b82f6 0%, #6366f1 50%, #8b5cf6 100%);
      padding: 36px 32px;
      text-align: center;
    }}
    .header h1 {{
      margin: 0;
      font-size: 26px;
      font-weight: 800;
      color: #ffffff;
      letter-spacing: -0.5px;
    }}
    .header p {{
      margin: 8px 0 0 0;
      color: rgba(255, 255, 255, 0.9);
      font-size: 14px;
    }}
    .content {{
      padding: 36px 32px;
    }}
    .greeting {{
      font-size: 18px;
      font-weight: 700;
      color: #0f172a;
      margin-bottom: 12px;
    }}
    .message {{
      font-size: 15px;
      line-height: 1.6;
      color: #475569;
      margin-bottom: 28px;
    }}
    .btn-container {{
      text-align: center;
      margin: 32px 0 24px;
    }}
    .btn {{
      display: inline-block;
      background: linear-gradient(135deg, #3b82f6 0%, #4f46e5 100%);
      color: #ffffff !important;
      text-decoration: none;
      font-weight: 600;
      font-size: 15px;
      padding: 14px 32px;
      border-radius: 10px;
      box-shadow: 0 4px 14px 0 rgba(79, 70, 229, 0.35);
    }}
    .direct-link-box {{
      background: #f8fafc;
      border: 1px solid #e2e8f0;
      border-radius: 10px;
      padding: 14px 16px;
      margin-top: 24px;
      font-size: 12.5px;
      color: #64748b;
      word-break: break-all;
    }}
    .footer {{
      border-top: 1px solid #f1f5f9;
      padding: 20px 32px;
      background: #f8fafc;
      text-align: center;
      font-size: 12px;
      color: #94a3b8;
    }}
    .badge {{
      display: inline-block;
      background: #eff6ff;
      color: #2563eb;
      border: 1px solid #bfdbfe;
      padding: 4px 12px;
      border-radius: 20px;
      font-size: 12px;
      font-weight: 600;
      margin-bottom: 16px;
    }}
  </style>
</head>
<body>
  <div class="card">
    <div class="header">
      <h1>WorkStream</h1>
      <p>Modern Project & Team Collaboration</p>
    </div>
    <div class="content">
      <div class="badge">Team Invitation</div>
      <div class="greeting">Hi {name},</div>
      <div class="message">
        <strong>{inviter_name}</strong> has invited you to join the team workspace on <strong>WorkStream</strong>. 
        Click the button below to set up your password and get started.
      </div>

      <div class="btn-container">
        <a href="{invite_url}" target="_blank" class="btn">
          Accept Invitation & Set Password ->
        </a>
      </div>

      <div class="direct-link-box">
        <strong style="color: #0f172a; font-size: 13px;">Direct Web Link:</strong><br />
        <span style="color: #64748b; font-size: 12px;">Open in any browser to activate:</span><br />
        <a href="{invite_url}" style="color: #2563eb; text-decoration: underline; font-weight: 500;">{invite_url}</a>
      </div>
    </div>
    <div class="footer">
      If you did not expect this invitation, please ignore this email.<br />
      &copy; {datetime.now().year} WorkStream. All rights reserved.
    </div>
  </div>
</body>
</html>
"""


def _send_smtp_sync(to_email: str, to_name: str, invite_url: str, inviter_name: str, port: int) -> bool:
    """Synchronous SMTP delivery helper with TLS."""
    try:
        msg = MIMEMultipart("alternative")
        msg["Subject"] = "You're invited to join WorkStream - Set up your account"
        msg["From"] = f'"WorkStream" <{settings.BREVO_SENDER_EMAIL}>'
        msg["To"] = f'"{to_name}" <{to_email}>'

        text_content = (
            f"Hi {to_name},\n\n"
            f"You have been invited to join WorkStream by {inviter_name}.\n\n"
            f"Please open this link to accept the invitation and set your password:\n{invite_url}\n\n"
            f"This link is valid for 48 hours.\n\n"
            f"- The WorkStream Team"
        )
        html_content = build_invite_html(to_name, invite_url, inviter_name)

        msg.attach(MIMEText(text_content, "plain", "utf-8"))
        msg.attach(MIMEText(html_content, "html", "utf-8"))

        server = smtplib.SMTP(settings.BREVO_SMTP_HOST, port, timeout=10)
        server.ehlo()
        server.starttls()
        server.ehlo()
        server.login(settings.BREVO_SMTP_USER, settings.BREVO_SMTP_KEY)
        server.sendmail(settings.BREVO_SENDER_EMAIL, [to_email], msg.as_string())
        server.quit()
        logger.info("Invite email sent successfully to %s via port %d", to_email, port)
        return True
    except Exception as e:
        logger.warning("SMTP delivery attempt to %s on port %d failed: %s", to_email, port, str(e))
        return False


async def send_invite_email(to_email: str, to_name: str, invite_url: str, inviter_name: str = "Admin") -> bool:
    """
    Asynchronously sends member invitation email via Brevo SMTP with fallback port.
    Never blocks or crashes request execution.
    """
    # Attempt 1: primary port (587)
    success = await asyncio.to_thread(
        _send_smtp_sync, to_email, to_name, invite_url, inviter_name, settings.BREVO_SMTP_PORT
    )
    if success:
        return True

    # Attempt 2: fallback port (2525)
    logger.info("Retrying email delivery to %s on fallback port 2525...", to_email)
    success_fallback = await asyncio.to_thread(
        _send_smtp_sync, to_email, to_name, invite_url, inviter_name, 2525
    )
    if not success_fallback:
        logger.info("[DEV INVITE LINK] For %s: %s", to_email, invite_url)
    return success_fallback
