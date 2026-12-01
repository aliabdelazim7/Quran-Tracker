using System;
using System.IO;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.Drawing.Imaging;
using System.Drawing.Text;

public class BrandAssetGenerator
{
    private static readonly Color DeepGreen = Color.FromArgb(27, 67, 50);       // #1B4332
    private static readonly Color DarkestGreen = Color.FromArgb(8, 28, 21);     // #081C15
    private static readonly Color EmeraldGreen = Color.FromArgb(45, 106, 79);   // #2D6A4F
    private static readonly Color WarmGold = Color.FromArgb(212, 175, 55);      // #D4AF37
    private static readonly Color LightGold = Color.FromArgb(249, 241, 208);    // #F9F1D0
    private static readonly Color DarkGold = Color.FromArgb(170, 130, 10);      // #AA820A
    private static readonly Color Cream = Color.FromArgb(251, 249, 245);        // #FBF9F5
    private static readonly Color DarkWood = Color.FromArgb(60, 42, 30);        // #3C2A1E

    public static void GenerateAll(string baseDir)
    {
        string iconsDir = Path.Combine(baseDir, "public", "icons");
        string publicDir = Path.Combine(baseDir, "public");
        string appDir = Path.Combine(baseDir, "src", "app");
        Directory.CreateDirectory(iconsDir);

        // 1. Standard App Icons
        int[] iconSizes = new int[] { 16, 32, 48, 128, 180, 192, 512 };
        foreach (int sz in iconSizes)
        {
            using (Bitmap bmp = RenderIcon(sz, false))
            {
                bmp.Save(Path.Combine(iconsDir, "icon-" + sz + ".png"), ImageFormat.Png);
                if (sz == 16) bmp.Save(Path.Combine(publicDir, "favicon-16x16.png"), ImageFormat.Png);
                if (sz == 32) bmp.Save(Path.Combine(publicDir, "favicon-32x32.png"), ImageFormat.Png);
                if (sz == 180) bmp.Save(Path.Combine(publicDir, "apple-touch-icon.png"), ImageFormat.Png);
                if (sz == 192) bmp.Save(Path.Combine(iconsDir, "icon-192x192.png"), ImageFormat.Png);
                if (sz == 512) bmp.Save(Path.Combine(iconsDir, "icon-512x512.png"), ImageFormat.Png);
            }
        }

        // 2. Maskable Icons (192, 512)
        int[] maskableSizes = new int[] { 192, 512 };
        foreach (int sz in maskableSizes)
        {
            using (Bitmap bmp = RenderIcon(sz, true))
            {
                bmp.Save(Path.Combine(iconsDir, "icon-maskable-" + sz + ".png"), ImageFormat.Png);
            }
        }

        // 3. Multi-Size Favicon.ico
        GenerateIco(
            new int[] { 16, 32, 48 },
            Path.Combine(publicDir, "favicon.ico")
        );
        File.Copy(Path.Combine(publicDir, "favicon.ico"), Path.Combine(appDir, "favicon.ico"), true);

        // 4. OpenGraph Social Share Image (1200x630)
        using (Bitmap ogBmp = RenderOgImage(1200, 630))
        {
            ogBmp.Save(Path.Combine(publicDir, "og-image.png"), ImageFormat.Png);
        }

        Console.WriteLine("All brand assets generated successfully!");
    }

