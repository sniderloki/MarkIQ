"""Deterministic template-based reel and marketing video generator using Pillow + FFmpeg."""
from pathlib import Path
import shutil
import subprocess
import tempfile

from PIL import Image, ImageDraw, ImageFont

EXPORT_PROFILES: dict[str, dict] = {
    "instagram_reel": {"width": 1080, "height": 1920, "max_duration": 90, "fps": 30, "format": "mp4"},
    "youtube_short": {"width": 1080, "height": 1920, "max_duration": 60, "fps": 30, "format": "mp4"},
    "youtube_landscape": {"width": 1920, "height": 1080, "max_duration": 600, "fps": 30, "format": "mp4"},
    "square": {"width": 1080, "height": 1080, "max_duration": 60, "fps": 30, "format": "mp4"},
}


def find_ffmpeg() -> str | None:
    """Return path to ffmpeg executable if available on PATH or via imageio-ffmpeg."""
    exe = shutil.which("ffmpeg")
    if exe:
        return exe
    try:
        import imageio_ffmpeg  # type: ignore
        return imageio_ffmpeg.get_ffmpeg_exe()
    except Exception:
        return None


def validate_export_profile(profile: str, duration_seconds: int) -> dict:
    spec = EXPORT_PROFILES.get(profile)
    if not spec:
        raise ValueError(f"Unsupported video export profile '{profile}'. Choose one of: {', '.join(EXPORT_PROFILES)}.")
    if duration_seconds < 3 or duration_seconds > spec["max_duration"]:
        raise ValueError(f"Duration for '{profile}' must be between 3 and {spec['max_duration']} seconds.")
    return {**spec, "profile": profile, "duration_seconds": duration_seconds}


def _font(size: int):
    try:
        return ImageFont.truetype("arial.ttf", size)
    except OSError:
        return ImageFont.load_default()


def _render_slide(path: Path, width: int, height: int, heading: str, body: str, footer: str,
                  background_color: str, accent_color: str) -> None:
    img = Image.new("RGB", (width, height), background_color)
    draw = ImageDraw.Draw(img)
    pad = int(width * 0.09)

    draw.rectangle([0, 0, width, max(14, int(height * 0.015))], fill=accent_color)
    draw.text((pad, int(height * 0.14)), heading[:120], font=_font(max(34, int(width * 0.048))), fill="#F5F3EF")
    draw.multiline_text((pad, int(height * 0.34)), body[:450], font=_font(max(24, int(width * 0.032))), fill="#D6D5D0", spacing=12)

    if footer:
        cta_y = int(height * 0.80)
        cta_font = _font(max(24, int(width * 0.03)))
        draw.rounded_rectangle([pad, cta_y, width - pad, cta_y + int(height * 0.08)], radius=14, fill=accent_color)
        draw.text((pad + 28, cta_y + int(height * 0.025)), footer[:60], font=cta_font, fill="#111315")

    img.save(path, format="PNG")


def generate_video(
    destination: Path,
    title: str,
    body: str,
    cta: str = "Learn more",
    profile: str = "instagram_reel",
    duration_seconds: int = 9,
    background_color: str = "#111315",
    accent_color: str = "#FF7548",
) -> dict:
    """Render a 3-slide branded MP4 video from approved copy using Pillow + FFmpeg."""
    spec = validate_export_profile(profile, duration_seconds)
    ffmpeg_bin = find_ffmpeg()
    if not ffmpeg_bin:
        raise RuntimeError("FFmpeg is not installed or available on PATH. Install FFmpeg to render videos.")

    w, h = spec["width"], spec["height"]
    slide_duration = max(1.0, duration_seconds / 3.0)

    destination.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory() as tmpdir:
        tmp = Path(tmpdir)
        slides = [
            (tmp / "slide_1.png", title or "MarkIQ", "Featured campaign highlight", ""),
            (tmp / "slide_2.png", "Key Details", body or title, ""),
            (tmp / "slide_3.png", title or "Take Action", "Tap below or visit us to get started.", cta or "Learn more"),
        ]
        for slide_path, heading, text, footer in slides:
            _render_slide(slide_path, w, h, heading, text, footer, background_color, accent_color)

        concat_file = tmp / "slides.txt"
        lines = []
        for slide_path, *_ in slides:
            lines.append(f"file '{slide_path.as_posix()}'")
            lines.append(f"duration {slide_duration:.2f}")
        lines.append(f"file '{slides[-1][0].as_posix()}'")
        concat_file.write_text("\n".join(lines), encoding="utf-8")

        cmd = [
            ffmpeg_bin,
            "-y",
            "-f", "concat",
            "-safe", "0",
            "-i", str(concat_file),
            "-vf", f"fps={spec['fps']},format=yuv420p",
            "-c:v", "libx264",
            "-movflags", "+faststart",
            str(destination),
        ]
        proc = subprocess.run(cmd, capture_output=True, text=True, timeout=120)
        if proc.returncode != 0 or not destination.exists():
            raise RuntimeError(f"FFmpeg video encoding failed: {proc.stderr[-500:] if proc.stderr else 'unknown error'}")

    return {
        "width": w,
        "height": h,
        "duration_seconds": duration_seconds,
        "fps": spec["fps"],
        "profile": profile,
        "format": spec["format"],
        "bytes": destination.stat().st_size,
    }
