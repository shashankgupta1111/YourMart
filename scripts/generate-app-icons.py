#!/usr/bin/env python3
"""
Generate polished, high-resolution app icons for YourMart Customer, Vendor, and Partner apps.
Generates:
1. Full iOS AppIcon suite in Images.xcassets/AppIcon.appiconset:
   - 20x20 @2x (40x40), @3x (60x60)
   - 29x29 @2x (58x58), @3x (87x87)
   - 40x40 @2x (80x80), @3x (120x120)
   - 60x60 @2x (120x120), @3x (180x180)
   - 1024x1024 App Store icon
2. Android mipmaps:
   - mdpi (48x48)
   - hdpi (72x72)
   - xhdpi (96x96)
   - xxhdpi (144x144)
   - xxxhdpi (192x192)
"""

import os
import zlib
import struct
import math
import json

def write_png(width, height, get_pixel, filepath):
    raw_data = bytearray()
    for y in range(height):
        raw_data.append(0) # filter type 0
        for x in range(width):
            r, g, b, a = get_pixel(x, y)
            raw_data.extend((r, g, b, a))
    
    compressed = zlib.compress(bytes(raw_data), 6)
    png = bytearray(b'\x89PNG\r\n\x1a\n')
    
    ihdr_data = struct.pack('>IIBBBBB', width, height, 8, 6, 0, 0, 0)
    png.extend(struct.pack('>I', len(ihdr_data)))
    png.extend(b'IHDR')
    png.extend(ihdr_data)
    png.extend(struct.pack('>I', zlib.crc32(b'IHDR' + ihdr_data)))
    
    png.extend(struct.pack('>I', len(compressed)))
    png.extend(b'IDAT')
    png.extend(compressed)
    png.extend(struct.pack('>I', zlib.crc32(b'IDAT' + compressed)))
    
    png.extend(struct.pack('>I', 0))
    png.extend(b'IEND')
    png.extend(struct.pack('>I', zlib.crc32(b'IEND')))
    
    os.makedirs(os.path.dirname(filepath), exist_ok=True)
    with open(filepath, 'wb') as f:
        f.write(png)

def clamp(v, min_v=0, max_v=255):
    return max(min_v, min(max_v, int(v)))

def blend(c1, c2, factor):
    """Linearly interpolate between color c1 and c2 by factor 0..1"""
    return (
        clamp(c1[0] + (c2[0] - c1[0]) * factor),
        clamp(c1[1] + (c2[1] - c1[1]) * factor),
        clamp(c1[2] + (c2[2] - c1[2]) * factor),
        clamp(c1[3] + (c2[3] - c1[3]) * factor) if len(c1) > 3 and len(c2) > 3 else 255
    )

# ----------------- CUSTOMER APP ICON (YourMart) -----------------
# Rich Emerald (#064e3b -> #10b981) with crisp shopping bag and spark
def make_customer_icon(w, h):
    def get_pixel(x, y):
        diag = (x + y) / float(w + h)
        bg = blend((6, 78, 59, 255), (16, 185, 129, 255), diag)
        
        nx = (x - w / 2.0) / (w / 2.0)
        ny = (y - h / 2.0) / (h / 2.0)
        
        # Subtle glowing radial highlight at top-left
        glow_dist = math.sqrt((nx + 0.4)**2 + (ny + 0.4)**2)
        if glow_dist < 0.9:
            glow_factor = (0.9 - glow_dist) / 0.9 * 0.18
            bg = blend(bg, (255, 255, 255, 255), glow_factor)

        # Bag Handle: thick curved arc
        dist_handle = math.sqrt(nx * nx + (ny - (-0.12)) * (ny - (-0.12)))
        if 0.18 <= dist_handle <= 0.27 and ny <= -0.12:
            return (255, 255, 255, 255)

        # Bag Body: trapezoid with rounded bottom
        if -0.12 <= ny <= 0.52:
            progress = (ny - (-0.12)) / 0.64
            half_w = 0.42 + progress * 0.08
            if abs(nx) <= half_w:
                # Golden flash / spark in the center of the bag
                # Spark coordinates around center (0, 0.20)
                snx = abs(nx)
                sny = abs(ny - 0.20)
                if (snx + sny) <= 0.16:
                    return (245, 158, 11, 255) # Golden amber star
                return (255, 255, 255, 255)
        
        return bg

    return get_pixel

# ----------------- VENDOR APP ICON (YourMart Vendor) -----------------
# Deep Indigo & Royal Slate (#1e1b4b -> #4338ca) with storefront canopy & golden beam
def make_vendor_icon(w, h):
    def get_pixel(x, y):
        diag = (x + y) / float(w + h)
        bg = blend((30, 27, 75, 255), (67, 56, 202, 255), diag)
        
        nx = (x - w / 2.0) / (w / 2.0)
        ny = (y - h / 2.0) / (h / 2.0)
        
        glow_dist = math.sqrt((nx + 0.4)**2 + (ny + 0.4)**2)
        if glow_dist < 0.9:
            glow_factor = (0.9 - glow_dist) / 0.9 * 0.18
            bg = blend(bg, (255, 255, 255, 255), glow_factor)

        # Storefront Roof Canopy: triangle / polygon
        if -0.45 <= ny <= -0.20:
            roof_w = (ny - (-0.45)) / 0.25 * 0.60
            if abs(nx) <= roof_w:
                return (255, 255, 255, 255)
                
        # Canopy horizontal beam
        if -0.22 <= ny <= -0.14 and abs(nx) <= 0.62:
            return (245, 158, 11, 255) # Warm golden accent strip
            
        # Store Pillars and Base
        if -0.14 <= ny <= 0.45:
            # Left pillar, center door, right pillar
            if (abs(nx - (-0.42)) <= 0.08) or (abs(nx - 0.42) <= 0.08):
                return (255, 255, 255, 255)
            # Center shop counter & display
            if abs(nx) <= 0.24 and 0.0 <= ny <= 0.45:
                return (255, 255, 255, 255)
                
        # Base Foundation
        if 0.42 <= ny <= 0.52 and abs(nx) <= 0.64:
            return (255, 255, 255, 255)
            
        return bg

    return get_pixel

