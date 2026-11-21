/* CONFIGURAÇÃO */

const API_URL =
    "https://dramasync-api.lais-deboranasc.workers.dev/tv";

const LIBRARY_KEY = "dramasync-library";

const params = new URLSearchParams(window.location.search);
const seriesId = Number(params.get("id"));

const COMMENTS_KEY = `dramasync-comments-${seriesId}`;

/* ELEMENTOS */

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

let totalEpisodes = 0;
let currentSeason = 0;
let currentEpisodes = [];

/* LOCAL STORAGE */

function getSavedSeries() {
    try {
        const data = JSON.parse(
            localStorage.getItem(LIBRARY_KEY) || "[]"
        );

        return Array.isArray(data) ? data : [];
    } catch {
        return [];
    }
}

function getCurrentSeries() {
    return getSavedSeries().find(show => show.id === seriesId);
}

function getComments() {
    try {
        const data = JSON.parse(
            localStorage.getItem(COMMENTS_KEY) || "{}"
        );

        return data && typeof data === "object"
            && !Array.isArray(data) ? data : {};
    } catch {
        return {};
    }
}

/* EPISÓDIOS ASSISTIDOS */

function updateProgress() {
    const show = getCurrentSeries();

    const watched = Object.values(
        show?.watchedEpisodes || {}
    ).reduce((total, episodes) => {
        return total + (
            Array.isArray(episodes) ? episodes.length : 0
        );
    }, 0);

    progressText.textContent =
        `${watched}/${totalEpisodes} watched`;

    progressBar.max = Math.max(totalEpisodes, 1);
    progressBar.value = Math.min(watched, totalEpisodes);
}

function saveEpisode(season, number, watched) {
    const library = getSavedSeries();
    const index = library.findIndex(show => show.id === seriesId);

    if (index === -1) return false;

    const show = library[index];
    const progress = { ...(show.watchedEpisodes || {}) };
    const key = String(season);

    const episodes = Array.isArray(progress[key])
        ? progress[key]
        : [];

    progress[key] = watched
        ? [...new Set([...episodes, number])]
        : episodes.filter(ep => ep !== number);

    library[index] = {
        ...show,
        watchedEpisodes: progress
    };

    try {
        localStorage.setItem(
            LIBRARY_KEY,
            JSON.stringify(library)
        );

        updateProgress();
        return true;
    } catch (error) {
        console.error(error);
        return false;
    }
}

/* COMENTÁRIOS */

function getEpisodeKey() {
    return `${currentSeason}:${episodeSelect.value}`;
}

function renderComments() {
    const comments = getComments()[getEpisodeKey()] || [];

    commentsList.replaceChildren();
    commentsEmpty.hidden = comments.length > 0;

    comments.forEach(comment => {
        const item = document.createElement("li");

        const author = document.createElement("strong");
        author.textContent = "You";

        const text = document.createElement("p");
        text.textContent = comment.text;

        item.append(author, text);
        commentsList.appendChild(item);
    });
}

commentForm.addEventListener("submit", event => {
    event.preventDefault();

    const text = commentInput.value.trim();

    if (!text || !episodeSelect.value) return;

    const comments = getComments();
    const key = getEpisodeKey();

    comments[key] = [
        ...(comments[key] || []),
        { text, createdAt: Date.now() }
    ];

    try {
        localStorage.setItem(
            COMMENTS_KEY,
            JSON.stringify(comments)
        );

        commentInput.value = "";
        episodesFeedback.textContent = "";
        renderComments();
    } catch (error) {
        console.error(error);
        episodesFeedback.textContent =
            "Unable to save comment.";
    }
});

/* EPISÓDIO SELECIONADO */

