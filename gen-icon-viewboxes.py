"""Generate a per-icon ink-bounding-box table for the Nexus icon registry.

Icons from different collections sit on wildly different native grids
(bi=16, heroicons=24, carbon=32, gala=256, game-icons=512). Rendering them all
at the same pixel size therefore produces very different *optical* sizes.

The fix: set each icon's viewBox to its own INK bounding box, so the drawn art
always fills the rendered box exactly. This computes that box:

  · path data is walked command by command, tracking the reflection control
    points that S and T depend on (forgetting those silently skews curves)
  · cubic segments get true extrema from the derivative; quadratics are
    elevated to cubics first so they get exact treatment too
  · elliptical arcs use the SVG endpoint->centre parameterisation (spec F.6.5)
    and are sampled at their four quadrant angles — a crude centre+-(rx,ry)
    guess inflates bounds enormously on wide, flat arcs
  · the result is padded by half the widest stroke-width in the body so round
    caps/joins are not clipped

Run from the project root:  python3 gen-icon-viewboxes.py
"""
import json
import math
import os
import re

BASE = "node_modules/@iconify-icons"

ICONS = {
    "home":          ("heroicons", "home"),
    "search":        ("gala", "search"),
    "search-empty":  ("fluent", "document-search-16-filled"),
    "upload":        ("streamline-ultimate", "notes-upload"),
    "library":       ("heroicons", "building-library"),
    "profile":       ("hugeicons", "profile-02"),
    "question-bank": ("fluent", "document-question-mark-24-filled"),
    "past-paper":    ("game-icons", "papers"),
    "notes":         ("streamline-freehand", "notes-paper"),
    "book":          ("heroicons", "book-open"),
    "literature":    ("clarity", "color-palette-solid"),
    "shield":        ("heroicons", "shield-check"),
    "clock":         ("heroicons", "clock"),
    "star":          ("heroicons", "star"),
    "bell":          ("iconoir", "bell-notification"),
    "menu":          ("heroicons", "bars-3"),
    "file":          ("heroicons", "document-text"),
    "save":          ("heroicons", "arrow-down-tray"),
    "refresh":       ("heroicons", "arrow-path"),
    "theme":         ("bi", "palette-fill"),
    "history":       ("carbon", "execution-history"),
    "arrow-right":   ("heroicons", "chevron-right"),
    "academic-cap":  ("heroicons", "academic-cap"),
    "education":     ("carbon", "education"),
    "community":     ("heroicons", "user-group"),
    "offline":       ("heroicons", "signal-slash"),
    "award":         ("bi", "award-fill"),
    "feather":       ("bi", "feather"),
    "sparkles":      ("heroicons", "sparkles"),
    "upload-live":   ("line-md", "cloud-alt-upload-loop"),
    "discover":      ("line-md", "file-search-twotone"),
    "save-live":     ("line-md", "cloud-alt-download-loop"),
}


def load(pkg, name):
    exports = json.load(open(os.path.join(BASE, pkg, "package.json")))["exports"]
    key = f"./{name}"
    if key not in exports:
        raise SystemExit(f"missing export {pkg}:{name}")
    path = os.path.join(BASE, pkg, exports[key]["default"].lstrip("./"))
    src = open(path).read()
    blob = src[src.index("=", src.index("const data")) + 1: src.rindex("export default")]
    return json.loads(blob.strip().rstrip(";").strip())


def cubic_pts(p0, p1, p2, p3):
    out = [p0, p3]
    for axis in (0, 1):
        a, b, c, d = p0[axis], p1[axis], p2[axis], p3[axis]
        A, B, C = -a + 3 * b - 3 * c + d, 2 * (a - 2 * b + c), b - a
        roots = []
        if abs(A) < 1e-12:
            if abs(B) > 1e-12:
                roots.append(-C / B)
        else:
            disc = B * B - 4 * A * C
            if disc >= 0:
                r = math.sqrt(disc)
                roots += [(-B + r) / (2 * A), (-B - r) / (2 * A)]
        for t in roots:
            if 0 < t < 1:
                mt = 1 - t
                out.append((mt ** 3 * a + 3 * mt * mt * t * b
                            + 3 * mt * t * t * c + t ** 3 * d,) * 2)
    return out


