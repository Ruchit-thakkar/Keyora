import os
from PIL import Image

SRC = r"C:\Users\RUCHIT\.gemini\antigravity\brain\ed18ed46-7107-4b4b-b17e-8236597c956c\.user_uploaded\media_1795364254613_2e568086.jpg"
PUB = r"c:\Users\RUCHIT\OneDrive\Desktop\projects\KEYORA\public"

def main():
    os.makedirs(PUB, exist_ok=True)
    img = Image.open(SRC).convert("RGBA")
    w, h = img.size

    # 1. Main logo.png (high resolution)
    img.save(os.path.join(PUB, "logo.png"), "PNG", optimize=True)
    print("Saved logo.png")

    # 2. icon-512.png
    i512 = img.resize((512, 512), Image.Resampling.LANCZOS)
    i512.save(os.path.join(PUB, "icon-512.png"), "PNG", optimize=True)
    print("Saved icon-512.png")

    # 3. icon-192.png
    i192 = img.resize((192, 192), Image.Resampling.LANCZOS)
    i192.save(os.path.join(PUB, "icon-192.png"), "PNG", optimize=True)
    print("Saved icon-192.png")

    # 4. apple-touch-icon.png (180x180)
    i180 = img.resize((180, 180), Image.Resampling.LANCZOS)
    i180.save(os.path.join(PUB, "apple-touch-icon.png"), "PNG", optimize=True)
    print("Saved apple-touch-icon.png")

    # 5. Maskable icons (padded for Android launcher safe zones)
    # 80% size centered on black background
    maskable_canvas = Image.new("RGBA", (w, h), (0, 0, 0, 255))
    scale_factor = 0.8
    new_w, new_h = int(w * scale_factor), int(h * scale_factor)
    scaled_img = img.resize((new_w, new_h), Image.Resampling.LANCZOS)
    paste_x = (w - new_w) // 2
    paste_y = (h - new_h) // 2
    maskable_canvas.paste(scaled_img, (paste_x, paste_y), scaled_img)

    m512 = maskable_canvas.resize((512, 512), Image.Resampling.LANCZOS)
    m512.save(os.path.join(PUB, "icon-maskable-512.png"), "PNG", optimize=True)
    print("Saved icon-maskable-512.png")

    m192 = maskable_canvas.resize((192, 192), Image.Resampling.LANCZOS)
    m192.save(os.path.join(PUB, "icon-maskable-192.png"), "PNG", optimize=True)
    print("Saved icon-maskable-192.png")

    # 6. Favicon PNGs
    i32 = img.resize((32, 32), Image.Resampling.LANCZOS)
    i32.save(os.path.join(PUB, "favicon-32x32.png"), "PNG", optimize=True)
    
    i16 = img.resize((16, 16), Image.Resampling.LANCZOS)
    i16.save(os.path.join(PUB, "favicon-16x16.png"), "PNG", optimize=True)
    print("Saved favicon PNGs")

    # 7. favicon.ico (multi-resolution ICO)
    img_rgb = img.convert("RGBA")
    ico_sizes = [(16, 16), (32, 32), (48, 48), (64, 64)]
    img_rgb.save(os.path.join(PUB, "favicon.ico"), format="ICO", sizes=ico_sizes)
    print("Saved favicon.ico")

if __name__ == "__main__":
    main()
