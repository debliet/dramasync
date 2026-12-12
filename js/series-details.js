
/* ==================================
   CONFIGURATION
================================== */

const API_URL =
    "https://dramasync-api.lais-deboranasc.workers.dev/tv";

const detailsClient = window.supabaseClient;

const params = new URLSearchParams(window.location.search);
const seriesId = Number(params.get("id"));

/* ==================================
   ELEMENTS
================================== */

const feedback = document.querySelector("#details-feedback");
const content = document.querySelector("#details-content");

const title = document.querySelector("#details-title");
const poster = document.querySelector("#details-poster");

const detailsSeasons = document.querySelector("#details-seasons");
const detailsEpisodes = document.querySelector("#details-episodes");

const seasonSelect = document.querySelector("#season-select");
const episodeSelect = document.querySelector("#episode-select");

const episodeTitle = document.querySelector("#episode-title");
const episodeStill = document.querySelector("#episode-still");
const watchedCheckbox = document.querySelector("#episode-watched");

const progressText = document.querySelector("#progress-text");
const progressBar = document.querySelector("#watch-progress");

const episodesFeedback = document.querySelector("#episodes-feedback");

const commentForm = document.querySelector("#comment-form");
const commentInput = document.querySelector("#comment-input");
const commentsList = document.querySelector("#comments-list");
const commentsEmpty = document.querySelector("#comments-empty");
const commentsEmptyMessage = document.querySelector("#comments-empty-message");


const seriesMenuButton = document.querySelector("#series-menu-button");
const seriesMenuOptions = document.querySelector("#series-menu-options");
const removeSeriesButton = document.querySelector("#remove-series-button");

/* ==================================
   STATE
================================== */

let currentUserId = null;
let totalEpisodes = 0;
let currentSeason = 0;
let currentEpisodes = [];

let watchedEpisodes = new Set();
let commentsRequestId = 0;

let currentLibraryItem = null;

/* ==================================
   EPISODE PROGRESS
================================== */

function getEpisodeKey(season, episode) {
    return `${season}:${episode}`;
}

function getLastWatchedEpisode() {
    const episodes = [...watchedEpisodes]
        .map((key) => {
            const [season, episode] = key
                .split(":")
                .map(Number);

            return { season, episode };
        })
        .filter(({ season, episode }) =>
            season > 0 && episode > 0
        );

    if (episodes.length === 0) {
        return null;
    }

    episodes.sort((a, b) =>
        b.season - a.season ||
        b.episode - a.episode
    );

    return episodes[0];
}

function updateProgress() {
    const watched = watchedEpisodes.size;

    progressText.textContent =
        `${watched}/${totalEpisodes} assistidos`;

    progressBar.max = Math.max(totalEpisodes, 1);
    progressBar.value = Math.min(watched, totalEpisodes);
}

/* ==================================
   UPDATE SERIES STATUS
================================== */

async function updateSeriesStatus() {
    if (!totalEpisodes || !currentUserId) return;

    const status =
        watchedEpisodes.size >= totalEpisodes
            ? "completed"
            : "watching";

    const { error } = await detailsClient
        .from("library_items")
        .update({ status })
        .eq("user_id", currentUserId)
        .eq("tmdb_id", seriesId);

    if (error) throw error;
}

async function loadWatchedEpisodes() {
    const { data, error } = await detailsClient
        .from("watched_episodes")
        .select("season_number, episode_number")
        .eq("user_id", currentUserId)
        .eq("tmdb_id", seriesId);

    if (error) throw error;

    watchedEpisodes = new Set(
        (data || []).map((episode) =>
            getEpisodeKey(
                episode.season_number,
                episode.episode_number
            )
        )
    );

    updateProgress();
}

