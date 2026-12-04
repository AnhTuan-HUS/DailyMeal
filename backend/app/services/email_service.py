import asyncio
from email.message import EmailMessage
import smtplib

from app.core.config import settings


def _send_email_sync(
    to_email: str, subject: str, body_text: str, body_html: str | None = None
) -> None:
    """Gửi email đồng bộ qua SMTPS (cổng 465)."""
    if not settings.SMTP_USER or not settings.SMTP_PASSWORD:
        raise RuntimeError("Chưa cấu hình SMTP_USER hoặc SMTP_PASSWORD")

    msg = EmailMessage()
    msg["Subject"] = subject
    msg["From"] = f"DailyMeal <{settings.SMTP_USER}>"
    msg["To"] = to_email
    msg.set_content(body_text)
    if body_html:
        msg.add_alternative(body_html, subtype="html")

    with smtplib.SMTP_SSL(settings.SMTP_HOST, settings.SMTP_PORT, timeout=10) as server:
        server.login(settings.SMTP_USER, settings.SMTP_PASSWORD)
        server.send_message(msg)


async def send_otp_email(to_email: str, otp: str) -> None:
    """Gửi mã OTP đặt lại mật khẩu tới email người dùng (không block event loop)."""
    subject = "DailyMeal - Mã xác thực đặt lại mật khẩu"
    body_text = (
        f"Xin chào,\n\n"
        f"Mã OTP đặt lại mật khẩu của bạn là: {otp}\n"
        f"Mã có hiệu lực trong 1 phút. Tuyệt đối không chia sẻ mã này cho người khác.\n\n"
        f"Trân trọng,\nĐội ngũ DailyMeal"
    )
    body_html = f"""
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Helvetica, Arial, sans-serif; background: #f6f8fa; padding: 32px 16px;">
        <div style="max-width: 480px; margin: 0 auto;">
            <div style="background: #ffffff; border: 1px solid #d0d7de; border-radius: 6px; padding: 24px; text-align: center;">
                <h2 style="color: #1f2328; font-size: 20px; font-weight: 600; margin: 0 0 12px 0;">
                    Đặt lại mật khẩu DailyMeal
                </h2>
                <p style="color: #57606a; font-size: 14px; line-height: 1.5; margin: 0 0 20px 0;">
                    Vui lòng sử dụng mã xác thực dưới đây để hoàn tất đặt lại mật khẩu:
                </p>
                <div style="background: #f6f8fa; border: 1px solid #d0d7de; border-radius: 6px; padding: 14px; margin: 0 0 20px 0;">
                    <strong style="font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 28px; letter-spacing: 6px; color: #1f2328;">{otp}</strong>
                </div>
                <p style="color: #57606a; font-size: 12px; line-height: 1.5; margin: 0;">
                    Mã có hiệu lực trong <strong>1 phút</strong>. Nếu bạn không yêu cầu đặt lại mật khẩu, vui lòng bỏ qua email này.
                </p>
            </div>
        </div>
    </div>
    """
    await asyncio.to_thread(_send_email_sync, to_email, subject, body_text, body_html)
