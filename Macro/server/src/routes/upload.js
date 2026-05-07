import express from "express";
import {
  BlobServiceClient,
  generateBlobSASQueryParameters,
  BlobSASPermissions,
  StorageSharedKeyCredential,
} from "@azure/storage-blob";
import { requireAuth } from "../index.js";

const router = express.Router();

const accountName = process.env.AZURE_STORAGE_ACCOUNT_NAME;
const accountKey = process.env.AZURE_STORAGE_ACCOUNT_KEY;
const sharedKeyCredential = new StorageSharedKeyCredential(accountName, accountKey);
const blobServiceClient = BlobServiceClient.fromConnectionString(
  process.env.AZURE_STORAGE_CONNECTION_STRING
);

const ALLOWED_TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif"];
const MAX_SIZE_MB = 10;

router.post("/image", requireAuth, async (req, res) => {
  const { filename, contentType, purpose = "review" } = req.body;

  if (!filename || !contentType) {
    return res.status(400).json({ error: "filename and contentType required" });
  }

  if (!ALLOWED_TYPES.includes(contentType)) {
    return res.status(400).json({ error: "Invalid file type. Allowed: JPEG, PNG, WebP, GIF" });
  }

  const ext = filename.split(".").pop().toLowerCase();
  const timestamp = Date.now();
  const uid = req.user.uid;

  // prefix determines which output container the Function writes to
  const prefix = purpose === "avatar" ? "avatars" : "reviews";
  const blobName = `${prefix}/${uid}-${timestamp}.${ext}`;

  const containerClient = blobServiceClient.getContainerClient("raw");

  const expiresOn = new Date(Date.now() + 5 * 60 * 1000); // 5 minutes
  const sasToken = generateBlobSASQueryParameters(
    {
      containerName: "raw",
      blobName,
      permissions: BlobSASPermissions.parse("w"),
      expiresOn,
      contentType,
    },
    sharedKeyCredential
  ).toString();

  const uploadUrl = `https://${accountName}.blob.core.windows.net/raw/${blobName}?${sasToken}`;

  // the final CDN url after processing (WebP)
  const outputFilename = `${uid}-${timestamp}.webp`;
  const processedUrl = purpose === "avatar"
    ? `https://${accountName}.blob.core.windows.net/avatars/${outputFilename}`
    : `https://${accountName}.blob.core.windows.net/processed/${outputFilename}`;

  res.json({ uploadUrl, blobName, processedUrl });
});

export default router;