watchedCheckbox.addEventListener("change", async () => {
    const season = currentSeason;
    const number = Number(episodeSelect.value);
    const watched = watchedCheckbox.checked;

    if (!Number.isInteger(number) || number <= 0) return;

    watchedCheckbox.disabled = true;
    episodeSelect.disabled = true;
    seasonSelect.disabled = true;

    episodesFeedback.textContent = "Salvando progresso...";

    try {
        let result;

        if (watched) {
            result = await detailsClient
                .from("watched_episodes")
                .insert({
                    user_id: currentUserId,
                    tmdb_id: seriesId,
                    season_number: season,
                    episode_number: number
                });
        } else {
            result = await detailsClient
                .from("watched_episodes")
                .delete()
                .eq("user_id", currentUserId)
                .eq("tmdb_id", seriesId)
                .eq("season_number", season)
                .eq("episode_number", number);
        }

        if (result.error) throw result.error;

        const key = getEpisodeKey(season, number);

        if (watched) {
            watchedEpisodes.add(key);
        } else {
            watchedEpisodes.delete(key);
        }

        updateProgress();

        await updateSeriesStatus();

        episodesFeedback.textContent = "";
        loadComments();

    } catch (error) {
        console.error("Save episode error:", error);

        watchedCheckbox.checked = !watched;

        episodesFeedback.textContent =
            "Não foi possível salvar o progresso.";

    } finally {
        watchedCheckbox.disabled = false;
        episodeSelect.disabled = false;
        seasonSelect.disabled = false;
    }
});

/* ==================================
   COMMENTS
================================== */

function renderComments(comments, authorNames = new Map()) {
    commentsList.replaceChildren();

    commentsEmpty.hidden = comments.length > 0;
    commentsEmpty.classList.toggle(
        "is-empty",
        comments.length === 0
    );

    commentsEmptyMessage.textContent = "";

    comments.forEach((comment) => {
        const item = document.createElement("li");

        const author = document.createElement("strong");

        author.textContent =
            comment.user_id === currentUserId
                ? "Você"
                : (authorNames.get(comment.user_id) || "Amigo");

        const text = document.createElement("p");
        text.textContent = comment.body;

        item.append(author, text);
        commentsList.appendChild(item);
    });
}

async function loadComments() {
    const requestId = ++commentsRequestId;

    const season = currentSeason;
    const episode = Number(episodeSelect.value);

    commentsList.replaceChildren();

    if (!Number.isInteger(episode) || episode <= 0) {
        commentsEmpty.hidden = true;
        return;
    }

    commentsEmpty.hidden = false;
    commentsEmpty.classList.remove("is-empty");
    commentsEmptyMessage.textContent = "Carregando comentários...";

    try {
        // RLS decides which comments this user can read
        const { data, error } = await detailsClient
            .from("comments")
            .select("id, user_id, body, created_at")
            .eq("tmdb_id", seriesId)
            .eq("season_number", season)
            .eq("episode_number", episode)
            .order("created_at", { ascending: true });

        if (error) throw error;

        if (requestId !== commentsRequestId) return;

        // Find the authors of visible comments
        const authorIds = [
            ...new Set(
                (data || [])
                    .map((comment) => comment.user_id)
                    .filter((id) => id !== currentUserId)
            )
        ];

        const authorNames = new Map();

        if (authorIds.length > 0) {
            const { data: profiles, error: profilesError } =
                await detailsClient
                    .from("profiles")
                    .select("id, display_name, username")
                    .in("id", authorIds);

            if (profilesError) throw profilesError;

            (profiles || []).forEach((profile) => {
                authorNames.set(
                    profile.id,
                    `${profile.display_name} (@${profile.username})`
                );
            });
        }

        // Ignore an outdated response after switching episodes
        if (
            requestId !== commentsRequestId ||
            season !== currentSeason ||
            episode !== Number(episodeSelect.value)
        ) {
            return;
        }

        renderComments(data || [], authorNames);

    } catch (error) {
        console.error("Load comments error:", error);

        if (requestId === commentsRequestId) {
            commentsEmpty.hidden = false;
            commentsEmpty.classList.remove("is-empty");
            commentsEmptyMessage.textContent =
                "Não foi possível carregar os comentários.";
        }
    }
}

commentForm.addEventListener("submit", async (event) => {
    event.preventDefault();

    const text = commentInput.value.trim();
    const season = currentSeason;
    const episode = Number(episodeSelect.value);

    if (!text || !Number.isInteger(episode) || episode <= 0) {
        return;
    }

    if (text.length > 500) {
        episodesFeedback.textContent =
            "O comentário pode ter no máximo 500 caracteres.";
        return;
    }

    const submitButton =
        commentForm.querySelector('[type="submit"]');

    commentInput.disabled = true;

    if (submitButton) {
        submitButton.disabled = true;
    }

    episodesFeedback.textContent = "Salvando comentário...";

    try {
        const { error } = await detailsClient
            .from("comments")
            .insert({
                user_id: currentUserId,
                tmdb_id: seriesId,
                season_number: season,
                episode_number: episode,
                body: text
            });

        if (error) throw error;

        commentInput.value = "";
        episodesFeedback.textContent = "";

        await loadComments();

    } catch (error) {
        console.error("Save comment error:", error);

        episodesFeedback.textContent =
            "Não foi possível salvar o comentário.";

    } finally {
        commentInput.disabled = false;

        if (submitButton) {
            submitButton.disabled = false;
        }
    }
});