    private static Bitmap RenderIcon(int size, bool isMaskable)
    {
        Bitmap bmp = new Bitmap(size, size, PixelFormat.Format32bppArgb);
        using (Graphics g = Graphics.FromImage(bmp))
        {
            g.SmoothingMode = SmoothingMode.AntiAlias;
            g.InterpolationMode = InterpolationMode.HighQualityBicubic;
            g.PixelOffsetMode = PixelOffsetMode.HighQuality;

            float s = size;
            float cornerRadius = isMaskable ? 0 : s * 0.22f;

            // Draw Background
            using (LinearGradientBrush bgBrush = new LinearGradientBrush(
                new PointF(0, 0), new PointF(s, s), DarkestGreen, DeepGreen))
            {
                if (isMaskable)
                {
                    g.FillRectangle(bgBrush, 0, 0, s, s);
                }
                else
                {
                    using (GraphicsPath path = CreateRoundedRect(0, 0, s, s, cornerRadius))
                    {
                        g.FillPath(bgBrush, path);
                        using (Pen goldPen = new Pen(WarmGold, Math.Max(1.5f, s * 0.025f)))
                        {
                            g.DrawPath(goldPen, path);
                        }
                    }
                }
            }

            // Inner Decorative Border (for standard icon only)
            if (!isMaskable && size >= 48)
            {
                float inset = s * 0.06f;
                using (GraphicsPath innerPath = CreateRoundedRect(inset, inset, s - inset * 2, s - inset * 2, cornerRadius * 0.75f))
                {
                    using (Pen innerPen = new Pen(Color.FromArgb(100, 212, 175, 55), Math.Max(1f, s * 0.01f)))
                    {
                        innerPen.DashStyle = DashStyle.Dash;
                        g.DrawPath(innerPen, innerPath);
                    }
                }
            }

            // Compute Scale for content (Maskable icons use 75% safe area, Standard icons use 85%)
            float contentScale = isMaskable ? 0.72f : (size <= 32 ? 0.90f : 0.82f);
            float cx = s / 2f;
            float cy = s * (isMaskable ? 0.52f : 0.53f);

            // Rehal Stand (wooden base)
            float rehalW = s * contentScale * 0.65f;
            float rehalH = s * contentScale * 0.25f;
            float rehalTop = cy + s * contentScale * 0.20f;

            using (SolidBrush woodBrush = new SolidBrush(DarkWood))
            using (Pen goldOutline = new Pen(WarmGold, Math.Max(1f, s * 0.012f)))
            {
                // Left leg
                PointF[] leftLeg = new PointF[] {
                    new PointF(cx - rehalW * 0.45f, rehalTop),
                    new PointF(cx - rehalW * 0.55f, rehalTop + rehalH),
                    new PointF(cx - rehalW * 0.25f, rehalTop + rehalH * 0.85f),
                    new PointF(cx - rehalW * 0.15f, rehalTop)
                };
                g.FillPolygon(woodBrush, leftLeg);
                g.DrawPolygon(goldOutline, leftLeg);

                // Right leg
                PointF[] rightLeg = new PointF[] {
                    new PointF(cx + rehalW * 0.45f, rehalTop),
                    new PointF(cx + rehalW * 0.55f, rehalTop + rehalH),
                    new PointF(cx + rehalW * 0.25f, rehalTop + rehalH * 0.85f),
                    new PointF(cx + rehalW * 0.15f, rehalTop)
                };
                g.FillPolygon(woodBrush, rightLeg);
                g.DrawPolygon(goldOutline, rightLeg);
            }

            // Quran Open Book Pages
            float bookW = s * contentScale * 0.78f;
            float bookH = s * contentScale * 0.48f;
            float bookTop = cy - bookH * 0.35f;

            // Book Binding Shadow / Outer edge
            using (LinearGradientBrush goldBrush = new LinearGradientBrush(
                new PointF(cx - bookW/2, bookTop), new PointF(cx + bookW/2, bookTop + bookH), LightGold, DarkGold))
            {
                // Left Page
                GraphicsPath leftPage = new GraphicsPath();
                leftPage.AddBezier(
                    new PointF(cx - bookW * 0.48f, bookTop + bookH * 0.15f),
                    new PointF(cx - bookW * 0.28f, bookTop),
                    new PointF(cx - bookW * 0.10f, bookTop + bookH * 0.08f),
                    new PointF(cx, bookTop + bookH * 0.12f)
                );
                leftPage.AddLine(cx, bookTop + bookH * 0.12f, cx, bookTop + bookH * 0.85f);
                leftPage.AddBezier(
                    new PointF(cx, bookTop + bookH * 0.85f),
                    new PointF(cx - bookW * 0.10f, bookTop + bookH * 0.80f),
                    new PointF(cx - bookW * 0.28f, bookTop + bookH * 0.88f),
                    new PointF(cx - bookW * 0.48f, bookTop + bookH * 0.95f)
                );
                leftPage.CloseFigure();

                using (SolidBrush pageBrush = new SolidBrush(Cream))
                {
                    g.FillPath(pageBrush, leftPage);
                    g.DrawPath(new Pen(WarmGold, Math.Max(1.2f, s * 0.016f)), leftPage);
                }

                // Right Page
                GraphicsPath rightPage = new GraphicsPath();
                rightPage.AddBezier(
                    new PointF(cx, bookTop + bookH * 0.12f),
                    new PointF(cx + bookW * 0.10f, bookTop + bookH * 0.08f),
                    new PointF(cx + bookW * 0.28f, bookTop),
                    new PointF(cx + bookW * 0.48f, bookTop + bookH * 0.15f)
                );
                rightPage.AddLine(cx + bookW * 0.48f, bookTop + bookH * 0.15f, cx + bookW * 0.48f, bookTop + bookH * 0.95f);
                rightPage.AddBezier(
                    new PointF(cx + bookW * 0.48f, bookTop + bookH * 0.95f),
                    new PointF(cx + bookW * 0.28f, bookTop + bookH * 0.88f),
                    new PointF(cx + bookW * 0.10f, bookTop + bookH * 0.80f),
                    new PointF(cx, bookTop + bookH * 0.85f)
                );
                rightPage.CloseFigure();

                using (SolidBrush pageBrush = new SolidBrush(Cream))
                {
                    g.FillPath(pageBrush, rightPage);
                    g.DrawPath(new Pen(WarmGold, Math.Max(1.2f, s * 0.016f)), rightPage);
                }

                // Subtle text line markings (for size >= 48)
                if (size >= 48)
                {
                    using (Pen textLinePen = new Pen(Color.FromArgb(140, 180, 150, 80), Math.Max(1f, s * 0.009f)))
                    {
                        for (int i = 0; i < 4; i++)
                        {
                            float yOffset = bookTop + bookH * (0.28f + i * 0.12f);
                            g.DrawLine(textLinePen, cx - bookW * 0.40f, yOffset, cx - bookW * 0.10f, yOffset - bookH * 0.02f);
                            g.DrawLine(textLinePen, cx + bookW * 0.10f, yOffset - bookH * 0.02f, cx + bookW * 0.40f, yOffset);
                        }
                    }
                }

                // Gold Ribbon Bookmark Hanging Down Center
                GraphicsPath ribbon = new GraphicsPath();
                float ribW = Math.Max(2f, s * 0.035f);
                float ribH = bookH * 1.05f;
                ribbon.AddLine(cx - ribW/2, bookTop + bookH * 0.08f, cx + ribW/2, bookTop + bookH * 0.08f);
                ribbon.AddLine(cx + ribW/2, bookTop + ribH, cx, bookTop + ribH - ribW);
                ribbon.AddLine(cx, bookTop + ribH - ribW, cx - ribW/2, bookTop + ribH);
                ribbon.CloseFigure();
                g.FillPath(goldBrush, ribbon);

                // Book Center Spine Line
                using (Pen spinePen = new Pen(WarmGold, Math.Max(1.5f, s * 0.015f)))
                {
                    g.DrawLine(spinePen, cx, bookTop + bookH * 0.10f, cx, bookTop + bookH * 0.86f);
                }
            }

            // Floating Islamic 8-Pointed Star (Rub el Hizb ۞) above book
            float starCy = cy - bookH * 0.58f;
            float starR = Math.Max(3f, s * contentScale * 0.16f);
            DrawRubElHizb(g, cx, starCy, starR);
        }
        return bmp;
    }

