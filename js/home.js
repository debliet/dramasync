
/* ==================================
   TMDB SEARCH
================================== */

const searchForm = document.querySelector(".search-bar");
const searchInput = document.querySelector("#series-search");
const searchResults = document.querySelector("#search-results");
const searchFeedback = document.querySelector("#search-feedback");
const emptyState = document.querySelector(".empty-state");

const homeWatching = document.querySelector("#home-watching");
const homeWatchingList = document.querySelector("#home-watching-list");

let hasWatchingSeries = false;

const API_URL =
    "https://dramasync-api.lais-deboranasc.workers.dev/search";

const supabaseClient = window.supabaseClient;

/* ==================================
   HOME - CURRENTLY WATCHING
================================== */

const SERIES_DETAILS_URL =
    "https://dramasync-api.lais-deboranasc.workers.dev/tv";

let isSearching = false;

function updateHomeVisibility() {
    homeWatching.hidden =
        isSearching || !hasWatchingSeries;

    emptyState.hidden =
        isSearching || hasWatchingSeries;
}

async function loadHomeWatching() {
    homeWatchingList.replaceChildren();

    // Hide the empty illustration while loading
    emptyState.hidden = true;

    try {
        const {
            data: { user },
            error: authError
        } = await supabaseClient.auth.getUser();

        if (authError || !user) {
            return;
        }

        const { data: shows, error: libraryError } =
            await supabaseClient
                .from("library_items")
                .select(
                    "tmdb_id, title, poster_url, status"
                )
                .eq("user_id", user.id)
                .eq("status", "watching")
                .order("created_at", {
                    ascending: false
                })
                .limit(3);

        if (libraryError) throw libraryError;

        hasWatchingSeries = (shows || []).length > 0;
        updateHomeVisibility();

        if (!hasWatchingSeries) return;

        const ids = shows.map((show) => show.tmdb_id);

        // Get watched episodes for these series
        const { data: watchedRows, error: watchedError } =
            await supabaseClient
                .from("watched_episodes")
                .select("tmdb_id")
                .eq("user_id", user.id)
                .in("tmdb_id", ids);

        if (watchedError) throw watchedError;

        const watchedCounts = new Map();

        (watchedRows || []).forEach((row) => {
            watchedCounts.set(
                row.tmdb_id,
                (watchedCounts.get(row.tmdb_id) || 0) + 1
            );
        });

        // Load series information and create cards
        await Promise.all(
            shows.map(async (show) => {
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
                details.textContent = "Carregando progresso...";

                const progress = document.createElement("progress");
                progress.className = "series-progress-bar";
                progress.max = 1;
                progress.value = 0;
                progress.setAttribute(
                    "aria-label",
                    `Progresso de ${show.title}`
                );

                const link = document.createElement("a");
                link.className =
                    "series-button series-details-link";

                link.href =
                    `series-details.html?id=${encodeURIComponent(show.tmdb_id)}`;

                link.textContent = "Ver episódios";

                info.append(title, details, progress, link);
                card.appendChild(info);
                item.appendChild(card);

                // Add card immediately, before the API responds
                homeWatchingList.appendChild(item);

                try {
                    const response = await fetch(
                        `${SERIES_DETAILS_URL}/${show.tmdb_id}`
                    );

                    if (!response.ok) {
                        throw new Error("Falha ao carregar série.");
                    }

                    const data = await response.json();

                    const seasons = data.totalSeasons;
                    const episodes = data.totalEpisodes;
                    const year = data.firstAirDate?.slice(0, 4);

                    const watched =
                        watchedCounts.get(show.tmdb_id) || 0;

                    if (
                        !Number.isInteger(seasons) ||
                        !Number.isInteger(episodes)
                    ) {
                        throw new Error("Detalhes inválidos.");
                    }

                    const seasonLabel =
                        seasons === 1
                            ? "temporada"
                            : "temporadas";

                    title.textContent = year
                        ? `${show.title} (${year})`
                        : show.title;

                    details.textContent =
                        `${seasons} ${seasonLabel} · ` +
                        `${watched}/${episodes} episódios`;

                    progress.max = Math.max(episodes, 1);
                    progress.value = Math.min(
                        watched,
                        episodes
                    );

                } catch (error) {
                    console.error(
                        "Home series details error:",
                        error
                    );

                    details.textContent =
                        "Progresso indisponível";
                }
            })
        );

    } catch (error) {
        console.error("Home watching error:", error);

        homeWatchingList.replaceChildren();
        hasWatchingSeries = false;
        updateHomeVisibility();

        searchFeedback.textContent =
            "Não foi possível carregar suas séries.";
    }
}

