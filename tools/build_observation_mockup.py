from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter


ROOT = Path(__file__).resolve().parents[1]
MEDIA = ROOT / "app" / "media"
BACKGROUND = MEDIA / "transitions" / "transition03-observation-deck.png"
AVATARS = MEDIA / "avatar-fullbody-poses" / "observation"
OUTPUT = MEDIA / "reviews" / "observation-deck-avatar-mockup.png"


def fitted_avatar(name: str, height: int) -> Image.Image:
    image = Image.open(AVATARS / f"{name}.png").convert("RGBA")
    alpha = image.getchannel("A")
    box = alpha.getbbox()
    if box:
        image = image.crop(box)
    width = round(image.width * height / image.height)
    return image.resize((width, height), Image.Resampling.LANCZOS)


def place(canvas: Image.Image, name: str, center_x: int, baseline: int, height: int) -> None:
    avatar = fitted_avatar(name, height)
    x = round(center_x - avatar.width / 2)
    y = baseline - avatar.height

    shadow = Image.new("RGBA", canvas.size)
    draw = ImageDraw.Draw(shadow)
    radius_x = max(38, avatar.width // 5)
    draw.ellipse(
        (center_x - radius_x, baseline - 16, center_x + radius_x, baseline + 12),
        fill=(0, 0, 0, 105),
    )
    canvas.alpha_composite(shadow.filter(ImageFilter.GaussianBlur(10)))
    canvas.alpha_composite(avatar, (x, y))


def main() -> None:
    scene = Image.open(BACKGROUND).convert("RGBA")

    back_row = ["jake01", "tim01", "lauren01", "gaylynn01", "hazel01"]
    front_row = ["jake02", "tim02", "lauren02", "gaylynn02", "hazel02"]

    for name, x in zip(back_row, (180, 505, 836, 1167, 1492)):
        place(scene, name, x, 865, 590)
    for name, x in zip(front_row, (125, 480, 836, 1192, 1547)):
        place(scene, name, x, 935, 690)

    OUTPUT.parent.mkdir(parents=True, exist_ok=True)
    scene.convert("RGB").save(OUTPUT, quality=94)
    print(OUTPUT)


if __name__ == "__main__":
    main()