    private static void DrawRubElHizb(Graphics g, float cx, float cy, float r)
    {
        // 8-pointed star = two overlapping squares rotated 45 degrees
        using (LinearGradientBrush starBrush = new LinearGradientBrush(
            new PointF(cx - r, cy - r), new PointF(cx + r, cy + r), LightGold, WarmGold))
        using (SolidBrush innerGreen = new SolidBrush(DeepGreen))
        {
            // Outer Square 1 (axial)
            PointF[] sq1 = GetSquarePoints(cx, cy, r, 0);
            g.FillPolygon(starBrush, sq1);

            // Outer Square 2 (rotated 45)
            PointF[] sq2 = GetSquarePoints(cx, cy, r, 45);
            g.FillPolygon(starBrush, sq2);

            // Inner Square 1 (inset)
            float inR = r * 0.68f;
            PointF[] inSq1 = GetSquarePoints(cx, cy, inR, 0);
            g.FillPolygon(innerGreen, inSq1);

            PointF[] inSq2 = GetSquarePoints(cx, cy, inR, 45);
            g.FillPolygon(innerGreen, inSq2);

            // Central golden circle dot
            float dotR = r * 0.28f;
            g.FillEllipse(starBrush, cx - dotR, cy - dotR, dotR * 2, dotR * 2);
            g.FillEllipse(Brushes.White, cx - dotR*0.4f, cy - dotR*0.4f, dotR*0.8f, dotR*0.8f);
        }
    }

