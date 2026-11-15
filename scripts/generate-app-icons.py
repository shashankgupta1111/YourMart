#!/usr/bin/env python3
"""
Generate polished, high-resolution app icons for YourMart Customer, Vendor, and Partner apps.
Generates:
1. iOS 1024x1024 AppIcon in Images.xcassets/AppIcon.appiconset
2. Android mipmaps (mdpi 48, hdpi 72, xhdpi 96, xxhdpi 144, xxxhdpi 192)
"""

import os
import zlib
import struct
import math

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
    print(f"Generated {filepath} ({width}x{height})")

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
# Rich Emerald (#059669 -> #10b981) background with modern shopping bag + lightning mark
def make_customer_icon(w, h):
    def get_pixel(x, y):
        # Diagonal gradient from deep forest (#064e3b) to bright vibrant emerald (#10b981)
        diag = (x + y) / float(w + h)
        bg = blend((6, 78, 59, 255), (16, 185, 129, 255), diag)
        
        # Center coordinates normalized -1.0 to 1.0
        nx = (x - w / 2.0) / (w / 2.0)
        ny = (y - h / 2.0) / (h / 2.0)
        
        # Bag Body: trapezoid with rounded corners
        # ny from -0.15 to 0.55
        # width narrows from 0.52 at bottom to 0.44 at top
        if -0.15 <= ny <= 0.55:
            progress = (ny - (-0.15)) / 0.70
            half_w = 0.44 + progress * 0.08
            if abs(nx) <= half_w:
                # Bag inner white fill
                return (255, 255, 255, 255)
        
        # Bag Handle: thick curved arc
        # ny from -0.42 to -0.15, radius around nx=0, ny=-0.15
        dist_handle = math.sqrt(nx * nx + (ny - (-0.15)) * (ny - (-0.15)))
        if 0.20 <= dist_handle <= 0.28 and ny <= -0.15:
            return (255, 255, 255, 255)
            
        # Subtle glowing radial highlight at top-left
        glow_dist = math.sqrt((nx + 0.5)**2 + (ny + 0.5)**2)
        if glow_dist < 0.8:
            glow_factor = (0.8 - glow_dist) / 0.8 * 0.15
            bg = blend(bg, (255, 255, 255, 255), glow_factor)
            
        return bg

    return get_pixel

# ----------------- VENDOR APP ICON (YourMart Vendor) -----------------
# Deep Indigo & Royal Slate (#1e1b4b -> #4338ca) with storefront canopy & growth mark
def make_vendor_icon(w, h):
    def get_pixel(x, y):
        diag = (x + y) / float(w + h)
        bg = blend((30, 27, 75, 255), (67, 56, 202, 255), diag)
        
        nx = (x - w / 2.0) / (w / 2.0)
        ny = (y - h / 2.0) / (h / 2.0)
        
        # Storefront Roof Canopy: triangle / polygon
        # ny from -0.45 to -0.20, width expands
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
# Vibrant Teal & Amber (#0f766e -> #059669) with lightning / transit motion
def make_delivery_icon(w, h):
    def get_pixel(x, y):
        diag = (x + y) / float(w + h)
        bg = blend((15, 118, 110, 255), (5, 150, 105, 255), diag)
        
        nx = (x - w / 2.0) / (w / 2.0)
        ny = (y - h / 2.0) / (h / 2.0)
        
        # Central circular badge with bright golden amber
        dist_badge = math.sqrt(nx * nx + ny * ny)
        if dist_badge <= 0.58:
            # Electric lightning bolt inside
            # Bolt coordinates: (-0.1, -0.4) -> (0.2, -0.05) -> (-0.05, 0.0) -> (0.15, 0.4)
            # Approximate by two thick diagonal bars
            in_bolt = False
            # Upper slash
            if -0.40 <= ny <= 0.05 and abs(nx - (-0.05 + (ny + 0.40) * 0.7)) <= 0.14:
                in_bolt = True
            # Lower slash
            if -0.05 <= ny <= 0.42 and abs(nx - (-0.12 + (ny + 0.05) * 0.6)) <= 0.14:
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
    
    for app in apps:
        app_dir = os.path.join(root, "apps", app["name"])
        gen = app["generator"]
        
        # 1. iOS AppIcon 1024x1024
        ios_icon_dir = os.path.join(app_dir, "ios/HelloWorld/Images.xcassets/AppIcon.appiconset")
        write_png(1024, 1024, gen(1024, 1024), os.path.join(ios_icon_dir, "icon-1024.png"))
        
        # Update Contents.json
        contents_json = """{
  "images" : [
    {
      "filename" : "icon-1024.png",
      "idiom" : "universal",
      "platform" : "ios",
      "size" : "1024x1024"
    }
  ],
  "info" : {
    "author" : "xcode",
    "version" : 1
  }
}
"""
        with open(os.path.join(ios_icon_dir, "Contents.json"), "w") as f:
            f.write(contents_json)
            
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

if __name__ == "__main__":
    main()
