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

const ALLOWED_TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif"];

router.post("/image", requireAuth, async (req, res) => {
  const { filename, contentType, purpose = "review" } = req.body;

  if (!filename || !contentType) {
    return res.status(400).json({ error: "filename and contentType required" });
  }

  if (!ALLOWED_TYPES.includes(contentType)) {
    return res.status(400).json({ error: "Invalid file type." });
  }

  const ext = filename.split(".").pop().toLowerCase();
  const timestamp = Date.now();
  const uid = req.user.uid;

  const containerName = "processed";
  const prefix = purpose === "avatar" ? "avatars" : "guides";
  const finalBlobName = `${prefix}/${uid}-${timestamp}.${ext}`;
  
  const expiresOn = new Date(Date.now() + 5 * 60 * 1000); 

  try {
    const sasToken = generateBlobSASQueryParameters(
      {
        containerName: containerName,
        blobName: finalBlobName,
        permissions: BlobSASPermissions.parse("w"),
        expiresOn,
        contentType,
      },
      sharedKeyCredential
    ).toString();

    const uploadUrl = `https://${accountName}.blob.core.windows.net/${containerName}/${finalBlobName}?${sasToken}`;
    const processedUrl = `https://${accountName}.blob.core.windows.net/${containerName}/${finalBlobName}`;

    res.json({ uploadUrl, blobName: finalBlobName, processedUrl });
  } catch (err) {
    console.error("SAS Generation Error:", err);
    res.status(500).json({ error: "Failed to generate upload URL" });
  }
});

// Avatar file names start with the owner's id
export async function deleteAvatars(uid) {
  const container = new BlobServiceClient(
    `https://${accountName}.blob.core.windows.net`,
    sharedKeyCredential
  ).getContainerClient("processed");
  for await (const blob of container.listBlobsFlat({ prefix: `avatars/${uid}-` })) {
    await container.deleteBlob(blob.name);
  }
}

export default router;