def arc_pts(x1, y1, rx, ry, phi_deg, fA, fS, x2, y2):
    """Exact SVG elliptical-arc extrema (endpoints + quadrant angles)."""
    if x1 == x2 and y1 == y2:
        return [(x1, y1)]
    rx, ry = abs(rx), abs(ry)
    if rx == 0 or ry == 0:
        return [(x1, y1), (x2, y2)]
    phi = math.radians(phi_deg)
    cosp, sinp = math.cos(phi), math.sin(phi)
    dx2, dy2 = (x1 - x2) / 2.0, (y1 - y2) / 2.0
    x1p = cosp * dx2 + sinp * dy2
    y1p = -sinp * dx2 + cosp * dy2
    lam = x1p * x1p / (rx * rx) + y1p * y1p / (ry * ry)
    if lam > 1:
        s = math.sqrt(lam)
        rx, ry = rx * s, ry * s
    num = rx * rx * ry * ry - rx * rx * y1p * y1p - ry * ry * x1p * x1p
    den = rx * rx * y1p * y1p + ry * ry * x1p * x1p
    k = math.sqrt(max(num / den, 0.0)) * (-1 if fA == fS else 1)
    cxp, cyp = k * rx * y1p / ry, -k * ry * x1p / rx
    cx = cosp * cxp - sinp * cyp + (x1 + x2) / 2.0
    cy = sinp * cxp + cosp * cyp + (y1 + y2) / 2.0

    def ang(ux, uy, vx, vy):
        d = math.hypot(ux, uy) * math.hypot(vx, vy)
        if d == 0:
            return 0.0
        c = max(-1.0, min(1.0, (ux * vx + uy * vy) / d))
        a = math.acos(c)
        return -a if ux * vy - uy * vx < 0 else a

    ux, uy = (x1p - cxp) / rx, (y1p - cyp) / ry
    vx, vy = (-x1p - cxp) / rx, (-y1p - cyp) / ry
    t1 = ang(1, 0, ux, uy)
    dt = ang(ux, uy, vx, vy)
    if fS == 0 and dt > 0:
        dt -= 2 * math.pi
    elif fS == 1 and dt < 0:
        dt += 2 * math.pi
    return [(cx + cosp * rx * math.cos(t1 + dt * q / 4) - sinp * ry * math.sin(t1 + dt * q / 4),
             cy + sinp * rx * math.cos(t1 + dt * q / 4) + cosp * ry * math.sin(t1 + dt * q / 4))
            for q in range(5)]


def walk_path(d):
    toks = re.findall(r"[MmLlHhVvCcSsQqTtAaZz]|-?\d*\.?\d+(?:[eE]-?\d+)?", d)
    i, cmd = 0, None
    cx = cy = sx = sy = 0.0
    pts = []
    last_cubic = last_quad = None

    def reset():
        return None, None

    while i < len(toks):
        t = toks[i]
        if re.match(r"[A-Za-z]", t):
            cmd = t
            i += 1
            if cmd in "Zz":
                cx, cy = sx, sy
            continue
        if cmd is None:
            i += 1
            continue
        rel, c = cmd.islower(), cmd.upper()
        f = lambda k: float(toks[i + k])
        if c == "H":
            cx = f(0) + (cx if rel else 0)
            pts.append((cx, cy)); i += 1
            last_cubic, last_quad = reset()
        elif c == "V":
            cy = f(0) + (cy if rel else 0)
            pts.append((cx, cy)); i += 1
            last_cubic, last_quad = reset()
        elif c in ("M", "L"):
            x, y = f(0), f(1)
            if rel: x, y = x + cx, y + cy
            cx, cy = x, y
            if c == "M":
                sx, sy = x, y
                cmd = "l" if rel else "L"
            pts.append((cx, cy)); i += 2
            last_cubic, last_quad = reset()
        elif c == "C":
            v = [f(k) for k in range(6)]
            if rel: v = [v[k] + (cx if k % 2 == 0 else cy) for k in range(6)]
            pts += cubic_pts((cx, cy), (v[0], v[1]), (v[2], v[3]), (v[4], v[5]))
            cx, cy = v[4], v[5]
            last_cubic, last_quad = (v[2], v[3]), None
            i += 6
        elif c == "S":
            v = [f(k) for k in range(4)]
            if rel: v = [v[k] + (cx if k % 2 == 0 else cy) for k in range(4)]
            rx_, ry_ = last_cubic if last_cubic else (cx, cy)
            c1 = (2 * cx - rx_, 2 * cy - ry_)
            pts += cubic_pts((cx, cy), c1, (v[0], v[1]), (v[2], v[3]))
            cx, cy = v[2], v[3]
            last_cubic, last_quad = (v[0], v[1]), None
            i += 4
        elif c == "Q":
            v = [f(k) for k in range(4)]
            if rel: v = [v[k] + (cx if k % 2 == 0 else cy) for k in range(4)]
            q, e = (v[0], v[1]), (v[2], v[3])
            c1 = (cx + 2 / 3 * (q[0] - cx), cy + 2 / 3 * (q[1] - cy))
            c2 = (e[0] + 2 / 3 * (q[0] - e[0]), e[1] + 2 / 3 * (q[1] - e[1]))
            pts += cubic_pts((cx, cy), c1, c2, e)
            cx, cy = e
            last_cubic, last_quad = None, q
            i += 4
        elif c == "T":
            v = [f(k) for k in range(2)]
            if rel: v = [v[0] + cx, v[1] + cy]
            q = last_quad if last_quad else (cx, cy)
            q = (2 * cx - q[0], 2 * cy - q[1])
            e = (v[0], v[1])
            c1 = (cx + 2 / 3 * (q[0] - cx), cy + 2 / 3 * (q[1] - cy))
            c2 = (e[0] + 2 / 3 * (q[0] - e[0]), e[1] + 2 / 3 * (q[1] - e[1]))
            pts += cubic_pts((cx, cy), c1, c2, e)
            cx, cy = e
            last_cubic, last_quad = None, q
            i += 2
        elif c == "A":
            v = [f(k) for k in range(7)]
            ex, ey = v[5], v[6]
            if rel: ex, ey = ex + cx, ey + cy
            pts += arc_pts(cx, cy, v[0], v[1], v[2], int(v[3]), int(v[4]), ex, ey)
            cx, cy = ex, ey
            last_cubic, last_quad = reset()
            i += 7
        else:
            i += 1
    return pts


