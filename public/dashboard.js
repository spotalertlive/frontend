
// ===========================================================
// SpotAlert Dashboard – PRODUCTION VERSION
// UNKNOWN ALERTS ONLY (CORE DIFFERENTIATOR)
// ===========================================================

const API_BASE = "https://backend-0mey.onrender.com";

// -----------------------------------------------------------
// USER CONTEXT
// -----------------------------------------------------------
let storedUser = {};

try {
  storedUser = JSON.parse(
    localStorage.getItem("spotalert_user") || "{}"
  );
} catch {}

const USER_EMAIL = (storedUser.email || "").toLowerCase();
const USER_PLAN = storedUser.plan || "Free Trial";

// -----------------------------------------------------------
// AUTH TOKEN
// -----------------------------------------------------------
const AUTH_TOKEN =
  localStorage.getItem("token") ||
  localStorage.getItem("admin_token") ||
  "";

// -----------------------------------------------------------
// AUTH FETCH
// -----------------------------------------------------------
async function authFetch(url, options = {}) {
  const headers = { ...(options.headers || {}) };

  if (AUTH_TOKEN) {
    headers.Authorization = "Bearer " + AUTH_TOKEN;
  }

  return fetch(url, {
    ...options,
    headers,
    cache: "no-store"
  });
}

// -----------------------------------------------------------
// DOM ELEMENTS
// -----------------------------------------------------------
const currentPlanDisplay = document.getElementById("currentPlan");
const faceList = document.getElementById("faceList");
const cameraList = document.getElementById("cameraList");
const uploadForm = document.getElementById("uploadForm");
const cameraFile = document.getElementById("cameraFile");
const resultDiv = document.getElementById("result");
const alertList = document.getElementById("alertList");
const usageContainer = document.getElementById("usageContainer");

// ===========================================================
// INIT
// ===========================================================
document.addEventListener("DOMContentLoaded", async () => {
  if (!USER_EMAIL || !AUTH_TOKEN) {
    window.location.href = "login.html";
    return;
  }

  if (currentPlanDisplay) {
    currentPlanDisplay.textContent = USER_PLAN;
  }

  await loadKnownFaces();
  await loadCameras();
  await loadUnknownAlerts();
  await refreshUsage();

  checkBackend();
});

// ===========================================================
// KNOWN FACES
// ===========================================================
async function loadKnownFaces() {
  if (!faceList) return;

  faceList.innerHTML = "Loading known faces...";

  try {
    const res = await authFetch(
      `${API_BASE}/api/known-faces/list?email=${encodeURIComponent(USER_EMAIL)}`
    );

    if (!res.ok) throw new Error("Known faces request failed");

    const faces = await res.json();
    faceList.innerHTML = "";

    if (!Array.isArray(faces) || !faces.length) {
      faceList.innerHTML = "<p>No known faces added.</p>";
      return;
    }

    faces.forEach((f) => {
      const div = document.createElement("div");
      div.className = "face-item";

      const name = document.createElement("strong");
      name.textContent = `${f.first_name || ""} ${f.last_name || ""}`;

      const images = document.createElement("small");
      images.textContent = `${f.images || 0} image(s)`;

      const button = document.createElement("button");
      button.className = "btn-danger";
      button.textContent = "Delete";
      button.onclick = () => window.deleteKnownFace(f.id);

      div.append(name, document.createElement("br"), images,
        document.createElement("br"), button);

      faceList.appendChild(div);
    });
  } catch (error) {
    console.error("Known faces error:", error);
    faceList.innerHTML = "⚠️ Failed to load known faces";
  }
}

window.deleteKnownFace = async (id) => {
  if (!confirm("Delete this person?")) return;

  try {
    const res = await authFetch(
      `${API_BASE}/api/known-faces/${id}`,
      { method: "DELETE" }
    );

    if (!res.ok) throw new Error("Delete failed");

    await loadKnownFaces();
  } catch (error) {
    console.error("Delete known face error:", error);
    alert("Could not delete this person.");
  }
};

// ===========================================================
// CAMERAS
// ===========================================================
async function loadCameras() {
  if (!cameraList) return;

  cameraList.innerHTML = "<li>Loading cameras...</li>";

  try {
    const res = await authFetch(
      `${API_BASE}/api/camera/list?email=${encodeURIComponent(USER_EMAIL)}`
    );

    if (!res.ok) throw new Error("Camera request failed");

    const cams = await res.json();
    cameraList.innerHTML = "";

    if (!Array.isArray(cams) || !cams.length) {
      cameraList.innerHTML = "<li>No cameras registered.</li>";
      return;
    }

    cams.forEach((c) => {
      const li = document.createElement("li");
      li.textContent = `${c.name} (${c.ip}) — ${c.status || "offline"}`;
      cameraList.appendChild(li);
    });
  } catch (error) {
    console.error("Camera error:", error);
    cameraList.innerHTML = "<li>⚠️ Camera load failed</li>";
  }
}

