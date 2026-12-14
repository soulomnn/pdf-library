const express = require("express");
const multer = require("multer");
const crypto = require("crypto");
const path = require("path");
const fs = require("fs");

const app = express();
const PORT = process.env.PORT || 3000;
const dataDir = process.env.DATA_DIR || path.join(__dirname, "data");
const uploadDir = path.join(dataDir, "uploads");
const metadataFile = path.join(dataDir, "documents.json");

fs.mkdirSync(uploadDir, { recursive: true });

if (!fs.existsSync(metadataFile)) {
  fs.writeFileSync(metadataFile, "[]");
}

app.use(express.json());
app.use(express.static(path.join(__dirname, "public")));

const storage = multer.diskStorage({
  destination: uploadDir,
  filename: (_req, file, callback) => {
    callback(null, `${crypto.randomUUID()}${path.extname(file.originalname).toLowerCase()}`);
  }
});

const upload = multer({
  storage,
  limits: { fileSize: 500 * 1024 * 1024 },
  fileFilter: (_req, file, callback) => {
    const isPdf = file.mimetype === "application/pdf" ||
      path.extname(file.originalname).toLowerCase() === ".pdf";
    callback(isPdf ? null : new Error("Seuls les fichiers PDF sont acceptes."), isPdf);
  }
});

function readDocuments() {
  return JSON.parse(fs.readFileSync(metadataFile, "utf8"));
}

function writeDocuments(documents) {
  fs.writeFileSync(metadataFile, JSON.stringify(documents, null, 2));
}

function formatSize(bytes) {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

app.get("/api/documents", (_req, res) => {
  res.json(readDocuments());
});

app.post("/api/documents", upload.array("pdfs", 20), (req, res) => {
  const documents = readDocuments();
  const category = (req.body.category || "General").trim();
  const created = [];

  for (const file of req.files || []) {
    const shareId = crypto.randomBytes(8).toString("hex");
    const document = {
      id: crypto.randomUUID(),
      name: file.originalname.replace(/\.pdf$/i, ""),
      filename: file.originalname,
      category,
      storedName: file.filename,
      size: formatSize(file.size),
      bytes: file.size,
      shareId,
      uploadedAt: new Date().toISOString()
    };
    documents.unshift(document);
    created.push(document);
  }

  writeDocuments(documents);
  res.status(201).json(created);
});

app.get("/api/documents/:id/file", (req, res) => {
  const document = readDocuments().find((item) => item.id === req.params.id);
  if (!document) return res.status(404).json({ error: "Document introuvable." });
  const filePath = path.join(uploadDir, document.storedName);
  res.setHeader("Content-Type", "application/pdf");
  res.setHeader("Content-Disposition", `inline; filename="${document.filename}"`);
  res.sendFile(filePath);
});

app.get("/share/:shareId", (req, res) => {
  const document = readDocuments().find((item) => item.shareId === req.params.shareId);
  if (!document) return res.status(404).send("Lien invalide ou document supprime.");
  res.redirect(`/public.html?id=${document.id}`);
});

app.get("/api/documents/:id/public", (req, res) => {
  const document = readDocuments().find((item) => item.id === req.params.id);
  if (!document) return res.status(404).json({ error: "Document introuvable." });
  res.json({
    id: document.id,
    name: document.name,
    filename: document.filename,
    category: document.category,
    size: document.size,
    uploadedAt: document.uploadedAt
  });
});

app.delete("/api/documents/:id", (req, res) => {
  const documents = readDocuments();
  const document = documents.find((item) => item.id === req.params.id);
  if (!document) return res.status(404).json({ error: "Document introuvable." });

  const filePath = path.join(uploadDir, document.storedName);
  if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
  writeDocuments(documents.filter((item) => item.id !== req.params.id));
  res.status(204).end();
});

app.use((error, _req, res, _next) => {
  res.status(error instanceof multer.MulterError ? 400 : 500).json({
    error: error.message || "Une erreur est survenue."
  });
});

app.listen(PORT, () => {
  console.log(`Bibliotheque PDF disponible sur http://localhost:${PORT}`);
});