/* ==================================
   SELECTED EPISODE
================================== */

function renderSelectedEpisode() {
    const episode = currentEpisodes.find(
        (item) => item.number === Number(episodeSelect.value)
    );

    if (!episode) {
        watchedCheckbox.disabled = true;
        return;
    }

    episodeTitle.textContent =
        `E${String(episode.number).padStart(2, "0")} · ${episode.title}`;

    if (episode.still) {
        episodeStill.src = episode.still;
        episodeStill.alt =
            `Imagem do episódio ${episode.number}`;
        episodeStill.hidden = false;
    } else {
        episodeStill.hidden = true;
        episodeStill.removeAttribute("src");
    }

    const key = getEpisodeKey(
        currentSeason,
        episode.number
    );

    watchedCheckbox.checked = watchedEpisodes.has(key);
    watchedCheckbox.disabled = false;

    episodesFeedback.textContent = "";

    loadComments();
}

episodeSelect.addEventListener(
    "change",
    renderSelectedEpisode
);

/* ==================================
   SEASONS
================================== */

async function loadSeason(season, selectedEpisode = null) {
    currentSeason = season;
    currentEpisodes = [];

    // Invalidate pending comment requests
    commentsRequestId++;

    seasonSelect.disabled = true;
    episodeSelect.disabled = true;
    episodeSelect.replaceChildren();

    episodeTitle.textContent = "";
    episodeStill.hidden = true;
    watchedCheckbox.disabled = true;

    commentsList.replaceChildren();
    commentsEmpty.hidden = true;

    episodesFeedback.textContent =
        "Carregando episódios...";

    try {
        const response = await fetch(
            `${API_URL}/${seriesId}/season/${season}`
        );

        if (!response.ok) {
            throw new Error("Falha ao carregar temporada.");
        }

        const data = await response.json();

        currentEpisodes = data.episodes || [];

        currentEpisodes.forEach((episode) => {
            const option = document.createElement("option");

            option.value = episode.number;
            option.textContent = `Episódio ${episode.number}`;

            episodeSelect.appendChild(option);
        });

        episodesFeedback.textContent = "";

        
        if (currentEpisodes.length > 0) {
            episodeSelect.disabled = false;

            if (selectedEpisode !== null) {
                const episodeExists = currentEpisodes.some(
                    (episode) => episode.number === selectedEpisode
                );

                if (episodeExists) {
                    episodeSelect.value = String(selectedEpisode);
                }
            }

            renderSelectedEpisode();
        } else {
            episodesFeedback.textContent =
                "Nenhum episódio disponível.";
        }

    } catch (error) {
        console.error("Load season error:", error);

        episodesFeedback.textContent =
            "Não foi possível carregar os episódios.";

    } finally {
        seasonSelect.disabled = false;
    }
}

seasonSelect.addEventListener("change", () => {
    loadSeason(Number(seasonSelect.value));
});

/* ==================================
   SERIES OPTIONS MENU
================================== */

function closeSeriesMenu() {
    seriesMenuOptions.hidden = true;

    seriesMenuButton.setAttribute(
        "aria-expanded",
        "false"
    );
}

seriesMenuButton.addEventListener("click", () => {
    const shouldOpen = seriesMenuOptions.hidden;

    seriesMenuOptions.hidden = !shouldOpen;

    seriesMenuButton.setAttribute(
        "aria-expanded",
        String(shouldOpen)
    );
});

document.addEventListener("click", (event) => {
    if (!event.target.closest(".series-menu")) {
        closeSeriesMenu();
    }
});

document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
        closeSeriesMenu();
        seriesMenuButton.focus();
    }
});

/* ==================================
   REMOVE SERIES
================================== */

