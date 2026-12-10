<?php

namespace App\Support;

use RuntimeException;

/**
 * Normalises an uploaded profile photo: centre-crops to a square, resizes and
 * re-encodes as JPEG. Re-encoding also drops EXIF metadata (e.g. GPS location).
 */
class AvatarImage
{
    public const SIZE = 256;

    public static function squareJpeg(string $sourcePath, int $size = self::SIZE): string
    {
        $source = @imagecreatefromstring((string) file_get_contents($sourcePath));
        if ($source === false) {
            throw new RuntimeException('The image could not be read.');
        }

        $width = imagesx($source);
        $height = imagesy($source);
        $side = min($width, $height);

        $canvas = imagecreatetruecolor($size, $size);
        // White background so transparent PNG/WebP areas don't turn black.
        imagefill($canvas, 0, 0, imagecolorallocate($canvas, 255, 255, 255));
        imagecopyresampled($canvas, $source, 0, 0, intdiv($width - $side, 2), intdiv($height - $side, 2), $size, $size, $side, $side);

        ob_start();
        imagejpeg($canvas, null, 85);
        $jpeg = (string) ob_get_clean();

        imagedestroy($source);
        imagedestroy($canvas);

        return $jpeg;
    }
}
