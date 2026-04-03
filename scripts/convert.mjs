import { v2 as cloudinary } from "cloudinary";
import { config } from "dotenv";
import fs from "fs";
import path from "path";
import https from "https";
import { fileURLToPath } from "url";

config({ path: ".env.local" });

const __dirname = path.dirname(fileURLToPath(import.meta.url));

cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET,
});

const imagesDir = path.join(__dirname, "../public/images");
const outputDir = path.join(__dirname, "../public/images-webp");

if (!fs.existsSync(outputDir)) fs.mkdirSync(outputDir, { recursive: true });

const files = fs.readdirSync(imagesDir).filter((f) => f.match(/\.jpe?g$/i));

if (files.length === 0) {
  console.log("No JPG images found in /public/images");
  process.exit(0);
}

console.log(`Found ${files.length} images. Starting conversion...\n`);

function downloadFile(url, destPath) {
  return new Promise((resolve, reject) => {
    const file = fs.createWriteStream(destPath);
    https.get(url, (res) => {
      res.pipe(file);
      file.on("finish", () => file.close(resolve));
    }).on("error", reject);
  });
}

for (const file of files) {
  const filePath = path.join(imagesDir, file);
  const publicId = path.parse(file).name;

  const slugId = publicId
  .toLowerCase()
  .trim()
  .replace(/[^a-z0-9\s-]/g, "")   // remove special characters
  .replace(/\s+/g, "-")            // replace spaces with hyphens
  .replace(/-+/g, "-");   
  
  const originalSize = (fs.statSync(filePath).size / 1024).toFixed(1);

  try {
    process.stdout.write(`Converting ${file} (${originalSize} KB)...`);

    const result = await cloudinary.uploader.upload(filePath, {
      public_id: `converted/${slugId}`,
      overwrite: true,
      eager: [
        {
          width: 1920,
          height: 1080,
          crop: "fill",
          gravity: "auto",
          format: "webp",
          quality: "auto:good",
        },
      ],
      eager_async: false,
    });

    const webpUrl = result.eager[0].secure_url;
    const destPath = path.join(outputDir, `${slugId}.webp`);

    await downloadFile(webpUrl, destPath);

    const newSize = (fs.statSync(destPath).size / 1024).toFixed(1);
    console.log(` ✓ ${newSize} KB → saved to /public/images-webp/${slugId}.webp`);
  } catch (err) {
    console.log(` ✗ Failed: ${err.message}`);
  }
}

console.log("\nDone! All converted images are in /public/images-webp");