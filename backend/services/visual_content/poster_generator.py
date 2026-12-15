from pathlib import Path
from PIL import Image, ImageDraw, ImageFont


def generate_poster(output: Path, headline: str, description: str = "", cta: str = "Learn more",
                    size: tuple[int, int] = (1080, 1350), background: str = "#111315",
                    accent: str = "#FF7548", logo_path: Path | None = None, image_path: Path | None = None) -> dict:
    width, height = size
    canvas = Image.new("RGB", size, background)
    draw = ImageDraw.Draw(canvas)
    try:
        font_head = ImageFont.truetype("arial.ttf", max(40, width // 13))
        font_body = ImageFont.truetype("arial.ttf", max(22, width // 34))
    except OSError:
        font_head, font_body = ImageFont.load_default(), ImageFont.load_default()
    margin = width // 12
    if image_path and image_path.exists():
        photo = Image.open(image_path).convert("RGB")
        photo.thumbnail((width - margin * 2, height // 2))
        canvas.paste(photo, ((width-photo.width)//2, height//8))
    y = height * 2 // 3 if image_path else height // 4
    draw.rounded_rectangle((margin, y, width-margin, y+12), radius=6, fill=accent)
    draw.text((margin, y+40), headline[:180], fill="#F5F3EF", font=font_head)
    draw.multiline_text((margin, y+height//7), description[:500], fill="#D8D8D8", font=font_body, spacing=12)
    cta_y = height - margin * 2
    draw.rounded_rectangle((margin, cta_y-20, width-margin, cta_y+65), radius=20, fill=accent)
    draw.text((margin+25, cta_y), cta[:80], fill="#111315", font=font_body)
    if logo_path and logo_path.exists():
        logo = Image.open(logo_path).convert("RGBA")
        logo.thumbnail((width//5, height//12))
        canvas.paste(logo, (width-margin-logo.width, margin), logo)
    output.parent.mkdir(parents=True, exist_ok=True)
    canvas.save(output, format="PNG", optimize=True)
    return {"path": str(output), "width": width, "height": height, "format": "PNG"}
