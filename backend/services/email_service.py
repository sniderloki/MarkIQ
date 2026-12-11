import os
import smtplib
from email.message import EmailMessage


def send_password_reset_email(to_email: str, token: str) -> None:
    host = os.getenv("SMTP_HOST")
    if not host:
        # Development mode: never return reset tokens from the API response.
        # Configure SMTP to deliver the token to the user.
        print(f"[DEV ONLY] Password reset token for {to_email}: {token}")
        return
    message = EmailMessage()
    message["Subject"] = "Reset your MarkIQ password"
    message["From"] = os.getenv("SMTP_FROM", os.getenv("SMTP_USER", ""))
    message["To"] = to_email
    frontend_url = os.getenv("FRONTEND_URL", "http://localhost:5173")
    message.set_content(
        f"Use this one-time link to reset your MarkIQ password: "
        f"{frontend_url}/reset-password?token={token}\n"
        "If you did not request this, ignore this email."
    )
    with smtplib.SMTP(host, int(os.getenv("SMTP_PORT", "587")), timeout=15) as server:
        server.starttls()
        user = os.getenv("SMTP_USER")
        password = os.getenv("SMTP_PASSWORD")
        if user and password:
            server.login(user, password)
        server.send_message(message)
