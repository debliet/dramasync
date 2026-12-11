
/* ==================================
   TMDB SEARCH
================================== */

const searchForm = document.querySelector(".search-bar");
const searchInput = document.querySelector("#series-search");
const searchResults = document.querySelector("#search-results");
const searchFeedback = document.querySelector("#search-feedback");
const emptyState = document.querySelector(".empty-state");

const API_URL =
    "https://dramasync-api.lais-deboranasc.workers.dev/search";

const supabaseClient = window.supabaseClient;

/* ==================================
   SEARCH SERIES
================================== */

searchForm.addEventListener("submit", async (event) => {
    event.preventDefault();

    const query = searchInput.value.trim();

    searchResults.replaceChildren();
    searchResults.hidden = true;

    if (!query) {
        emptyState.hidden = false;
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