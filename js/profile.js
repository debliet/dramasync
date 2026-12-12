/* ==================================
   ELEMENTS
================================== */

const profileClient = window.supabaseClient;

let currentProfileUserId = null;

const profileName = document.querySelector("#profile-name");
const profileUsername = document.querySelector("#profile-username");
const profileAvatar = document.querySelector("#profile-avatar");
const profileBio = document.querySelector("#profile-bio");

const profileSeriesList = document.querySelector("#profile-series-list");

const profileFeedback = document.querySelector("#profile-feedback");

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
   PROFILE SERIES DETAILS
================================== */

const PROFILE_SERIES_API =
    "https://dramasync-api.lais-deboranasc.workers.dev/tv";

async function loadProfileSeriesDetails(
    show,
    titleElement,
    detailsElement,
    progressElement
) {
    try {
        const response = await fetch(
            `${PROFILE_SERIES_API}/${show.tmdb_id}`
        );

        if (!response.ok) {
            throw new Error("Falha ao carregar série.");
        }

        const data = await response.json();

        const seasons = data.totalSeasons;
        const episodes = data.totalEpisodes;
        const year = data.firstAirDate?.slice(0, 4);

        if (
            !Number.isInteger(seasons) ||
            !Number.isInteger(episodes)
        ) {
            throw new Error("Detalhes inválidos.");
        }

        const { count, error } = await profileClient
            .from("watched_episodes")
            .select("*", {
                count: "exact",
                head: true
            })
            .eq("user_id", currentProfileUserId)
            .eq("tmdb_id", show.tmdb_id);

        if (error) throw error;

        const watched = count ?? 0;

        const seasonLabel =
            seasons === 1 ? "temporada" : "temporadas";

        titleElement.textContent = year
            ? `${show.title} (${year})`
            : show.title;

        detailsElement.textContent =
            `${seasons} ${seasonLabel} · ` +
            `${watched}/${episodes} episódios`;

        progressElement.max = Math.max(episodes, 1);
        progressElement.value = Math.min(watched, episodes);

    } catch (error) {
        console.error("Profile series details error:", error);

        detailsElement.textContent =
            "Progresso indisponível";

        progressElement.max = 1;
        progressElement.value = 0;
    }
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

        const details = document.createElement("p");
        details.className = "series-detail";
        details.textContent = "Carregando detalhes...";

        const progressBar = document.createElement("progress");
        progressBar.className = "series-progress-bar";
        progressBar.max = 1;
        progressBar.value = 0;
        progressBar.setAttribute(
            "aria-label",
            `Progresso de ${show.title}`
        );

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

        info.append(
            title,
            details,
            progressBar,
            status,
            detailsLink
        );

        card.appendChild(info);

        item.appendChild(card);
        profileSeriesList.appendChild(item);

        loadProfileSeriesDetails(
            show,
            title,
            details,
            progressBar
        );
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

        currentProfileUserId = user.id;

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