// ===========================================================
// MANUAL TEST DETECTION
// ===========================================================
if (uploadForm) {
  uploadForm.addEventListener("submit", async (e) => {
    e.preventDefault();

    if (!cameraFile || !cameraFile.files[0]) return;

    if (resultDiv) resultDiv.textContent = "Processing...";

    const fd = new FormData();
    fd.append("image", cameraFile.files[0]);
    fd.append("email", USER_EMAIL);

    try {
      const res = await authFetch(
        `${API_BASE}/api/trigger-alert`,
        {
          method: "POST",
          body: fd
        }
      );

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.message || "Detection request failed");
      }

      if (resultDiv) {
        resultDiv.textContent =
          data.unknown === true
            ? "🚨 Unknown person detected"
            : "✅ Known face ignored";
      }

      await loadUnknownAlerts();
      await refreshUsage();
    } catch (error) {
      console.error("Detection error:", error);

      if (resultDiv) {
        resultDiv.textContent = "Detection failed";
      }
    }
  });
}

// ===========================================================
// UNKNOWN ALERTS ONLY
// ===========================================================
async function loadUnknownAlerts() {
  if (!alertList) return;

  alertList.innerHTML = "<li>Loading unknown alerts...</li>";

  try {
    const res = await authFetch(
      `${API_BASE}/api/alerts/list?type=unknown&email=${encodeURIComponent(USER_EMAIL)}`
    );

    if (!res.ok) throw new Error("Alerts request failed");

    const rows = await res.json();
    alertList.innerHTML = "";

    if (!Array.isArray(rows) || !rows.length) {
      alertList.innerHTML = "<li>No unknown alerts.</li>";
      return;
    }

    rows.slice(0, 10).forEach((r) => {
      const li = document.createElement("li");

      const heading = document.createElement("strong");
      heading.textContent = "🚨 Unknown Person";

      const timestamp = document.createElement("div");
      timestamp.textContent = new Date(r.timestamp).toLocaleString();

      li.append(heading, document.createElement("br"), timestamp);

      if (r.image_url) {
        const img = document.createElement("img");
        img.src = r.image_url;
        img.alt = "Unknown person alert";
        img.style.cssText =
          "max-width:120px;border-radius:8px;margin-top:6px;";
        li.appendChild(img);
      }

      const button = document.createElement("button");
      button.textContent = "Delete";
      button.onclick = () => window.deleteAlert(r.id);

      li.append(document.createElement("br"), button);
      alertList.appendChild(li);
    });
  } catch (error) {
    console.error("Alerts error:", error);
    alertList.innerHTML = "<li>⚠️ Failed to load alerts</li>";
  }
}

window.deleteAlert = async (id) => {
  try {
    const res = await authFetch(
      `${API_BASE}/api/alerts/${id}`,
      { method: "DELETE" }
    );

    if (!res.ok) throw new Error("Delete alert failed");

    await loadUnknownAlerts();
    await refreshUsage();
  } catch (error) {
    console.error("Delete alert error:", error);
    alert("Could not delete alert.");
  }
};

// ===========================================================
// USAGE & COSTS
// ===========================================================
async function refreshUsage() {
  if (!usageContainer) return;

  try {
    const res = await authFetch(
      `${API_BASE}/api/usage-summary?email=${encodeURIComponent(USER_EMAIL)}`
    );

    if (!res.ok) throw new Error("Usage request failed");

    const u = await res.json();

    usageContainer.innerHTML = `
      <h3>Usage – ${u.month}</h3>
      <p>Unknown alerts cost:
        <strong>$${u.total_cost_usd}</strong>
      </p>
    `;
  } catch (error) {
    console.error("Usage error:", error);
    usageContainer.innerHTML = "Usage unavailable";
  }
}

// ===========================================================
// BACKEND HEALTH CHECK
// ===========================================================
async function checkBackend() {
  try {
    const res = await fetch(`${API_BASE}/api/status`, {
      cache: "no-store"
    });

    if (!res.ok) throw new Error("Backend health check failed");

    console.log("✅ SpotAlert backend OK");
  } catch (error) {
    console.error("❌ SpotAlert backend unavailable:", error);
  }
}
