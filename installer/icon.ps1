# icon.ps1 [-Logo file]: setup.ico, the star from the icon of the game with the letters from its Steam logo
param([string]$Logo = 'D:\Steam\appcache\librarycache\253920\logo.png')
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing
Add-Type -ReferencedAssemblies System.Drawing -TypeDefinition @'
using System;
using System.Collections.Generic;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.Drawing.Imaging;
using System.IO;

public static class SetupIcon {
    // The drawing uses the 32x32 grid of the original icon.
    const int Scale = 32;
    static readonly Rectangle[] Letters = { new Rectangle(18, 54, 96, 122), new Rectangle(500, 54, 140, 122) };
    static readonly RectangleF[] Places = { new RectangleF(3.6f, 11, 10.1f, 13), new RectangleF(13.8f, 11, 14.8f, 13) };

    static PointF[] Star(double outer, double inner) {
        var p = new PointF[10];
        for (int i = 0; i < 10; i++) {
            double a = -Math.PI / 2 + i * Math.PI / 5, r = i % 2 == 0 ? outer : inner;
            p[i] = new PointF((float)(15.7 + r * Math.Cos(a)), (float)(16.9 + r * Math.Sin(a)));
        }
        return p;
    }

    static void DrawStar(Graphics g) {
        var center = new PointF(15.7f, 16.9f);
        var edge = Star(15.9, 6.9);
        var state = g.Save();
        g.TranslateTransform(.75f, .75f);
        g.FillPolygon(Brushes.Black, edge);
        g.Restore(state);
        using (var pen = new Pen(Color.FromArgb(24, 24, 28), .7f) { LineJoin = LineJoin.Miter, MiterLimit = 3 })
            g.DrawPolygon(pen, edge);
        g.FillPolygon(Brushes.White, edge);
        var q = Star(13.8, 6.15);
        for (int i = 0; i < 10; i++) {
            PointF a = q[i], b = q[(i + 1) % 10];
            bool right = i % 2 == 0, lower = i >= 4 && i <= 7;
            Color c0 = right ? Color.FromArgb(255, 24, 16) : Color.White, c1 = right ? Color.FromArgb(96, 0, 0) : Color.FromArgb(176, 178, 186);
            if (lower) {
                c0 = right ? Color.FromArgb(150, 0, 0) : Color.FromArgb(214, 10, 6);
                c1 = right ? Color.FromArgb(70, 0, 0) : Color.FromArgb(120, 0, 0);
            }
            using (var brush = new LinearGradientBrush(right ? a : b, center, c0, c1) { WrapMode = WrapMode.TileFlipXY })
                g.FillPolygon(brush, new[] { a, b, center });
        }
    }

    static void DrawLetters(Graphics g, Bitmap logo) {
        var black = new ImageAttributes();
        var m = new ColorMatrix { Matrix00 = 0, Matrix11 = 0, Matrix22 = 0, Matrix33 = 3 };
        black.SetColorMatrix(m);
        for (int i = 0; i < 2; i++)
            for (int k = 0; k < 24; k++) {
                var r = Places[i];
                r.Offset((float)(.75 * Math.Cos(k * Math.PI / 12)), (float)(.75 * Math.Sin(k * Math.PI / 12)));
                g.DrawImage(logo, new[] { r.Location, new PointF(r.Right, r.Top), new PointF(r.Left, r.Bottom) }, Letters[i], GraphicsUnit.Pixel, black);
            }
        for (int i = 0; i < 2; i++)
            g.DrawImage(logo, Places[i], Letters[i], GraphicsUnit.Pixel);
    }

    static Bitmap Resize(Bitmap b, int size) {
        while (b.Width > size) {
            int n = Math.Max(size, b.Width / 2);
            var t = new Bitmap(n, n, PixelFormat.Format32bppArgb);
            using (var g = Graphics.FromImage(t))
            using (var a = new ImageAttributes()) {
                a.SetWrapMode(WrapMode.TileFlipXY);
                g.InterpolationMode = InterpolationMode.HighQualityBicubic;
                g.PixelOffsetMode = PixelOffsetMode.HighQuality;
                g.CompositingMode = CompositingMode.SourceCopy;
                g.DrawImage(b, new Rectangle(0, 0, n, n), 0, 0, b.Width, b.Width, GraphicsUnit.Pixel, a);
            }
            b = t;
        }
        return b;
    }

    static byte[] Dib(Bitmap b) {
        int n = b.Width, mask = (n + 31) / 32 * 4;
        var s = new MemoryStream();
        var w = new BinaryWriter(s);
        foreach (int v in new[] { 40, n, n * 2, 1 | 32 << 16, 0, n * n * 4 + mask * n, 0, 0, 0, 0 })
            w.Write(v);
        for (int y = n - 1; y >= 0; y--)
            for (int x = 0; x < n; x++)
                w.Write(b.GetPixel(x, y).ToArgb());
        w.Write(new byte[mask * n]);
        return s.ToArray();
    }

    public static void Save(string logo, string file) {
        var big = new Bitmap(32 * Scale, 32 * Scale, PixelFormat.Format32bppArgb);
        using (var g = Graphics.FromImage(big))
        using (var l = new Bitmap(logo)) {
            g.SmoothingMode = SmoothingMode.AntiAlias;
            g.InterpolationMode = InterpolationMode.HighQualityBicubic;
            g.PixelOffsetMode = PixelOffsetMode.HighQuality;
            g.ScaleTransform(Scale, Scale);
            DrawStar(g);
            DrawLetters(g, l);
        }
        int[] sizes = { 256, 64, 48, 40, 32, 24, 20, 16 };
        var images = new List<byte[]>();
        foreach (int n in sizes) {
            var b = Resize(big, n);
            if (n == 256) {
                var s = new MemoryStream();
                b.Save(s, ImageFormat.Png);
                images.Add(s.ToArray());
            } else
                images.Add(Dib(b));
        }
        using (var w = new BinaryWriter(File.Create(file))) {
            w.Write((short)0);
            w.Write((short)1);
            w.Write((short)sizes.Length);
            int at = 6 + 16 * sizes.Length;
            for (int i = 0; i < sizes.Length; i++) {
                w.Write((byte)sizes[i]);
                w.Write((byte)sizes[i]);
                w.Write((short)0);
                w.Write((short)1);
                w.Write((short)32);
                w.Write(images[i].Length);
                w.Write(at);
                at += images[i].Length;
            }
            foreach (var d in images)
                w.Write(d);
        }
    }
}
'@
[SetupIcon]::Save($Logo, "$PSScriptRoot\setup.ico")
