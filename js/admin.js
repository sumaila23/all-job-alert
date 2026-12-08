function escapeHtml(text) {
  return String(text ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

// Turns a typed phone number into the digits WhatsApp links need.
// Local Sierra Leone numbers (starting with 0, or 8 digits) get 232 added.
function toWhatsappNumber(raw) {
  let digits = String(raw).replace(/\D/g, "");
  if (digits.startsWith("00")) {
    digits = digits.slice(2);
  } else if (digits.startsWith("0")) {
    digits = "232" + digits.slice(1);
  } else if (digits.length === 8) {
    digits = "232" + digits;
  }
  return digits;
}

async function checkLogin() {
  const { data } = await supabaseClient.auth.getSession();
  if (!data.session) {
    window.location.href = "login.html";
    return;
  }

  const { data: isAdmin, error } = await supabaseClient.rpc("is_admin");
  if (error || isAdmin !== true) {
    await supabaseClient.auth.signOut();
    window.location.href = "login.html";
  }
}

checkLogin();

document.getElementById("logout-btn").addEventListener("click", async function () {
  await supabaseClient.auth.signOut();
  window.location.href = "login.html";
});

const heading = document.getElementById("pending-heading");
const list = document.getElementById("pending-jobs");
const feedbackHeading = document.getElementById("feedback-heading");
const feedbackList = document.getElementById("feedback-list");
const remoteListHeading = document.getElementById("remote-list-heading");
const remoteList = document.getElementById("remote-list");
const remoteForm = document.getElementById("remote-form");
const remoteStatus = document.getElementById("remote-status");
const regionSelect = document.getElementById("r-region");
const regionOther = document.getElementById("r-region-other");

async function loadPending() {
  const { data, error } = await supabaseClient
    .from("jobs")
    .select("*")
    .eq("status", "pending")
    .order("created_at", { ascending: false });

  if (error) {
    list.innerHTML = "<p>Could not load jobs.</p>";
    console.error(error);
    return;
  }

  heading.textContent = `Pending jobs (${data.length})`;

  if (data.length === 0) {
    list.innerHTML = "<p>No pending jobs right now.</p>";
    return;
  }

  list.innerHTML = data.map(job => `
    <article class="admin-card">
      <h3>${escapeHtml(job.title)}</h3>
      <p>${escapeHtml(job.company)} · ${escapeHtml(job.city)}, ${escapeHtml(job.district)}</p>
      <div class="admin-actions">
        <button class="approve-btn" data-id="${job.id}">Approve</button>
        <button class="reject-btn" data-id="${job.id}">Reject</button>
      </div>
    </article>
  `).join("");

  list.querySelectorAll(".approve-btn").forEach(btn => {
    btn.addEventListener("click", () => updateStatus(btn.dataset.id, "approved"));
  });

  list.querySelectorAll(".reject-btn").forEach(btn => {
    btn.addEventListener("click", () => updateStatus(btn.dataset.id, "rejected"));
  });
}

async function loadRemoteJobs() {
  const { data, error } = await supabaseClient
    .from("jobs")
    .select("*")
    .eq("scope", "remote")
    .eq("status", "approved")
    .gt("expires_at", new Date().toISOString())
    .order("created_at", { ascending: false });

  if (error) {
    remoteList.innerHTML = "<p>Could not load remote jobs.</p>";
    console.error(error);
    return;
  }

  remoteListHeading.textContent = `Live remote jobs (${data.length})`;

  if (data.length === 0) {
    remoteList.innerHTML = "<p>No remote jobs posted yet.</p>";
    return;
  }

  remoteList.innerHTML = data.map(job => `
    <article class="admin-card">
      <h3>${escapeHtml(job.title)}</h3>
      <p>${escapeHtml(job.company)} · ${escapeHtml(job.city)}</p>
      <div class="admin-actions">
        <button class="reject-btn" data-id="${job.id}">Remove</button>
      </div>
    </article>
  `).join("");

  remoteList.querySelectorAll(".reject-btn").forEach(btn => {
    btn.addEventListener("click", () => {
      if (confirm("Remove this remote job from the site?")) {
        updateStatus(btn.dataset.id, "rejected");
      }
    });
  });
}

async function updateStatus(id, newStatus) {
  const { error } = await supabaseClient
    .from("jobs")
    .update({ status: newStatus })
    .eq("id", id);

  if (error) {
    alert("Something went wrong. Please try again.");
    console.error(error);
    return;
  }

  loadPending();
  loadRemoteJobs();
}

async function setReplied(id, value) {
  const { error } = await supabaseClient
    .from("feedback")
    .update({ replied: value })
    .eq("id", id);

  if (error) {
    alert("Something went wrong. Please try again.");
    console.error(error);
    return;
  }

  loadFeedback();
}

async function loadFeedback() {
  const { data, error } = await supabaseClient
    .from("feedback")
    .select("*")
    .order("replied", { ascending: true })
    .order("created_at", { ascending: false });

  if (error) {
    feedbackList.innerHTML = "<p>Could not load feedback.</p>";
    console.error(error);
    return;
  }

  const newCount = data.filter(fb => !fb.replied).length;
  feedbackHeading.textContent = `Feedback (${newCount} new, ${data.length} total)`;

  if (data.length === 0) {
    feedbackList.innerHTML = "<p>No feedback yet.</p>";
    return;
  }

  feedbackList.innerHTML = data.map(fb => {
    const name = fb.name || "Anonymous";

    const emailSubject = encodeURIComponent("Re: your feedback on All Job Alert SL");
    const emailBody = encodeURIComponent(
      `Hello ${fb.name || "there"},\n\nThank you for your feedback on All Job Alert SL.\n\n\n\nYou wrote:\n${fb.message}`
    );
    const emailButton = fb.email
      ? `<a class="reply-link" href="${escapeHtml(`mailto:${fb.email}?subject=${emailSubject}&body=${emailBody}`)}">Reply by email</a>`
      : "";

    const waText = encodeURIComponent(`Hello ${fb.name || "there"}, thank you for your feedback on All Job Alert SL. `);
    const waButton = fb.whatsapp
      ? `<a class="reply-link" href="${escapeHtml(`https://wa.me/${toWhatsappNumber(fb.whatsapp)}?text=${waText}`)}" target="_blank" rel="noopener noreferrer">Reply on WhatsApp</a>`
      : "";

    const contactLine = [
      fb.email ? `Email: ${escapeHtml(fb.email)}` : "",
      fb.whatsapp ? `WhatsApp: ${escapeHtml(fb.whatsapp)}` : ""
    ].filter(Boolean).join(" · ");

    const noContactNote = (!fb.email && !fb.whatsapp)
      ? `<p><em>No contact details left, so a reply is not possible.</em></p>`
      : "";

    return `
      <article class="admin-card">
        <p><strong>${escapeHtml(name)}</strong> · ${fb.replied ? "Replied" : "New"}</p>
        ${contactLine ? `<p>${contactLine}</p>` : ""}
        <p><span class="job-type">${escapeHtml(fb.reason)}</span></p>
        <p class="job-description">${escapeHtml(fb.message)}</p>
        ${noContactNote}
        <div class="admin-actions">
          ${emailButton}
          ${waButton}
          <button class="replied-btn" data-id="${fb.id}" data-replied="${fb.replied ? "true" : "false"}">
            ${fb.replied ? "Mark as not replied" : "Mark as replied"}
          </button>
        </div>
      </article>
    `;
  }).join("");

  feedbackList.querySelectorAll(".replied-btn").forEach(btn => {
    btn.addEventListener("click", () => {
      setReplied(btn.dataset.id, btn.dataset.replied !== "true");
    });
  });
}

regionSelect.addEventListener("change", function () {
  if (regionSelect.value === "Other") {
    regionOther.style.display = "block";
    regionOther.setAttribute("required", "true");
  } else {
    regionOther.style.display = "none";
    regionOther.removeAttribute("required");
    regionOther.value = "";
  }
});

remoteForm.addEventListener("submit", async function (event) {
  event.preventDefault();

  const newRemoteJob = {
    title: document.getElementById("r-title").value,
    company: document.getElementById("r-company").value,
    city: regionSelect.value === "Other" ? regionOther.value : regionSelect.value,
    district: "Remote",
    type: document.getElementById("r-type").value,
    deadline: document.getElementById("r-deadline").value || null,
    description: document.getElementById("r-description").value,
    how_to_apply: document.getElementById("r-apply").value,
    source: document.getElementById("r-source").value || null,
    image_url: null,
    category: "Job Vacancy",
    scope: "remote",
    status: "approved"
  };

  const { error } = await supabaseClient.from("jobs").insert([newRemoteJob]);

  if (error) {
    console.error(error);
    remoteStatus.textContent = "Something went wrong. Please try again.";
    remoteStatus.style.color = "red";
  } else {
    remoteStatus.textContent = "Remote job posted.";
    remoteStatus.style.color = "green";
    remoteForm.reset();
    regionOther.style.display = "none";
    regionOther.removeAttribute("required");
    loadRemoteJobs();
  }
});

loadPending();
loadRemoteJobs();
loadFeedback();