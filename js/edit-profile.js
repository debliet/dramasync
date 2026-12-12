
/* ==================================
   ELEMENTS
================================== */

const editClient = window.supabaseClient;

const profileForm = document.querySelector(".profile-form");
const passwordForm = document.querySelector(".password-form");

const nameInput = document.querySelector("#profile-name");
const bioInput = document.querySelector("#profile-bio");
const emailInput = document.querySelector("#profile-email");

const profileAvatar = document.querySelector("#edit-profile-avatar");

const avatarInput = document.querySelector("#profile-avatar-input");

const removeAvatarButton = document.querySelector("#remove-avatar-button");

const avatarFeedback = document.querySelector("#avatar-feedback");

const profileFeedback = document.querySelector("#profile-save-feedback");

const passwordFeedback = document.querySelector(".edit-feedback");

const profileSubmit = profileForm.querySelector('[type="submit"]');

let currentUserId = null;
let currentAvatarPath = null;

/* ==================================
   RENDER AVATAR
================================== */

function renderEditAvatar() {
    const displayName = nameInput.value.trim() || "Usuário";
    const initial = displayName.charAt(0).toUpperCase();

    profileAvatar.replaceChildren();

    if (!currentAvatarPath) {
        profileAvatar.textContent = initial;
        return;
    }

    const { data } = editClient.storage
        .from("avatars")
        .getPublicUrl(currentAvatarPath);

    const image = document.createElement("img");

    image.src = data.publicUrl;
    image.alt = "";

    image.addEventListener("error", () => {
        profileAvatar.textContent = initial;
    });

    profileAvatar.appendChild(image);
}

/* ==================================
   LOAD PROFILE
================================== */

async function loadEditProfile() {
    profileSubmit.disabled = true;
    avatarInput.disabled = true;

    profileFeedback.textContent =
        "Carregando suas informações...";

    try {
        if (!editClient) {
            throw new Error("Supabase indisponível.");
        }

        const {
            data: { user },
            error: authError
        } = await editClient.auth.getUser();

        if (authError || !user) {
            window.location.replace("index.html");
            return;
        }

        currentUserId = user.id;

        const { data: profile, error: profileError } =
            await editClient
                .from("profiles")
                .select("display_name, bio, avatar_path")
                .eq("id", currentUserId)
                .single();

        if (profileError) throw profileError;

        nameInput.value = profile.display_name || "";
        bioInput.value = profile.bio || "";
        emailInput.value = user.email || "";

        currentAvatarPath = profile.avatar_path;

        renderEditAvatar();

        removeAvatarButton.disabled = !currentAvatarPath;

        profileFeedback.textContent = "";
        profileSubmit.disabled = false;
        avatarInput.disabled = false;

    } catch (error) {
        console.error("Load profile error:", error);

        profileFeedback.textContent =
            "Não foi possível carregar seu perfil.";
    }
}

/* ==================================
   UPDATE NAME AND BIO
================================== */

profileForm.addEventListener("submit", async (event) => {
    event.preventDefault();

    if (!currentUserId) {
        profileFeedback.textContent =
            "Seu perfil ainda não foi carregado.";
        return;
    }

    const displayName = nameInput.value.trim();
    const bio = bioInput.value.trim();

    if (!displayName || displayName.length > 80) {
        profileFeedback.textContent =
            "Informe um nome com até 80 caracteres.";
        return;
    }

    if (bio.length > 160) {
        profileFeedback.textContent =
            "A biografia deve ter até 160 caracteres.";
        return;
    }

    profileSubmit.disabled = true;
    profileFeedback.textContent = "Salvando alterações...";

    try {
        const { error } = await editClient
            .from("profiles")
            .update({
                display_name: displayName,
                bio: bio || null
            })
            .eq("id", currentUserId)
            .select("id")
            .single();

        if (error) throw error;

        renderEditAvatar();

        profileFeedback.textContent =
            "Perfil atualizado com sucesso!";

    } catch (error) {
        console.error("Update profile error:", error);

        profileFeedback.textContent =
            "Não foi possível salvar as alterações.";

    } finally {
        profileSubmit.disabled = false;
    }
});

/* ==================================
   UPLOAD PROFILE PHOTO
================================== */

