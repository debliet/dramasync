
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
    searchFeedback.textContent = "Searching...";

    try {
        const response = await fetch(
            `${API_URL}?query=${encodeURIComponent(query)}`
        );

        if (!response.ok) {
            throw new Error("Search failed");
        }

        const data = await response.json();
        const shows = data.results || [];

        if (shows.length === 0) {
            searchFeedback.textContent = "No series found.";
            return;
        }

        shows.forEach((show) => {
            const card = document.createElement("article");
            card.className = "search-result";

            if (show.poster) {
                const poster = document.createElement("img");
                poster.src = show.poster;
                poster.alt = `Poster of ${show.title}`;
                poster.loading = "lazy";

                card.appendChild(poster);
            }

            const info = document.createElement("div");
            info.className = "search-result-info";

            const title = document.createElement("h2");
            title.textContent = show.title;

            const year = document.createElement("p");
            year.textContent = show.year || "Unknown year";

            info.append(title, year);


            // Add to Library button
            const addButton = document.createElement("button");

            addButton.type = "button";
            addButton.className = "series-button";

            const alreadyAdded = getSavedSeries().some(
                (item) => item.id === show.id
            );

            addButton.textContent = alreadyAdded
                ? "Adicionada ✓"
                : "+ Adicionar";

            addButton.disabled = alreadyAdded;

            addButton.addEventListener("click", () => {
                try {
                    const savedSeries = getSavedSeries();

                    const exists = savedSeries.some(
                        (item) => item.id === show.id
                    );

                    if (!exists) {
                        savedSeries.push({
                            id: show.id,
                            title: show.title,
                            year: show.year,
                            poster: show.poster,
                            status: "watching"
                        });

                        localStorage.setItem(
                            LIBRARY_KEY,
                            JSON.stringify(savedSeries)
                        );
                    }

                    addButton.textContent = "Adicionada ✓";
                    addButton.disabled = true;

                    searchFeedback.textContent =
                        `${show.title} foi adicionada à biblioteca!`;

                } catch (error) {
                    console.error(error);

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
        console.error(error);

        searchFeedback.textContent =
            "Unable to search. Please try again.";
    }
});


const LIBRARY_KEY = "dramasync-library";

// Get saved series from localStorage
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
