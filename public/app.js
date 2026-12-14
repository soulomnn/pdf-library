const documentsEl = document.getElementById("documents");
const emptyState = document.getElementById("emptyState");
const fileInput = document.getElementById("fileInput");
const uploadDialog = document.getElementById("uploadDialog");
const selectedFiles = document.getElementById("selectedFiles");
const submitUpload = document.getElementById("submitUpload");
const searchInput = document.getElementById("searchInput");
const pageTitle = document.getElementById("pageTitle");
const toast = document.getElementById("toast");

let documents = [];
let activeCategory = "Tous";
let selected = [];

async function loadDocuments() {
  const response = await fetch("/api/documents");
  documents = await response.json();
  document.getElementById("allCount").textContent = documents.length;
  render();
}

function render() {
  const query = searchInput.value.trim().toLowerCase();
  const filtered = documents.filter((document) => {
    const matchesCategory = activeCategory === "Tous" || document.category === activeCategory;
    const matchesSearch = !query || document.name.toLowerCase().includes(query) ||
      document.category.toLowerCase().includes(query);
    return matchesCategory && matchesSearch;
  });

  emptyState.hidden = filtered.length !== 0;
  documentsEl.hidden = filtered.length === 0;
  documentsEl.innerHTML = filtered.map((document) => `
    <article class="document-card">
      <div class="pdf-preview" data-open="${document.id}" title="Ouvrir ${escapeHtml(document.name)}"></div>
      <div class="card-body">
        <h3 class="card-title" title="${escapeHtml(document.filename)}">${escapeHtml(document.name)}.pdf</h3>
        <div class="card-meta">
          <span>${escapeHtml(document.category)}</span>
          <span>${escapeHtml(document.size)}</span>
        </div>
        <div class="card-actions">
          <button class="card-action" data-share="${document.shareId}">Partager</button>
          <button class="card-action" data-download="${document.id}">Ouvrir</button>
          <button class="card-action danger" data-delete="${document.id}" aria-label="Supprimer">×</button>
        </div>
      </div>
    </article>
  `).join("");
}

function escapeHtml(value) {
  const element = document.createElement("span");
  element.textContent = value;
  return element.innerHTML;
}

function showToast(message) {
  toast.textContent = message;
  toast.classList.add("show");
  setTimeout(() => toast.classList.remove("show"), 2600);
}

function openDialog() {
  if (typeof uploadDialog.showModal === "function") uploadDialog.showModal();
  else uploadDialog.setAttribute("open", "");
}

document.getElementById("uploadButton").addEventListener("click", openDialog);
document.getElementById("emptyUpload").addEventListener("click", openDialog);
document.getElementById("closeDialog").addEventListener("click", () => uploadDialog.close());

document.querySelectorAll(".nav-item").forEach((button) => {
  button.addEventListener("click", () => {
    document.querySelectorAll(".nav-item").forEach((item) => item.classList.remove("active"));
    button.classList.add("active");
    activeCategory = button.dataset.category;
    pageTitle.textContent = activeCategory === "Tous" ? "Tous les fichiers" : activeCategory;
    render();
    document.querySelector(".sidebar").classList.remove("open");
  });
});

document.getElementById("mobileMenu").addEventListener("click", () => {
  document.querySelector(".sidebar").classList.toggle("open");
});

document.querySelectorAll(".view-btn").forEach((button) => {
  button.addEventListener("click", () => {
    document.querySelectorAll(".view-btn").forEach((item) => item.classList.remove("active"));
    button.classList.add("active");
    documentsEl.classList.toggle("list-view", button.dataset.view === "list");
  });
});

searchInput.addEventListener("input", render);

fileInput.addEventListener("change", () => setSelectedFiles([...fileInput.files]));

function setSelectedFiles(files) {
  selected = files.filter((file) => file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf"));
  selectedFiles.innerHTML = selected.map((file) => `<div>• ${escapeHtml(file.name)} — ${(file.size / 1024 / 1024).toFixed(1)} MB</div>`).join("");
  submitUpload.disabled = selected.length === 0;
  submitUpload.textContent = selected.length > 1 ? `Ajouter ${selected.length} fichiers` : "Ajouter le fichier";
}

const dropZone = document.getElementById("dropZone");
["dragenter", "dragover"].forEach((eventName) => {
  dropZone.addEventListener(eventName, (event) => {
    event.preventDefault();
    dropZone.classList.add("dragging");
  });
});
["dragleave", "drop"].forEach((eventName) => {
  dropZone.addEventListener(eventName, () => dropZone.classList.remove("dragging"));
});
dropZone.addEventListener("drop", (event) => {
  event.preventDefault();
  setSelectedFiles([...event.dataTransfer.files]);
});

document.getElementById("uploadForm").addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!selected.length) return;

  submitUpload.disabled = true;
  submitUpload.textContent = "Envoi en cours...";
  const form = new FormData();
  selected.forEach((file) => form.append("pdfs", file));
  form.append("category", document.getElementById("categorySelect").value);

  try {
    const response = await fetch("/api/documents", { method: "POST", body: form });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || "Echec de l'envoi.");
    uploadDialog.close();
    fileInput.value = "";
    selected = [];
    selectedFiles.innerHTML = "";
    submitUpload.textContent = "Ajouter les fichiers";
    await loadDocuments();
    showToast(`${data.length} document${data.length > 1 ? "s" : ""} ajoute${data.length > 1 ? "s" : ""}`);
  } catch (error) {
    showToast(error.message);
  } finally {
    submitUpload.disabled = selected.length === 0;
  }
});

documentsEl.addEventListener("click", async (event) => {
  const open = event.target.closest("[data-open]");
  const download = event.target.closest("[data-download]");
  const share = event.target.closest("[data-share]");
  const deleteButton = event.target.closest("[data-delete]");

  if (open || download) {
    const id = open?.dataset.open || download.dataset.download;
    window.open(`/api/documents/${id}/file`, "_blank", "noopener");
  }

  if (share) {
    const url = `${location.origin}/share/${share.dataset.share}`;
    try {
      await navigator.clipboard.writeText(url);
      showToast("Lien de partage copie");
    } catch {
      prompt("Lien de partage:", url);
    }
  }

  if (deleteButton) {
    if (!confirm("Supprimer ce PDF definitivement ?")) return;
    const response = await fetch(`/api/documents/${deleteButton.dataset.delete}`, { method: "DELETE" });
    if (response.ok) {
      await loadDocuments();
      showToast("Document supprime");
    }
  }
});

loadDocuments();