# ----------------- DELIVERY PARTNER ICON (YourMart Partner) -----------------
# Vibrant Teal & Amber (#0f766e -> #059669) with speed lightning / transit badge
def make_delivery_icon(w, h):
    def get_pixel(x, y):
        diag = (x + y) / float(w + h)
        bg = blend((15, 118, 110, 255), (5, 150, 105, 255), diag)
        
        nx = (x - w / 2.0) / (w / 2.0)
        ny = (y - h / 2.0) / (h / 2.0)
        
        glow_dist = math.sqrt((nx + 0.4)**2 + (ny + 0.4)**2)
        if glow_dist < 0.9:
            glow_factor = (0.9 - glow_dist) / 0.9 * 0.18
            bg = blend(bg, (255, 255, 255, 255), glow_factor)

        # Central circular badge with bright golden amber
        dist_badge = math.sqrt(nx * nx + ny * ny)
        if dist_badge <= 0.58:
            # Electric lightning bolt inside
            in_bolt = False
            # Upper slash
            if -0.38 <= ny <= 0.05 and abs(nx - (-0.05 + (ny + 0.38) * 0.7)) <= 0.13:
                in_bolt = True
            # Lower slash
            if -0.05 <= ny <= 0.40 and abs(nx - (-0.12 + (ny + 0.05) * 0.6)) <= 0.13:
                in_bolt = True
                
            if in_bolt:
                return (255, 255, 255, 255)
            else:
                return (245, 158, 11, 255) # Amber disc
                
        # Outer motion accent ring
        if 0.64 <= dist_badge <= 0.70 and nx > 0:
            return (255, 255, 255, 255)
            
        return bg

    return get_pixel

def main():
    root = "/Users/shashankgupta/Documents/Projects/YourMart"
    
    apps = [
        {
            "name": "customer-app",
            "generator": make_customer_icon,
        },
        {
            "name": "vendor-app",
            "generator": make_vendor_icon,
        },
        {
            "name": "delivery-app",
            "generator": make_delivery_icon,
        }
    ]

    ios_sizes = [
        {"size": 40, "name": "icon-40.png"},
        {"size": 58, "name": "icon-58.png"},
        {"size": 60, "name": "icon-60.png"},
        {"size": 80, "name": "icon-80.png"},
        {"size": 87, "name": "icon-87.png"},
        {"size": 120, "name": "icon-120.png"},
        {"size": 180, "name": "icon-180.png"},
        {"size": 1024, "name": "icon-1024.png"},
    ]

    contents_json_obj = {
        "images": [
            {"filename": "icon-40.png", "idiom": "iphone", "scale": "2x", "size": "20x20"},
            {"filename": "icon-60.png", "idiom": "iphone", "scale": "3x", "size": "20x20"},
            {"filename": "icon-58.png", "idiom": "iphone", "scale": "2x", "size": "29x29"},
            {"filename": "icon-87.png", "idiom": "iphone", "scale": "3x", "size": "29x29"},
            {"filename": "icon-80.png", "idiom": "iphone", "scale": "2x", "size": "40x40"},
            {"filename": "icon-120.png", "idiom": "iphone", "scale": "3x", "size": "40x40"},
            {"filename": "icon-120.png", "idiom": "iphone", "scale": "2x", "size": "60x60"},
            {"filename": "icon-180.png", "idiom": "iphone", "scale": "3x", "size": "60x60"},
            {"filename": "icon-1024.png", "idiom": "ios-marketing", "scale": "1x", "size": "1024x1024"}
        ],
        "info": {
            "author": "xcode",
            "version": 1
        }
    }
    
    for app in apps:
        app_dir = os.path.join(root, "apps", app["name"])
        gen = app["generator"]
        
        # 1. iOS AppIcon set
        ios_icon_dir = os.path.join(app_dir, "ios/HelloWorld/Images.xcassets/AppIcon.appiconset")
        os.makedirs(ios_icon_dir, exist_ok=True)
        for item in ios_sizes:
            filepath = os.path.join(ios_icon_dir, item["name"])
            write_png(item["size"], item["size"], gen(item["size"], item["size"]), filepath)
            print(f"Generated iOS {app['name']} {item['name']} ({item['size']}x{item['size']})")
        
        with open(os.path.join(ios_icon_dir, "Contents.json"), "w") as f:
            json.dump(contents_json_obj, f, indent=2)
            
        # 2. Android mipmaps
        android_res = os.path.join(app_dir, "android/app/src/main/res")
        sizes = {
            "mipmap-mdpi": 48,
            "mipmap-hdpi": 72,
            "mipmap-xhdpi": 96,
            "mipmap-xxhdpi": 144,
            "mipmap-xxxhdpi": 192,
        }
        for folder, sz in sizes.items():
            folder_path = os.path.join(android_res, folder)
            os.makedirs(folder_path, exist_ok=True)
            write_png(sz, sz, gen(sz, sz), os.path.join(folder_path, "ic_launcher.png"))
            write_png(sz, sz, gen(sz, sz), os.path.join(folder_path, "ic_launcher_round.png"))
            print(f"Generated Android {app['name']} {folder} ({sz}x{sz})")

if __name__ == "__main__":
    main()