/* ==================================
   SEARCH SERIES
================================== */

searchForm.addEventListener("submit", async (event) => {
    event.preventDefault();

    const query = searchInput.value.trim();

    searchResults.replaceChildren();
    searchResults.hidden = true;

    isSearching = query.length > 0;
    updateHomeVisibility();

    if (!query) {
        updateHomeVisibility();
        searchFeedback.textContent = "";
        return;
    }

    emptyState.hidden = true;
    searchFeedback.textContent = "Buscando...";

    try {
        // Get authenticated user
        const {
            data: { user },
            error: authError
        } = await supabaseClient.auth.getUser();

        if (authError || !user) {
            window.location.replace("index.html");
            return;
        }

        // Search series in TMDB
        const response = await fetch(
            `${API_URL}?query=${encodeURIComponent(query)}`
        );

        if (!response.ok) {
            throw new Error("Falha ao buscar séries.");
        }

        const data = await response.json();
        const shows = data.results || [];

        if (shows.length === 0) {
            searchFeedback.textContent =
                "Nenhuma série encontrada.";
            return;
        }

        // Get user's saved series from Supabase
        const {
            data: savedSeries,
            error: libraryError
        } = await supabaseClient
            .from("library_items")
            .select("tmdb_id")
            .eq("user_id", user.id);

        if (libraryError) {
            throw libraryError;
        }

        const savedIds = new Set(
            (savedSeries || []).map((item) => item.tmdb_id)
        );

        // Render search results
        shows.forEach((show) => {
            const tmdbId = Number(show.id);

            const card = document.createElement("article");
            card.className = "search-result";

            if (show.poster) {
                const poster = document.createElement("img");
                poster.src = show.poster;
                poster.alt = `Pôster de ${show.title}`;
                poster.loading = "lazy";

                card.appendChild(poster);
            }

            const info = document.createElement("div");
            info.className = "search-result-info";

            const title = document.createElement("h2");
            title.textContent = show.title;

            const year = document.createElement("p");
            year.textContent = show.year || "Ano desconhecido";

            info.append(title, year);

            /* ==================================
               ADD TO LIBRARY
            ================================== */

            const addButton = document.createElement("button");

            addButton.type = "button";
            addButton.className = "series-button";

            const alreadyAdded = savedIds.has(tmdbId);

            addButton.textContent = alreadyAdded
                ? "Adicionada ✓"
                : "+ Adicionar";

            addButton.disabled = alreadyAdded;

            addButton.addEventListener("click", async () => {
                addButton.disabled = true;
                addButton.textContent = "Adicionando...";

                try {
                    const { error } = await supabaseClient
                        .from("library_items")
                        .insert({
                            user_id: user.id,
                            tmdb_id: tmdbId,
                            title: show.title,
                            poster_url: show.poster || null,
                            status: "watching"
                        });

                    if (error) {
                        // Series already exists in this library
                        if (error.code === "23505") {
                            savedIds.add(tmdbId);

                            addButton.textContent = "Adicionada ✓";

                            searchFeedback.textContent =
                                "Esta série já está na sua biblioteca.";
                            return;
                        }

                        throw error;
                    }

                    savedIds.add(tmdbId);

                    addButton.textContent = "Adicionada ✓";

                    searchFeedback.textContent =
                        `${show.title} foi adicionada à biblioteca!`;

                        await loadHomeWatching();

                } catch (error) {
                    console.error("Library error:", error);

                    addButton.textContent = "+ Adicionar";
                    addButton.disabled = false;

                    searchFeedback.textContent =
                        "Não foi possível salvar a série.";
                }
            });

            info.appendChild(addButton);
            card.appendChild(info);
            searchResults.appendChild(card);
        });

        searchResults.hidden = false;
        searchFeedback.textContent = "";

    } catch (error) {
        console.error("Search error:", error);

        searchFeedback.textContent =
            "Não foi possível realizar a busca. Tente novamente.";
    }
});

/* ==================================
   INITIALIZE HOME
================================== */

loadHomeWatching();