function renderSelectedEpisode() {
    const episode = currentEpisodes.find(
        ep => ep.number === Number(episodeSelect.value)
    );

    if (!episode) return;

    episodeTitle.textContent =
        `E${String(episode.number).padStart(2, "0")} · ${episode.title}`;

    if (episode.still) {
        episodeStill.src = episode.still;
        episodeStill.alt = `Still from episode ${episode.number}`;
        episodeStill.hidden = false;
    } else {
        episodeStill.hidden = true;
        episodeStill.removeAttribute("src");
    }

    const show = getCurrentSeries();

    watchedCheckbox.checked = (
        show?.watchedEpisodes?.[String(currentSeason)] || []
    ).includes(episode.number);

    watchedCheckbox.disabled = false;

    episodesFeedback.textContent = "";
    renderComments();
}

episodeSelect.addEventListener("change", renderSelectedEpisode);

watchedCheckbox.addEventListener("change", () => {
    const episodeNumber = Number(episodeSelect.value);

    const saved = saveEpisode(
        currentSeason,
        episodeNumber,
        watchedCheckbox.checked
    );

    if (!saved) {
        watchedCheckbox.checked = !watchedCheckbox.checked;
        episodesFeedback.textContent =
            "Unable to save progress.";
    } else {
        episodesFeedback.textContent = "";
    }
});

/* TEMPORADA */

async function loadSeason(season) {
    currentSeason = season;
    currentEpisodes = [];

    episodeSelect.disabled = true;
    episodeSelect.replaceChildren();

    episodeTitle.textContent = "";
    episodeStill.hidden = true;
    watchedCheckbox.disabled = true;

    commentsList.replaceChildren();
    commentsEmpty.hidden = true;
    episodesFeedback.textContent = "Loading episodes...";

    seasonSelect.disabled = true;

    try {
        const response = await fetch(
            `${API_URL}/${seriesId}/season/${season}`
        );

        if (!response.ok) {
            throw new Error("Unable to load season");
        }

        const data = await response.json();
        currentEpisodes = data.episodes || [];

        currentEpisodes.forEach(episode => {
            const option = document.createElement("option");

            option.value = episode.number;
            option.textContent = `Episode ${episode.number}`;

            episodeSelect.appendChild(option);
        });

        episodesFeedback.textContent = "";

        if (currentEpisodes.length > 0) {
            episodeSelect.disabled = false;
            renderSelectedEpisode();
        } else {
            episodesFeedback.textContent =
                "No episodes available.";
        }

    } catch (error) {
        console.error(error);
        episodesFeedback.textContent =
            "Unable to load episodes.";
    } finally {
        seasonSelect.disabled = false;
    }
}

/* CARREGAR SÉRIE */

async function loadSeries() {
    const show = getCurrentSeries();

    if (!Number.isSafeInteger(seriesId) ||
        seriesId <= 0 || !show) {
        feedback.textContent =
            "Series not found in your library.";
        return;
    }

    try {
        const response = await fetch(`${API_URL}/${seriesId}`);

        if (!response.ok) {
            throw new Error("Unable to load series");
        }

        const data = await response.json();

        const seasons = (data.seasons || []).filter(
            season => season.number > 0
        );

        totalEpisodes = seasons.reduce(
            (total, season) => total + season.episodeCount,
            0
        );

        title.textContent = show.year
            ? `${show.title} (${show.year})`
            : show.title;

        detailsSeasons.textContent =
            `${seasons.length} ${seasons.length === 1 ? "season" : "seasons"}`;

        detailsEpisodes.textContent =
            `${totalEpisodes} episodes`;

        if (show.poster) {
            poster.src = show.poster;
            poster.alt = `Poster of ${show.title}`;
            poster.hidden = false;
        }

        seasonSelect.replaceChildren();

        seasons.forEach(season => {
            const option = document.createElement("option");

            option.value = season.number;
            option.textContent = season.name || `Season ${season.number}`;

            seasonSelect.appendChild(option);
        });

        feedback.textContent = "";
        content.hidden = false;

        updateProgress();

        if (seasons.length > 0) {
            await loadSeason(seasons[0].number);
        } else {
            episodesFeedback.textContent =
                "No seasons available.";
        }

    } catch (error) {
        console.error(error);
        feedback.textContent =
            "Unable to load series details.";
    }
}

seasonSelect.addEventListener("change", () => {
    loadSeason(Number(seasonSelect.value));
});

loadSeries();