    private static PointF[] GetSquarePoints(float cx, float cy, float radius, float angleDeg)
    {
        PointF[] pts = new PointF[4];
        double rad = angleDeg * Math.PI / 180.0;
        for (int i = 0; i < 4; i++)
        {
            double a = rad + (i * Math.PI / 2.0);
            pts[i] = new PointF(
                (float)(cx + radius * Math.Cos(a)),
                (float)(cy + radius * Math.Sin(a))
            );
        }
        return pts;
    }

    private static GraphicsPath CreateRoundedRect(float x, float y, float width, float height, float radius)
    {
        GraphicsPath path = new GraphicsPath();
        if (radius <= 0.1f)
        {
            path.AddRectangle(new RectangleF(x, y, width, height));
            return path;
        }
        float diameter = radius * 2;
        RectangleF arc = new RectangleF(x, y, diameter, diameter);
        path.AddArc(arc, 180, 90);
        arc.X = x + width - diameter;
        path.AddArc(arc, 270, 90);
        arc.Y = y + height - diameter;
        path.AddArc(arc, 0, 90);
        arc.X = x;
        path.AddArc(arc, 90, 90);
        path.CloseFigure();
        return path;
    }

    private static void GenerateIco(int[] sizes, string outputPath)
    {
        using (FileStream fs = new FileStream(outputPath, FileMode.Create))
        using (BinaryWriter bw = new BinaryWriter(fs))
        {
            // ICONDIR Header
            bw.Write((short)0);      // Reserved
            bw.Write((short)1);      // Type: 1 = ICO
            bw.Write((short)sizes.Length); // Image count

            byte[][] pngBytes = new byte[sizes.Length][];
            for (int i = 0; i < sizes.Length; i++)
            {
                using (Bitmap bmp = RenderIcon(sizes[i], isMaskable: false))
                using (MemoryStream ms = new MemoryStream())
                {
                    bmp.Save(ms, ImageFormat.Png);
                    pngBytes[i] = ms.ToArray();
                }
            }

            int offset = 6 + (sizes.Length * 16);
            for (int i = 0; i < sizes.Length; i++)
            {
                int sz = sizes[i];
                bw.Write((byte)(sz >= 256 ? 0 : sz)); // Width
                bw.Write((byte)(sz >= 256 ? 0 : sz)); // Height
                bw.Write((byte)0);                     // Color palette
                bw.Write((byte)0);                     // Reserved
                bw.Write((short)1);                    // Color planes
                bw.Write((short)32);                   // Bits per pixel
                bw.Write(pngBytes[i].Length);          // Image size in bytes
                bw.Write(offset);                      // Offset in file
                offset += pngBytes[i].Length;
            }

            // Write PNG payloads
            for (int i = 0; i < sizes.Length; i++)
            {
                bw.Write(pngBytes[i]);
            }
        }
    }