removeSeriesButton.addEventListener("click", async () => {
    if (!currentLibraryItem || !currentUserId) return;

    const confirmed = window.confirm(
        `Remover "${currentLibraryItem.title}" da sua biblioteca?`
    );

    if (!confirmed) return;

    removeSeriesButton.disabled = true;
    removeSeriesButton.textContent = "Removendo...";

    try {
        const { data, error } = await detailsClient
            .from("library_items")
            .delete()
            .eq("id", currentLibraryItem.id)
            .eq("user_id", currentUserId)
            .select("id");

        if (error) throw error;

        if (!data?.length) {
            throw new Error(
                "A série não foi removida."
            );
        }

        window.location.replace("library.html");

    } catch (error) {
        console.error("Remove series error:", error);

        removeSeriesButton.disabled = false;
        removeSeriesButton.textContent =
            "Remover série da minha lista";

        window.alert(
            "Não foi possível remover a série."
        );
    }
});

/* ==================================
   LOAD SERIES
================================== */

async function loadSeries() {
    if (!Number.isSafeInteger(seriesId) || seriesId <= 0) {
        feedback.textContent = "Série inválida.";
        return;
    }

    if (!detailsClient) {
        feedback.textContent =
            "Não foi possível conectar ao Supabase.";
        return;
    }

    feedback.textContent = "Carregando série...";

    try {
        // Get authenticated user
        const {
            data: { user },
            error: authError
        } = await detailsClient.auth.getUser();

        if (authError || !user) {
            window.location.replace("index.html");
            return;
        }

        currentUserId = user.id;

        // Find series in user's Supabase library
        const {
            data: show,
            error: libraryError
        } = await detailsClient
            .from("library_items")
            .select("id, tmdb_id, title, poster_url")
            .eq("user_id", currentUserId)
            .eq("tmdb_id", seriesId)
            .maybeSingle();

        if (libraryError) throw libraryError;

        if (!show) {
            feedback.textContent =
                "Esta série não está na sua biblioteca.";
            return;
        }

        currentLibraryItem = show;
        seriesMenuButton.disabled = false;

        // Load series details from TMDB
        const response = await fetch(
            `${API_URL}/${seriesId}`
        );

        if (!response.ok) {
            throw new Error("Falha ao carregar série.");
        }

        const data = await response.json();

        const seasons = (data.seasons || []).filter(
            (season) => season.number > 0
        );

        totalEpisodes = seasons.reduce(
            (total, season) =>
                total + (Number(season.episodeCount) || 0),
            0
        );

        
        const firstAirDate =
            data.firstAirDate || data.first_air_date;

        const year = firstAirDate?.slice(0, 4);

        title.textContent = year
            ? `${show.title} (${year})`
            : show.title;

        detailsSeasons.textContent =
            `${seasons.length} ${
                seasons.length === 1
                    ? "temporada"
                    : "temporadas"
            }`;

        detailsEpisodes.textContent =
            `${totalEpisodes} ${
                totalEpisodes === 1
                    ? "episódio"
                    : "episódios"
            }`;

        if (show.poster_url) {
            poster.src = show.poster_url;
            poster.alt = `Pôster de ${show.title}`;
            poster.hidden = false;
        } else {
            poster.hidden = true;
        }

        // Read saved progress from Supabase
        await loadWatchedEpisodes();

        seasonSelect.replaceChildren();

        seasons.forEach((season) => {
            const option = document.createElement("option");

            option.value = season.number;
            option.textContent = `Temporada ${season.number}`;

            seasonSelect.appendChild(option);
        });

        feedback.textContent = "";
        content.hidden = false;

        
        if (seasons.length > 0) {
            const lastWatched = getLastWatchedEpisode();

            const validSeason = lastWatched &&
                seasons.some(
                    (season) => season.number === lastWatched.season
                );

            const initialSeason = validSeason
                ? lastWatched.season
                : seasons[0].number;

            seasonSelect.value = String(initialSeason);

            await loadSeason(
                initialSeason,
                validSeason ? lastWatched.episode : null
            );
        } else {
            episodesFeedback.textContent =
                "Nenhuma temporada disponível.";
        }

    } catch (error) {
        console.error("Load series error:", error);

        feedback.textContent =
            "Não foi possível carregar os detalhes da série.";
    }
}

/* ==================================
   INITIALIZE
================================== */

loadSeries();