def ink_box(body):
    xs, ys = [], []
    for m in re.finditer(r'\sd="([^"]+)"', body):
        for x, y in walk_path(m.group(1)):
            xs.append(x); ys.append(y)
    for m in re.finditer(r"<rect\b([^>]*?)/?>", body):
        a = dict(re.findall(r'([\w-]+)="([^"]+)"', m.group(1)))
        x, y = float(a.get("x", 0)), float(a.get("y", 0))
        xs += [x, x + float(a["width"])]; ys += [y, y + float(a["height"])]
    for m in re.finditer(r"<circle\b([^>]*?)/?>", body):
        a = dict(re.findall(r'([\w-]+)="([^"]+)"', m.group(1)))
        cx, cy, r = float(a["cx"]), float(a["cy"]), float(a["r"])
        xs += [cx - r, cx + r]; ys += [cy - r, cy + r]
    for m in re.finditer(r"<ellipse\b([^>]*?)/?>", body):
        a = dict(re.findall(r'([\w-]+)="([^"]+)"', m.group(1)))
        cx, cy, rx, ry = float(a["cx"]), float(a["cy"]), float(a["rx"]), float(a["ry"])
        xs += [cx - rx, cx + rx]; ys += [cy - ry, cy + ry]
    for m in re.finditer(r'<polyline\b[^>]*points="([^"]+)"', body):
        n = [float(v) for v in re.findall(r"-?\d*\.?\d+", m.group(1))]
        xs += n[0::2]; ys += n[1::2]
    if not xs:
        return None
    sw = [float(v) for v in re.findall(r'stroke-width="([\d.]+)"', body)] or [0.0]
    pad = max(sw) / 2
    return (min(xs) - pad, min(ys) - pad, max(xs) + pad, max(ys) + pad)


rows, bad = [], []
for name, (pkg, icon) in ICONS.items():
    d = load(pkg, icon)
    box = ink_box(d["body"])
    if not box:
        bad.append(f"{name}: no geometry parsed")
        continue
    rows.append((name, f"{pkg}:{icon}", d["width"], d["height"], box))

print(f"{'NexusIcon name':<15}{'set:icon':<44}{'native':>9}  ink viewBox (x y w h)")
print("-" * 106)
for name, ref, w, h, b in rows:
    flag = ""
    if b[0] < -0.02 * w or b[1] < -0.02 * h or b[2] > 1.02 * w or b[3] > 1.02 * h:
        flag = "  <-- outside native canvas"
        bad.append(f"{name}: ink box escapes native canvas")
    print(f"{name:<15}{ref:<44}{f'{w}x{h}':>9}  "
          f"{b[0]:8.3f}{b[1]:8.3f}{b[2]-b[0]:9.3f}{b[3]-b[1]:9.3f}{flag}")

print("\nink aspect ratio (1.0 = square):")
for r in sorted(rows, key=lambda r: -((r[4][2]-r[4][0])/(r[4][3]-r[4][1]))):
    n = r[0]
    a = (r[4][2]-r[4][0])/(r[4][3]-r[4][1])
    print(f"  {n:<15}{a:.3f}")

if bad:
    print("\nPROBLEMS:", bad)
    raise SystemExit(1)
print("\nOK - all ink boxes plausible")