    private static Bitmap RenderOgImage(int width, int height)
    {
        Bitmap bmp = new Bitmap(width, height, PixelFormat.Format32bppArgb);
        using (Graphics g = Graphics.FromImage(bmp))
        {
            g.SmoothingMode = SmoothingMode.AntiAlias;
            g.InterpolationMode = InterpolationMode.HighQualityBicubic;
            g.TextRenderingHint = TextRenderingHint.ClearTypeGridFit;

            // Luxury Dark Gradient Background
            using (LinearGradientBrush bgBrush = new LinearGradientBrush(
                new PointF(0, 0), new PointF(width, height), DarkestGreen, DeepGreen))
            {
                g.FillRectangle(bgBrush, 0, 0, width, height);
            }

            // Golden Perimeter Frame
            using (Pen outerGold = new Pen(WarmGold, 4f))
            {
                g.DrawRectangle(outerGold, 24, 24, width - 48, height - 48);
            }
            using (Pen innerGold = new Pen(Color.FromArgb(120, 212, 175, 55), 1.5f))
            {
                innerGold.DashStyle = DashStyle.Dash;
                g.DrawRectangle(innerGold, 36, 36, width - 72, height - 72);
            }

            // Corner Islamic Geometric Ornaments
            DrawCornerOrnament(g, 36, 36, 40, 1, 1);
            DrawCornerOrnament(g, width - 36, 36, 40, -1, 1);
            DrawCornerOrnament(g, 36, height - 36, 40, 1, -1);
            DrawCornerOrnament(g, width - 36, height - 36, 40, -1, -1);

            // Right side: Master 380px Emblem
            using (Bitmap emblem = RenderIcon(380, isMaskable: false))
            {
                g.DrawImage(emblem, width - 460, (height - 380) / 2, 380, 380);
            }

            // Left side: Arabic & English Typography
            float textX = 72;
            float currentY = 100;

            // Gold Tag / Pill Badge
            using (GraphicsPath pill = CreateRoundedRect(textX, currentY, 240, 38, 19))
            using (SolidBrush pillBg = new SolidBrush(Color.FromArgb(50, 212, 175, 55)))
            using (Pen pillBorder = new Pen(WarmGold, 1.5f))
            {
                g.FillPath(pillBg, pill);
                g.DrawPath(pillBorder, pill);
            }
            using (Font pillFont = new Font("Arial", 14, FontStyle.Bold))
            using (SolidBrush pillTextBrush = new SolidBrush(LightGold))
            {
                StringFormat sf = new StringFormat() { Alignment = StringAlignment.Center, LineAlignment = StringAlignment.Center };
                g.DrawString("✦ الرفيق القرآني الذكي", pillFont, pillTextBrush, new RectangleF(textX, currentY, 240, 38), sf);
            }

            currentY += 60;

            // Main Arabic Title: رحلتي مع القرآن
            using (Font titleFont = new Font("Segoe UI", 48, FontStyle.Bold))
            using (SolidBrush titleBrush = new SolidBrush(Cream))
            {
                g.DrawString("رحلتي مع القرآن", titleFont, titleBrush, textX, currentY);
            }

            currentY += 88;

            // English Subtitle: QURAN TRACKER
            using (Font subFont = new Font("Arial", 20, FontStyle.Bold))
            using (SolidBrush goldBrush = new SolidBrush(WarmGold))
            {
                g.DrawString("QURAN TRACKER — HIFZ & MURAJA'AH", subFont, goldBrush, textX, currentY);
            }

            currentY += 46;

            // Description sentence
            using (Font descFont = new Font("Segoe UI", 16, FontStyle.Regular))
            using (SolidBrush descBrush = new SolidBrush(Color.FromArgb(220, 235, 228)))
            {
                g.DrawString("تطبيق إسلامي ذكي لمتابعة الحفظ، تنظيم التسميع، وجدولة المراجعة المتباعدة", descFont, descBrush, textX, currentY);
            }

            currentY += 52;

            // Feature Badges Grid
            string[] features = new string[] {
                "✓ خطط حفظ ومراجعة متباعدة ذكية",
                "✓ تسميع ذكي على الجهاز بدون إنترنت",
                "✓ بوابة متخصصة للشيوخ ومتابعة الطلاب",
                "✓ خصوصية كاملة وتحفيز روحي مستمر"
            };

            using (Font featFont = new Font("Segoe UI", 13, FontStyle.Bold))
            using (SolidBrush featBrush = new SolidBrush(Cream))
            using (SolidBrush featBg = new SolidBrush(Color.FromArgb(40, 45, 106, 79)))
            using (Pen featPen = new Pen(Color.FromArgb(120, 212, 175, 55), 1.2f))
            {
                for (int i = 0; i < features.Length; i++)
                {
                    float bx = textX + (i % 2) * 285;
                    float by = currentY + (i / 2) * 44;
                    using (GraphicsPath bPath = CreateRoundedRect(bx, by, 270, 36, 10))
                    {
                        g.FillPath(featBg, bPath);
                        g.DrawPath(featPen, bPath);
                    }
                    g.DrawString(features[i], featFont, featBrush, bx + 12, by + 8);
                }
            }

            // Footer URL bar
            float footerY = height - 76;
            using (Font urlFont = new Font("Arial", 13, FontStyle.Bold))
            using (SolidBrush urlBrush = new SolidBrush(Color.FromArgb(180, 212, 175, 55)))
            {
                g.DrawString("quran-tracker-gamma.vercel.app  •  تطبيق ويب تقدمي (PWA)", urlFont, urlBrush, textX, footerY);
            }
        }
        return bmp;
    }

    private static void DrawCornerOrnament(Graphics g, float x, float y, float len, float dx, float dy)
    {
        using (Pen p = new Pen(WarmGold, 2.5f))
        {
            g.DrawLine(p, x, y, x + len * dx, y);
            g.DrawLine(p, x, y, x, y + len * dy);
            g.DrawLine(p, x + (len * 0.4f) * dx, y + (len * 0.4f) * dy, x + len * dx, y + (len * 0.4f) * dy);
            g.DrawLine(p, x + (len * 0.4f) * dx, y + (len * 0.4f) * dy, x + (len * 0.4f) * dx, y + len * dy);
        }
    }
}
