/* ==================================
   ELEMENTS
================================== */

const profileClient = window.supabaseClient;

const profileName = document.querySelector("#profile-name");
const profileUsername = document.querySelector("#profile-username");
const profileAvatar = document.querySelector("#profile-avatar");
const profileBio = document.querySelector("#profile-bio");

const profileSeriesList =
    document.querySelector("#profile-series-list");

const profileFeedback =
    document.querySelector("#profile-feedback");

/* ==================================
   RENDER PROFILE
================================== */

function renderProfile(profile) {
    const displayName = profile.display_name || "Usuário";

    profileName.textContent = displayName;

    profileUsername.textContent =
        profile.username ? `@${profile.username}` : "";

    
    profileAvatar.replaceChildren();

    if (profile.avatar_path) {
        const { data } = profileClient.storage
            .from("avatars")
            .getPublicUrl(profile.avatar_path);

        const image = document.createElement("img");

        image.src = data.publicUrl;
        image.alt = "";

        image.addEventListener("error", () => {
            profileAvatar.textContent =
                displayName.charAt(0).toUpperCase();
        });

        profileAvatar.appendChild(image);

    } else {
        profileAvatar.textContent =
            displayName.charAt(0).toUpperCase();
    }

    const bio = profile.bio?.trim() || "";

    profileBio.textContent = bio;
    profileBio.hidden = !bio;
}

/* ==================================
   RENDER USER SERIES
================================== */

function renderProfileSeries(shows) {
    profileSeriesList.replaceChildren();

    if (shows.length === 0) {
        const empty = document.createElement("li");

        empty.className = "library-empty";
        empty.textContent =
            "Você ainda não adicionou nenhuma série.";

        profileSeriesList.appendChild(empty);
        return;
    }

    shows.forEach((show) => {
        const item = document.createElement("li");

        const card = document.createElement("article");
        card.className = "series-card";

        if (show.poster_url) {
            const poster = document.createElement("img");

            poster.className = "series-poster";
            poster.src = show.poster_url;
            poster.alt = `Pôster de ${show.title}`;
            poster.loading = "lazy";

            card.appendChild(poster);
        }

        const info = document.createElement("div");
        info.className = "series-info";

        const title = document.createElement("h3");
        title.className = "series-title";
        title.textContent = show.title;

        const status = document.createElement("p");
        status.className = "series-status";

        status.textContent =
            show.status === "completed"
                ? "Concluída"
                : "Assistindo";

        const detailsLink = document.createElement("a");

        detailsLink.href =
            `series-details.html?id=${encodeURIComponent(show.tmdb_id)}`;

        detailsLink.className =
            "series-button series-details-link";

        detailsLink.textContent = "Ver episódios";

        info.append(title, status, detailsLink);
        card.appendChild(info);

        item.appendChild(card);
        profileSeriesList.appendChild(item);
    });
}

/* ==================================
   LOAD PROFILE FROM SUPABASE
================================== */

async function loadProfile() {
    try {
        if (!profileClient) {
            throw new Error("Supabase indisponível.");
        }

        const {
            data: { user },
            error: authError
        } = await profileClient.auth.getUser();

        if (authError || !user) {
            window.location.replace("index.html");
            return;
        }

        // Load user profile
        const { data: profile, error: profileError } =
            await profileClient
                .from("profiles")
                .select("display_name, username, bio, avatar_path")
                .eq("id", user.id)
                .single();

        if (profileError) throw profileError;

        renderProfile(profile);

        // Load user's library
        const { data: shows, error: libraryError } =
            await profileClient
                .from("library_items")
                .select("tmdb_id, title, poster_url, status")
                .eq("user_id", user.id)
                .order("created_at", { ascending: false });

        if (libraryError) throw libraryError;

        renderProfileSeries(shows || []);

        profileFeedback.textContent = "";

    } catch (error) {
        console.error("Load profile error:", error);

        profileFeedback.textContent =
            "Não foi possível carregar o perfil.";
    }
}

/* ==================================
   INITIALIZE
================================== */

loadProfile();