avatarInput.addEventListener("change", async () => {
    const file = avatarInput.files?.[0];

    if (!file) return;

    if (!currentUserId) {
        avatarFeedback.textContent =
            "Seu perfil ainda não foi carregado.";
        avatarInput.value = "";
        return;
    }

    const extensions = {
        "image/jpeg": "jpg",
        "image/png": "png",
        "image/webp": "webp"
    };

    const extension = extensions[file.type];

    if (!extension) {
        avatarFeedback.textContent =
            "Escolha uma imagem JPG, PNG ou WebP.";
        avatarInput.value = "";
        return;
    }

    if (file.size > 5 * 1024 * 1024) {
        avatarFeedback.textContent =
            "A imagem deve ter no máximo 5 MB.";
        avatarInput.value = "";
        return;
    }

    avatarInput.disabled = true;
    removeAvatarButton.disabled = true;

    avatarFeedback.textContent = "Enviando foto...";

    // Unique name prevents old image caching
    const newPath =
        `${currentUserId}/${crypto.randomUUID()}.${extension}`;

    const previousPath = currentAvatarPath;
    let uploaded = false;

    try {
        const { error: uploadError } = await editClient.storage
            .from("avatars")
            .upload(newPath, file, {
                contentType: file.type,
                upsert: false
            });

        if (uploadError) throw uploadError;

        uploaded = true;

        const { error: updateError } = await editClient
            .from("profiles")
            .update({ avatar_path: newPath })
            .eq("id", currentUserId)
            .select("id")
            .single();

        if (updateError) throw updateError;

        currentAvatarPath = newPath;
        renderEditAvatar();

        avatarFeedback.textContent =
            "Foto atualizada com sucesso!";

        // Delete previous photo after saving the new one
        if (
            previousPath &&
            previousPath.startsWith(`${currentUserId}/`)
        ) {
            const { error: removeError } =
                await editClient.storage
                    .from("avatars")
                    .remove([previousPath]);

            if (removeError) {
                console.warn(
                    "Could not remove previous avatar:",
                    removeError
                );
            }
        }

    } catch (error) {
        console.error("Avatar upload error:", error);

        // Clean up the new file if saving the profile failed
        if (uploaded) {
            const { error: cleanupError } =
                await editClient.storage
                    .from("avatars")
                    .remove([newPath]);

            if (cleanupError) {
                console.warn("Avatar cleanup error:", cleanupError);
            }
        }

        avatarFeedback.textContent =
            "Não foi possível salvar a foto. Tente novamente.";

    } finally {
        avatarInput.disabled = false;
        avatarInput.value = "";
        removeAvatarButton.disabled = !currentAvatarPath;
    }
});

/* ==================================
   REMOVE PROFILE PHOTO
================================== */

removeAvatarButton.addEventListener("click", async () => {
    if (!currentUserId || !currentAvatarPath) return;

    const confirmed = window.confirm(
        "Deseja remover sua foto de perfil?"
    );

    if (!confirmed) return;

    const photoPath = currentAvatarPath;

    // Only remove files from the user's own folder
    if (!photoPath.startsWith(`${currentUserId}/`)) {
        avatarFeedback.textContent =
            "Não foi possível identificar sua foto.";
        return;
    }

    removeAvatarButton.disabled = true;
    avatarInput.disabled = true;

    avatarFeedback.textContent = "Removendo foto...";

    try {
        // Remove the photo reference from the profile
        const { error: profileError } = await editClient
            .from("profiles")
            .update({
                avatar_path: null
            })
            .eq("id", currentUserId)
            .eq("avatar_path", photoPath)
            .select("id")
            .single();

        if (profileError) throw profileError;

        currentAvatarPath = null;

        // Restore the avatar with the initial
        renderEditAvatar();

        // Delete the actual file from Supabase Storage
        const { error: removeError } = await editClient.storage
            .from("avatars")
            .remove([photoPath]);

        if (removeError) {
            console.error("Storage removal error:", removeError);

            avatarFeedback.textContent =
                "Foto retirada do perfil, mas não foi possível excluir o arquivo do armazenamento.";

            return;
        }

        avatarFeedback.textContent =
            "Foto removida com sucesso!";

    } catch (error) {
        console.error("Remove avatar error:", error);

        avatarFeedback.textContent =
            "Não foi possível remover a foto.";

    } finally {
        avatarInput.disabled = false;
        removeAvatarButton.disabled = !currentAvatarPath;
    }
});

/* ==================================
   PASSWORD - NOT IMPLEMENTED YET
================================== */

passwordForm.addEventListener("submit", (event) => {
    event.preventDefault();

    const newPassword =
        document.querySelector("#new-password");

    const confirmPassword =
        document.querySelector("#confirm-password");

    if (newPassword.value !== confirmPassword.value) {
        passwordFeedback.textContent =
            "As novas senhas precisam ser iguais.";

        confirmPassword.focus();
        return;
    }

    passwordFeedback.textContent =
        "A alteração de senha ainda não está disponível. Sua senha não foi modificada.";
});

/* ==================================
   INITIALIZE
================================== */

loadEditProfile();