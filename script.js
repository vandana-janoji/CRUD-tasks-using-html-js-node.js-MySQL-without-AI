const form = document.getElementById("user-form");
const list = document.getElementById("user-list");
const notice = document.getElementById("notice");
const formError = document.getElementById("form-error");
const count = document.getElementById("user-count");
const emptyState = document.getElementById("empty-state");
const passwordInput = document.getElementById("password");
const submitButton = document.getElementById("submit-button");
const cancelEditButton = document.getElementById("cancel-edit");

let editingId = null;

async function requestJson(url, options = {}) {
  let response;
  try {
    response = await fetch(url, options);
  } catch {
    throw new Error("Could not reach the server. Make sure it is running and try again.");
  }

  let payload;
  try {
    payload = await response.json();
  } catch {
    throw new Error("The server returned an unreadable response.");
  }
  if (!response.ok) {
    throw new Error(payload.error || "The request could not be completed.");
  }
  return payload;
}

function showNotice(message, isError = false) {
  notice.textContent = message;
  notice.classList.toggle("notice-error", isError);
  notice.hidden = !message;
}

function clearFormError() {
  formError.textContent = "";
  formError.hidden = true;
}

function showFormError(message) {
  formError.textContent = message;
  formError.hidden = false;
}

function getFormValues() {
  return {
    firstName: form.elements.firstName.value.trim(),
    lastName: form.elements.lastName.value.trim(),
    emailId: form.elements.emailId.value.trim(),
    password: form.elements.password.value,
  };
}

function renderUsers(users) {
  list.replaceChildren();
  count.textContent = String(users.length);
  emptyState.hidden = users.length > 0;

  for (const user of users) {
    const row = document.createElement("tr");
    const nameCell = document.createElement("td");
    const name = document.createElement("div");
    const avatar = document.createElement("span");
    const fullName = document.createElement("span");
    const emailCell = document.createElement("td");
    const actionCell = document.createElement("td");
    const actions = document.createElement("div");
    const editButton = document.createElement("button");
    const deleteButton = document.createElement("button");

    name.className = "person-name";
    avatar.className = "avatar";
    avatar.textContent = `${user.firstName.charAt(0)}${user.lastName.charAt(0)}`.toUpperCase();
    avatar.setAttribute("aria-hidden", "true");
    fullName.className = "name-label";
    fullName.textContent = `${user.firstName} ${user.lastName}`;
    name.append(avatar, fullName);
    nameCell.append(name);
    emailCell.className = "email-cell";
    emailCell.textContent = user.emailId;

    actions.className = "row-actions";
    editButton.type = "button";
    editButton.className = "text-button";
    editButton.textContent = "Edit";
    editButton.setAttribute("aria-label", `Edit ${user.firstName} ${user.lastName}`);
    editButton.addEventListener("click", () => beginEdit(user));
    deleteButton.type = "button";
    deleteButton.className = "text-button delete-button";
    deleteButton.textContent = "Delete";
    deleteButton.setAttribute("aria-label", `Delete ${user.firstName} ${user.lastName}`);
    deleteButton.addEventListener("click", () => deleteUser(user));
    actions.append(editButton, deleteButton);
    actionCell.append(actions);
    row.append(nameCell, emailCell, actionCell);
    list.append(row);
  }
}

async function loadUsers() {
  const payload = await requestJson("/api/users");
  renderUsers(payload.data);
}

function resetForm() {
  editingId = null;
  form.reset();
  form.elements.firstName.focus();
  document.getElementById("form-eyebrow").textContent = "GET STARTED";
  document.getElementById("form-title").textContent = "Create an account";
  document.getElementById("form-description").textContent = "Add someone new to your directory.";
  document.getElementById("password-hint").textContent = "· At least 8 characters";
  passwordInput.required = true;
  passwordInput.autocomplete = "new-password";
  passwordInput.placeholder = "Create a secure password";
  submitButton.innerHTML = 'Create account <span aria-hidden="true">→</span>';
  cancelEditButton.hidden = true;
  clearFormError();
}

function beginEdit(user) {
  editingId = user.id;
  form.elements.firstName.value = user.firstName;
  form.elements.lastName.value = user.lastName;
  form.elements.emailId.value = user.emailId;
  passwordInput.value = "";
  passwordInput.required = false;
  passwordInput.autocomplete = "new-password";
  passwordInput.placeholder = "Leave blank to keep current password";
  document.getElementById("form-eyebrow").textContent = "UPDATE DETAILS";
  document.getElementById("form-title").textContent = "Edit account";
  document.getElementById("form-description").textContent = "Make changes to this account.";
  document.getElementById("password-hint").textContent = "· Optional when editing";
  submitButton.innerHTML = 'Save changes <span aria-hidden="true">→</span>';
  cancelEditButton.hidden = false;
  clearFormError();
  showNotice("");
  form.elements.firstName.focus();
  document.querySelector(".form-card").scrollIntoView({ behavior: "smooth", block: "start" });
}

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  clearFormError();
  showNotice("");

  if (!form.reportValidity()) {
    return;
  }
  const values = getFormValues();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(values.emailId)) {
    showFormError("Enter a valid email address.");
    form.elements.emailId.focus();
    return;
  }
  if (values.firstName.length > 80 || values.lastName.length > 80) {
    showFormError("Names must be 80 characters or fewer.");
    return;
  }
  if (values.password && new TextEncoder().encode(values.password).length > 72) {
    showFormError("Password must be no more than 72 bytes.");
    return;
  }

  const wasEditing = editingId !== null;
  const body = { ...values };
  if (wasEditing && body.password.length === 0) {
    delete body.password;
  }
  submitButton.disabled = true;
  try {
    const payload = await requestJson(
      wasEditing ? `/api/users/${editingId}` : "/api/users",
      {
        method: wasEditing ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      },
    );
    resetForm();
    await loadUsers();
    showNotice(payload.message);
  } catch (error) {
    showFormError(error.message);
  } finally {
    submitButton.disabled = false;
  }
});

async function deleteUser(user) {
  if (!window.confirm(`Delete the account for ${user.firstName} ${user.lastName}?`)) {
    return;
  }
  showNotice("");
  try {
    const payload = await requestJson(`/api/users/${user.id}`, { method: "DELETE" });
    if (editingId === user.id) {
      resetForm();
    }
    await loadUsers();
    showNotice(payload.message);
  } catch (error) {
    showNotice(error.message, true);
  }
}

cancelEditButton.addEventListener("click", resetForm);
document.getElementById("refresh-button").addEventListener("click", async () => {
  showNotice("");
  try {
    await loadUsers();
    showNotice("Directory refreshed.");
  } catch (error) {
    showNotice(error.message, true);
  }
});

loadUsers().catch((error) => showNotice(error.message, true));
